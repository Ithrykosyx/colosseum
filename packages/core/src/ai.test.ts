import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { apiKeySchema, askAi, checkKey, maskKey } from '@colosseum/core/ai';

const KEY = 'test-key-0123456789abcdef';

afterEach(() => vi.unstubAllGlobals());

describe('checkKey', () => {
  it.each([
    [200, 'valid'],
    [400, 'rejected'],
    [401, 'rejected'],
    [403, 'rejected'],
    [429, 'unreachable'],
    [500, 'unreachable'],
  ])('reads HTTP %i as %s', async (status, expected) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status })));
    expect(await checkKey({ provider: 'openai', key: KEY })).toBe(expected);
  });

  it('reports a network failure without throwing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    expect(await checkKey({ provider: 'google', key: KEY })).toBe('unreachable');
  });

  it.each(['anthropic', 'openai', 'google'] as const)(
    'never puts the %s key in the URL, where it would be logged',
    async (provider) => {
      const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      await checkKey({ provider, key: KEY });
      expect(String(fetchMock.mock.calls[0]?.[0])).not.toContain(KEY);
    },
  );
});

describe('apiKeySchema', () => {
  it('trims a pasted key', () => {
    expect(apiKeySchema.parse(`  ${KEY}\n`)).toBe(KEY);
  });

  it.each(['', 'short', `${KEY} ${KEY}`, `${KEY}é`])('rejects %j', (value) => {
    expect(apiKeySchema.safeParse(value).success).toBe(false);
  });
});

describe('maskKey', () => {
  it('shows only the last four characters, and hides how long the key is', () => {
    expect(maskKey(KEY)).toBe('••••••••cdef');
    expect(maskKey(`${'x'.repeat(200)}cdef`)).toBe('••••••••cdef');
  });
});

describe('askAi', () => {
  const text = '{"correct":true}';
  const question = {
    instructions: 'Grade.',
    prompt: 'An answer',
    schema: z.object({ correct: z.boolean() }),
  };
  const ANSWERS = {
    anthropic: {
      whole: { stop_reason: 'end_turn', content: [{ type: 'thinking' }, { type: 'text', text }] },
      cutOff: { stop_reason: 'refusal', content: [{ type: 'text', text }] },
    },
    openai: {
      whole: {
        status: 'completed',
        output: [{ type: 'reasoning' }, { content: [{ type: 'output_text', text }] }],
      },
      cutOff: { status: 'incomplete', output: [{ content: [{ type: 'output_text', text }] }] },
    },
    google: {
      whole: {
        candidates: [
          { finishReason: 'STOP', content: { parts: [{ text: 'Hm', thought: true }, { text }] } },
        ],
      },
      cutOff: { candidates: [{ finishReason: 'SAFETY' }] },
    },
  };

  function respond(body: unknown, status = 200) {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    return fetchMock;
  }
  afterEach(() => vi.restoreAllMocks());

  it.each(['anthropic', 'openai', 'google'] as const)(
    'reads an answer from %s',
    async (provider) => {
      const fetchMock = respond(ANSWERS[provider].whole);
      const answer = await askAi({ provider, key: KEY }, question);
      expect(answer).toEqual({ ok: true, value: { correct: true } });
      const [url, init] = fetchMock.mock.calls[0] as [string, { body: string }];
      expect(url + init.body).not.toContain(KEY);
      expect(init.body).toContain('"additionalProperties":false');
    },
  );

  it.each(['anthropic', 'openai', 'google'] as const)(
    'does not trust an answer %s cut off or declined',
    async (provider) => {
      respond(ANSWERS[provider].cutOff);
      const answer = await askAi({ provider, key: KEY }, question);
      expect(answer).toEqual({ ok: false, reason: 'unavailable' });
    },
  );

  it.each([
    [401, 'rejected'],
    [429, 'limited'],
    [500, 'unavailable'],
  ])('reports HTTP %i as %s', async (status, reason) => {
    respond({}, status);
    expect(await askAi({ provider: 'openai', key: KEY }, question)).toEqual({ ok: false, reason });
  });

  it('refuses an answer of the wrong shape', async () => {
    respond({
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: '{"correct":"yes"}' }],
    });
    const answer = await askAi({ provider: 'anthropic', key: KEY }, question);
    expect(answer).toEqual({ ok: false, reason: 'unavailable' });
  });
});
