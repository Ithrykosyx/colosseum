import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serveKeyVault } from '@colosseum/core/keyVault';

const EREBUS = 'https://erebus.ithrykosyx.com';
const CHANNEL = 'colosseum.key-vault';
const CREDENTIALS = { provider: 'openai', key: 'test-key-0123456789abcdef' };

const postMessage = vi.fn();
const app = { postMessage } as unknown as Window;
let stop: () => void;

function receive(origin: string, message: object, source: Window = app) {
  const event = new MessageEvent('message', { origin, data: { channel: CHANNEL, ...message } });
  Object.defineProperty(event, 'source', { value: source });
  window.dispatchEvent(event);
}

beforeEach(() => {
  vi.spyOn(window, 'parent', 'get').mockReturnValue(app);
  localStorage.setItem('colosseum.ai', JSON.stringify(CREDENTIALS));
  stop = serveKeyVault();
});

afterEach(() => {
  stop();
  vi.restoreAllMocks();
  postMessage.mockClear();
  localStorage.clear();
});

describe('the key vault', () => {
  it('announces itself without giving anything away', () => {
    expect(postMessage.mock.calls).toEqual([[{ channel: CHANNEL, kind: 'ready' }, '*']]);
  });

  it('gives the key to an app, addressed to that app only', () => {
    receive(EREBUS, { kind: 'read' });
    expect(postMessage).toHaveBeenLastCalledWith(
      { channel: CHANNEL, kind: 'state', state: { status: 'ready', credentials: CREDENTIALS } },
      EREBUS,
    );
  });

  it.each([
    'https://evil.example',
    'https://ithrykosyx.com.evil.example',
    'https://unknown.ithrykosyx.com',
    'http://erebus.ithrykosyx.com',
    'null',
  ])('ignores %s', (origin) => {
    postMessage.mockClear();
    receive(origin, { kind: 'read' });
    receive(origin, { kind: 'write', id: 1, credentials: null });
    expect(postMessage).not.toHaveBeenCalled();
    expect(localStorage.getItem('colosseum.ai')).not.toBeNull();
  });

  it('ignores a window other than the one it is embedded in', () => {
    postMessage.mockClear();
    receive(EREBUS, { kind: 'read' }, { postMessage } as unknown as Window);
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('removes the key when an app asks', () => {
    receive(EREBUS, { kind: 'write', id: 7, credentials: null });
    expect(localStorage.getItem('colosseum.ai')).toBeNull();
    expect(postMessage).toHaveBeenCalledWith(
      { channel: CHANNEL, kind: 'written', id: 7, saved: true },
      EREBUS,
    );
  });

  it('refuses to store something that is not a key', () => {
    receive(EREBUS, { kind: 'write', id: 8, credentials: { provider: 'openai', key: 'short' } });
    expect(localStorage.getItem('colosseum.ai')).toBe(JSON.stringify(CREDENTIALS));
  });

  it('says so when the browser refuses to store the key', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    receive(EREBUS, { kind: 'write', id: 9, credentials: CREDENTIALS });
    expect(postMessage).toHaveBeenCalledWith(
      { channel: CHANNEL, kind: 'written', id: 9, saved: false },
      EREBUS,
    );
  });

  it('treats a corrupt stored value as no key', () => {
    localStorage.setItem('colosseum.ai', 'not json');
    receive(EREBUS, { kind: 'read' });
    expect(postMessage).toHaveBeenLastCalledWith(
      { channel: CHANNEL, kind: 'state', state: { status: 'ready', credentials: null } },
      EREBUS,
    );
  });
});

describe('the key vault on localhost, where apps count as separate sites', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    Reflect.deleteProperty(document, 'requestStorageAccess');
  });

  async function readFromErebus(requestStorageAccess: () => Promise<unknown>) {
    Object.assign(document, { requestStorageAccess });
    vi.stubEnv('NODE_ENV', 'development');
    vi.resetModules();
    stop();
    postMessage.mockClear();
    stop = (await import('@colosseum/core/keyVault')).serveKeyVault();
    await vi.waitFor(() => expect(postMessage).toHaveBeenCalled());
    receive('http://erebus.localhost:7777', { kind: 'read' });
    return (postMessage.mock.lastCall?.[0] as { state: unknown }).state;
  }

  it('uses the storage the browser grants it', async () => {
    const granted = { ...CREDENTIALS, provider: 'google' };
    const store = { getItem: () => JSON.stringify(granted) };
    const state = await readFromErebus(() => Promise.resolve({ localStorage: store }));
    expect(state).toEqual({ status: 'ready', credentials: granted });
  });

  it('still works with its own storage when refused', async () => {
    const state = await readFromErebus(() => Promise.reject(new DOMException('no')));
    expect(state).toEqual({ status: 'ready', credentials: CREDENTIALS });
  });
});
