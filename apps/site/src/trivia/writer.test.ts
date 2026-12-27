import { afterEach, expect, it, vi } from 'vitest';
import { seeded } from '@colosseum/core/random';
import type { AiCredentials } from '@colosseum/core/ai';
import { plain } from '@/trivia/judge';
import { PACK_CATEGORIES, PACKED } from '@/trivia/pack';
import { CATEGORIES, SHELVES } from '@/trivia/shelves';
import { draw, write } from '@/trivia/writer';

const KEY: AiCredentials = { provider: 'anthropic', key: 'not-a-real-key-0000' };
const written = (answer: string, text = `Who is this, number ${answer.length}?`) => ({
  text,
  answer,
  accept: [],
  needs: answer,
  fact: 'True.',
});
const order = {
  plan: ['Books', 'Movies', 'Myths'],
  level: 'easy',
  asked: [],
  verdicts: [],
} as const;

let prompt = '';
function writes(questions: object[]) {
  vi.stubGlobal('fetch', (_: string, { body }: { body: string }) => {
    prompt = body;
    const content = [{ type: 'text', text: JSON.stringify({ questions }) }];
    return Promise.resolve(new Response(JSON.stringify({ stop_reason: 'end_turn', content })));
  });
}
afterEach(() => void vi.unstubAllGlobals());

it('gives each question the category it was asked for', async () => {
  writes([written('Ahab'), written('Mufasa'), written('Medusa')]);
  const result = await write(KEY, order);
  expect(result.ok && result.value.map(({ category }) => category)).toEqual(order.plan);
});

it('drops a question that gives its answer away, or whose answer has been used', async () => {
  writes([
    written('Ahab', 'Which captain Ahab hunts a whale?'),
    written('Mufasa'),
    written('The Medusa'),
  ]);
  const result = await write(KEY, { ...order, asked: ['medusa'] });
  expect(result.ok && result.value.map(({ answer }) => answer)).toEqual(['Mufasa']);
});

it('fails when nothing can be used, so that nobody waits for ever', async () => {
  writes([]);
  expect(await write(KEY, order)).toEqual({ ok: false, reason: 'unavailable' });
});

it('passes on what the players said', async () => {
  writes([written('Ahab')]);
  await write(KEY, {
    ...order,
    verdicts: [{ category: 'Books', question: 'Which inkwell?', opinions: ['confusing'] }],
  });
  expect(prompt).toContain('Which inkwell?');
  expect(prompt).toContain('it was unclear what was being asked');
});

it('draws from the category, then from any other, and repeats only when all are used', () => {
  const [category = ''] = PACK_CATEGORIES;
  const drawn = draw(Array<string>(12).fill(category), [], seeded(3));
  expect(new Set(drawn).size).toBe(12);
  expect(drawn.slice(0, 8).every((question) => question.category === category)).toBe(true);
  const [last] = PACKED;
  const used = PACKED.filter((question) => question !== last).map(({ text }) => text);
  expect(draw(['Something else'], used, seeded(3))).toEqual([last]);
  expect(
    draw(
      [category],
      PACKED.map(({ text }) => text),
      seeded(3),
    ),
  ).toHaveLength(1);
});

it('keeps questions that do not give their answers away, in categories that can be chosen', () => {
  const offered: string[] = SHELVES.flatMap((shelf) => [...CATEGORIES[shelf]]);
  for (const { category, text, answer } of PACKED) {
    expect(offered).toContain(category);
    expect(` ${plain(text)} `).not.toContain(` ${plain(answer)} `);
  }
  expect(new Set(PACKED.map(({ text }) => text)).size).toBe(PACKED.length);
});
