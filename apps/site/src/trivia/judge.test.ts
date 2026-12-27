import { afterEach, expect, it, vi } from 'vitest';
import type { AiCredentials } from '@colosseum/core/ai';
import { isPlainlyRight, judge } from '@/trivia/judge';
import { PACKED } from '@/trivia/pack';
import type { Question } from '@/trivia/rules';

const KEY: AiCredentials = { provider: 'anthropic', key: 'not-a-real-key-0000' };
const GARLAND: Question = {
  category: 'Christmas',
  text: 'What decoration is made by threading popped corn?',
  answer: 'Popcorn garland',
  accept: ['strung popcorn garland'],
  needs: 'garland',
  fact: '',
};
const about = (answer: string, needs = answer, accept: string[] = []) => ({
  ...GARLAND,
  answer,
  needs,
  accept,
});

/** Lets the AI say this, and returns what it was asked. */
function answerWith(value: object | null) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', (_: string, { body }: { body: string }) => {
    asked.push(body);
    const content = [{ type: 'text', text: JSON.stringify(value) }];
    return Promise.resolve(
      value
        ? new Response(JSON.stringify({ stop_reason: 'end_turn', content }))
        : new Response('{}', { status: 500 }),
    );
  });
  return asked;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('takes the needed part alone, and leaves another word in its place to the judge', () => {
  for (const said of ['Garland', 'a popcorn garland!', 'GARLAND popcorn', 'popcorn garlend'])
    expect(isPlainlyRight(GARLAND, said)).toBe(true);
  for (const said of ['popcorn string', 'popcorn', 'paper garland', 'garland or tinsel', ''])
    expect(isPlainlyRight(GARLAND, said)).toBe(false);
});

it('forgives one slip in a long answer, but not in a short one or a number', () => {
  expect(isPlainlyRight(about('Hufflepuff'), 'huflepuff')).toBe(true);
  expect(isPlainlyRight(about('Mars'), 'bars')).toBe(false);
  expect(isPlainlyRight(about('Zambia'), 'Gambia')).toBe(false);
  expect(isPlainlyRight(about('1984 Olympics'), '1985 Olympics')).toBe(false);
});

it('sees past accents, apostrophes and articles', () => {
  expect(isPlainlyRight(about('Pokémon'), 'the pokemon')).toBe(true);
  expect(isPlainlyRight(about('The Sorcerer’s Stone'), "sorcerer's stone")).toBe(true);
  expect(isPlainlyRight(about('Salt & pepper'), 'salt and pepper')).toBe(true);
});

it('asks for the whole answer when the needed part is not a part of it', () => {
  expect(isPlainlyRight(about('Popcorn garland', 'tinsel'), 'garland')).toBe(false);
});

it('settles what is plain without asking, and asks about equal answers once', async () => {
  const asked = answerWith({
    rulings: [{ number: 1, right: false, remark: 'Close, but knotty.' }],
  });
  const rulings = await judge(KEY, GARLAND, ['garland', 'Popcorn string', 'popcorn  STRING', '']);
  expect(rulings).toEqual([
    { right: true, remark: '' },
    { right: false, remark: 'Close, but knotty.' },
    { right: false, remark: 'Close, but knotty.' },
    { right: false, remark: '' },
  ]);
  expect(asked).toHaveLength(1);
  const { messages } = JSON.parse(asked[0] ?? '') as { messages: [{ content: string }] };
  const { playersAnswers } = JSON.parse(messages[0].content) as { playersAnswers: object[] };
  expect(playersAnswers).toEqual([{ number: 1, answer: 'Popcorn string' }]);
});

it('costs nothing when every answer is plain', async () => {
  const asked = answerWith({ rulings: [] });
  await judge(KEY, GARLAND, ['garland', '']);
  expect(asked).toHaveLength(0);
});

it('leaves to the host what the AI could not judge', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  answerWith(null);
  expect(await judge(KEY, GARLAND, ['garland', 'tinsel'])).toEqual([
    { right: true, remark: '' },
    null,
  ]);
  answerWith({ rulings: [{ number: 7, right: true, remark: '' }] });
  expect(await judge(KEY, GARLAND, ['tinsel'])).toEqual([null]);
});

it('counts only what is plain without a key', async () => {
  expect(await judge(null, GARLAND, ['garland', 'tinsel'])).toEqual([
    { right: true, remark: '' },
    { right: false, remark: '' },
  ]);
});

it('takes every answer and other form of the questions kept here', () => {
  for (const question of PACKED) {
    for (const said of [question.answer, question.needs, ...question.accept])
      expect(isPlainlyRight(question, said), `${question.text} ${said}`).toBe(true);
  }
});
