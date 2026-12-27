import { z } from 'zod';

export const AI_PROVIDERS = ['anthropic', 'openai', 'google'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export interface AiCredentials {
  provider: AiProvider;
  key: string;
}

export type KeyCheck = 'valid' | 'rejected' | 'unreachable';

export interface Question<T> {
  instructions: string;
  prompt: string;
  /** The shape of the answer. Keep to plain types: providers reject most other constraints. */
  schema: z.ZodType<T>;
}

/** `rejected` means the key itself, and `limited` its credit or how fast it is being used. */
export type AiFailure = 'rejected' | 'limited' | 'unavailable';
export type AiAnswer<T> = { ok: true; value: T } | { ok: false; reason: AiFailure };

interface Provider {
  api: string;
  headers: (key: string) => Record<string, string>;
  path: string;
  /** Only for asking, on top of `headers`. */
  extraHeaders?: Record<string, string>;
  body: (instructions: string, prompt: string, schema: object) => object;
  /** Finds the text of a complete answer, and fails to parse one that was cut off or declined. */
  answer: z.ZodType<string>;
}

/** Room for the model's reasoning as well as its answer. Only what is used is billed. */
const MAX_TOKENS = 8_000;

const PROVIDERS: Record<AiProvider, Provider> = {
  anthropic: {
    api: 'https://api.anthropic.com/v1',
    headers: (key) => ({
      'x-api-key': key,
      'anthropic-version': '2026-10-21',
      'anthropic-dangerous-direct-browser-access': 'true',
    }),
    path: '/messages',
    // Lets a question that one model declines go to another, which `fallbacks` below asks for.
    extraHeaders: { 'anthropic-beta': 'server-side-fallback-2026-07-01' },
    body: (system, prompt, schema) => ({
      model: 'claude-opus-5-6',
      max_tokens: MAX_TOKENS,
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      system,
      messages: [{ role: 'user', content: prompt }],
    }),
    answer: z
      .object({
        stop_reason: z.literal('end_turn'),
        content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
      })
      .transform(({ content }) => content.findLast(({ type }) => type === 'text')?.text ?? ''),
  },
  openai: {
    api: 'https://api.openai.com/v1',
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    path: '/responses',
    body: (system, prompt, schema) => ({
      model: 'gpt-6.2-sol',
      max_output_tokens: MAX_TOKENS,
      reasoning: { effort: 'low' },
      store: false,
      input: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
      text: { format: { type: 'json_schema', name: 'answer', strict: true, schema } },
    }),
    answer: z
      .object({
        status: z.literal('completed'),
        output: z.array(
          z.object({
            content: z.array(z.object({ type: z.string(), text: z.string().optional() })).nullish(),
          }),
        ),
      })
      .transform(({ output }) =>
        output
          .flatMap(({ content }) => content ?? [])
          .map(({ type, text }) => (type === 'output_text' ? (text ?? '') : ''))
          .join(''),
      ),
  },
  google: {
    api: 'https://generativelanguage.googleapis.com/v1beta',
    headers: (key) => ({ 'x-goog-api-key': key }),
    path: '/models/gemini-3.8-flash:generateContent',
    body: (system, prompt, schema) => ({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: schema,
        maxOutputTokens: MAX_TOKENS,
        thinkingConfig: { thinkingLevel: 'LOW' },
      },
    }),
    answer: z
      .object({
        candidates: z.tuple([
          z.object({
            finishReason: z.literal('STOP'),
            content: z.object({
              parts: z.array(
                z.object({ text: z.string().optional(), thought: z.boolean().optional() }),
              ),
            }),
          }),
        ]),
      })
      .transform(({ candidates: [{ content }] }) =>
        content.parts.map(({ text, thought }) => (thought ? '' : (text ?? ''))).join(''),
      ),
  },
};

/** API keys are printable ASCII without spaces; anything else is a bad paste. */
export const apiKeySchema = z
  .string()
  .trim()
  .min(20)
  .max(512)
  .regex(/^[\x21-\x7e]+$/);

export const credentialsSchema: z.ZodType<AiCredentials> = z.object({
  provider: z.enum(AI_PROVIDERS),
  key: apiKeySchema,
});

/** Enough to tell two keys apart, and never enough to use one. */
export function maskKey(key: string): string {
  return `••••••••${key.slice(-4)}`;
}

/** Straight from this browser to the provider: nothing else ever sees the key. */
function request({ provider, key }: AiCredentials, path: string, body?: object): Promise<Response> {
  const { api, headers, extraHeaders } = PROVIDERS[provider];
  return fetch(api + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...headers(key),
      ...(body && { 'Content-Type': 'application/json', ...extraHeaders }),
    },
    body: body && JSON.stringify(body),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(body ? 45_000 : 10_000),
  });
}

/** Listing models costs nothing, so it is how a key is checked. */
export async function checkKey(credentials: AiCredentials): Promise<KeyCheck> {
  try {
    const response = await request(credentials, '/models');
    if (response.ok) return 'valid';
    // Gemini answers 400 for a malformed key where the others answer 401.
    return [400, 401, 403].includes(response.status) ? 'rejected' : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

function failure(status: number): AiFailure {
  if (status === 401 || status === 403) return 'rejected';
  return status === 402 || status === 429 ? 'limited' : 'unavailable';
}

/** Asks for one structured answer. Costs the owner of the key money, so call it sparingly. */
export async function askAi<T>(
  credentials: AiCredentials,
  { instructions, prompt, schema }: Question<T>,
): Promise<AiAnswer<T>> {
  const { path, body, answer } = PROVIDERS[credentials.provider];
  const shape = { ...z.toJSONSchema(schema), $schema: undefined };
  try {
    const response = await request(credentials, path, body(instructions, prompt, shape));
    if (!response.ok) {
      console.error(`The AI provider answered ${response.status}`);
      return { ok: false, reason: failure(response.status) };
    }
    const text = answer.parse(await response.json());
    return { ok: true, value: schema.parse(JSON.parse(text)) };
  } catch (error) {
    console.error('The AI gave no usable answer', error);
    return { ok: false, reason: 'unavailable' };
  }
}

const speechSchema = z.object({
  candidates: z.tuple([
    z.object({
      content: z.object({
        parts: z.tuple([z.object({ inlineData: z.object({ data: z.string() }) })]),
      }),
    }),
  ]),
});

/**
 * English speech as 16-bit samples, 24,000 a second. Null if it failed, or if the provider has no
 * lasting way to ask for it: only Gemini does.
 */
export async function fetchSpeech(
  credentials: AiCredentials,
  text: string,
): Promise<{ base64: string } | null> {
  if (credentials.provider !== 'google') return null;
  try {
    const path = '/models/gemini-3.1-flash-tts-preview:generateContent';
    const response = await request(credentials, path, {
      contents: [{ role: 'user', parts: [{ text: `Say slowly and clearly: ${text}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
      },
    });
    if (!response.ok) throw new Error(`The AI provider answered ${response.status}`);
    const { candidates } = speechSchema.parse(await response.json());
    return { base64: candidates[0].content.parts[0].inlineData.data };
  } catch (error) {
    console.error('The AI gave no speech', error);
    return null;
  }
}
