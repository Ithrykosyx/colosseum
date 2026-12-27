import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('addresses', () => {
  it.each([
    ['production', 'https://ithrykosyx.com/', 'https://erebus.ithrykosyx.com/'],
    ['development', 'http://localhost:7777/', 'http://erebus.localhost:7777/'],
  ])('puts every app on a subdomain of the hub in %s', async (mode, hub, erebus) => {
    vi.stubEnv('NODE_ENV', mode);
    vi.resetModules();
    const { LIVE_APPS, HUB_URL, appUrl } = await import('@colosseum/core/apps');
    expect(HUB_URL).toBe(hub);
    expect(LIVE_APPS.map(appUrl)).toContain(erebus);
  });
});
