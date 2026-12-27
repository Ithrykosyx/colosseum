import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSpeech, type AiCredentials } from '@colosseum/core/ai';
import { speak, toSamples } from '@colosseum/core/speech';

vi.mock('@colosseum/core/ai', () => ({ fetchSpeech: vi.fn() }));
const credentials: AiCredentials = { provider: 'google', key: 'test' };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(fetchSpeech).mockReset();
});

/** A device whose voice either finishes or fails with `error`. */
function deviceVoice(error?: string) {
  const said: string[] = [];
  class Utterance {
    onend?: () => void;
    onerror?: (event: { error: string }) => void;
    constructor(readonly text: string) {}
  }
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  vi.stubGlobal('speechSynthesis', {
    cancel: vi.fn(),
    speak(words: Utterance) {
      said.push(words.text);
      if (error) words.onerror?.({ error });
      else words.onend?.();
    },
  });
  return said;
}

it('reads sound as signed 16-bit numbers, low byte first', () => {
  const bytes = [0x00, 0x80, 0x00, 0x00, 0x00, 0x40, 0x07];
  // The odd byte at the end is half a number, and is left out.
  expect([...toSamples(btoa(String.fromCharCode(...bytes)))]).toEqual([-1, 0, 0.5]);
});

describe('without a voice from the AI', () => {
  it('uses the voice of the device, and pays for nothing without a key', async () => {
    const said = deviceVoice();
    expect(await speak('candid', null)).toBe(true);
    expect(said).toEqual(['candid']);
    expect(fetchSpeech).not.toHaveBeenCalled();
  });

  it('falls back to it when the provider has none or cannot be reached', async () => {
    const said = deviceVoice();
    vi.mocked(fetchSpeech).mockResolvedValue(null);
    expect(await speak('laconic', credentials)).toBe(true);
    expect(said).toEqual(['laconic']);
  });

  it.each([
    ['interrupted', true],
    ['synthesis-failed', false],
  ])('reports %s as %s', async (error, expected) => {
    deviceVoice(error);
    expect(await speak('terse', null)).toBe(expected);
  });
});
