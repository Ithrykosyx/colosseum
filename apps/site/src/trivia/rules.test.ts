import { expect, it } from 'vitest';
import { seeded } from '@colosseum/core/random';
import {
  addCategory,
  answer,
  askNext,
  begin,
  clean,
  DEFAULTS,
  edit,
  isAnswered,
  LONGEST,
  MOST_PLAYERS,
  mostFor,
  newGame,
  PACE,
  planned,
  ranked,
  rule,
  seat,
  viewOf,
  WAGER,
  type Game,
} from '@/trivia/rules';

const QUESTION = {
  category: 'Christmas',
  text: 'What is made by threading popped corn?',
  answer: 'Popcorn garland',
  accept: [],
  needs: 'garland',
  fact: 'It is eaten by birds afterwards.',
};
const must = (game: Game | null): Game => {
  if (!game) throw new Error('There was no seat');
  return game;
};
/** Ada and Ben, being asked the first of ten questions. */
function asking(): Game {
  const lobby = must(seat(must(seat(newGame(DEFAULTS, ['Christmas']), 'a', 'Ada')), 'b', 'Ben'));
  return askNext(
    { ...begin(lobby, seeded(1)), queue: Array.from({ length: 10 }, () => QUESTION) },
    0,
  );
}
const chipsOf = (game: Game, id: string) => game.players.find((player) => player.id === id)?.chips;
const scoreOf = (game: Game, id: string) => game.players.find((player) => player.id === id)?.score;

it('lets a player bet eight twice in a row, for sixteen chips', () => {
  const first = rule(answer(asking(), 'a', 'garland', 8), 'a', true);
  const second = rule(answer(askNext(first, 0), 'a', 'garland', 8), 'a', true);
  expect(chipsOf(second, 'a')).toBe(DEFAULTS.length * PACE - 16);
  expect(scoreOf(second, 'a')).toBe(16);
});

it('always leaves enough to bet the least on every question that is left', () => {
  let game = asking();
  for (let number = 1; number <= DEFAULTS.length; number++) {
    game = answer(game, 'a', 'garland', 99);
    const wager = game.replies.a?.wager ?? 0;
    expect(wager).toBeGreaterThanOrEqual(WAGER.least);
    expect(wager).toBeLessThanOrEqual(WAGER.most);
    if (number < DEFAULTS.length) game = askNext(game, 0);
  }
  expect(chipsOf(game, 'a')).toBe(0);
});

it('takes the least for a pass, and nothing from someone who is away', () => {
  const game = answer(asking(), 'a', '   ', 9);
  expect(game.replies.a).toMatchObject({ text: '', wager: WAGER.least });
  expect(isAnswered(game)).toBe(false);
  const away = edit(game, 'b', (player) => ({ ...player, gone: true }));
  expect(isAnswered(away)).toBe(true);
  expect(chipsOf(away, 'b')).toBe(DEFAULTS.length * PACE);
});

it('counts only the first answer, and only while the question is open', () => {
  const game = answer(asking(), 'a', 'garland', 3);
  expect(answer(game, 'a', 'something else', 5)).toBe(game);
  expect(answer({ ...asking(), phase: 'reveal' }, 'a', 'garland', 3).replies).toEqual({});
  expect(answer(game, 'stranger', 'garland', 3)).toBe(game);
});

it('moves the score with every ruling, and never twice for the same one', () => {
  const wrong = rule(answer(asking(), 'a', 'string', 6), 'a', false, 'Nice try.');
  expect(scoreOf(wrong, 'a')).toBe(0);
  const right = rule(wrong, 'a', true);
  expect(scoreOf(right, 'a')).toBe(6);
  expect(right.replies.a?.remark).toBe('');
  expect(scoreOf(rule(right, 'a', true), 'a')).toBe(6);
  expect(scoreOf(rule(right, 'a', false), 'a')).toBe(0);
});

it('shows nobody the answer, or what others said, before it is revealed', () => {
  const game = answer(asking(), 'b', 'popcorn string', 4);
  const shown = JSON.stringify(viewOf(game, 'a', true, 0));
  for (const secret of ['Popcorn garland', 'popcorn string', QUESTION.fact, 'needs'])
    expect(shown).not.toContain(secret);
  expect(viewOf(game, 'a', true, 0).answered).toEqual(['b']);
  const open = viewOf({ ...game, phase: 'reveal' }, 'a', true, 0);
  expect(open.question?.answer).toBe('Popcorn garland');
  expect(open.replies.b?.text).toBe('popcorn string');
});

it('seats someone who joins late with chips for the questions that are left', () => {
  const later = { ...asking(), number: 4 };
  expect(chipsOf(must(seat(later, 'c', 'Cleo')), 'c')).toBe(7 * PACE);
  expect(chipsOf(must(seat({ ...later, phase: 'reveal' }, 'c', 'Cleo')), 'c')).toBe(6 * PACE);
});

it('gives everyone a sign of their own, and a seat back to whoever returns', () => {
  let game = newGame(DEFAULTS, []);
  for (let n = 0; n < MOST_PLAYERS; n++) game = must(seat(game, `p${n}`, `Player ${n}`));
  expect(new Set(game.players.map(({ sigil }) => sigil)).size).toBe(MOST_PLAYERS);
  expect(seat(game, 'late', 'Late')).toBeNull();
  const away = edit(game, 'p3', (player) => ({ ...player, gone: true, score: 9 }));
  const back = must(seat(away, 'p3', 'Player 3'));
  expect(back.players[3]).toMatchObject({ gone: false, score: 9, sigil: 3 });
});

it('begins another game level, without whoever has gone', () => {
  const over = edit(rule(answer(asking(), 'a', 'garland', 9), 'a', true), 'b', (player) => ({
    ...player,
    gone: true,
  }));
  const next = begin(over, seeded(2));
  expect(next.players).toEqual([
    expect.objectContaining({ id: 'a', score: 0, chips: DEFAULTS.length * PACE }),
  ]);
});

it('asks about every category as often, and not twice in a row', () => {
  for (let seed = 0; seed < 30; seed++) {
    const plan = planned(['a', 'b', 'c'], 15, seeded(seed));
    for (const each of ['a', 'b', 'c']) expect(plan.filter((one) => one === each)).toHaveLength(5);
    expect(plan.some((each, i) => each === plan[i + 1])).toBe(false);
  }
  expect(planned(['only'], 3, seeded(1))).toEqual(['only', 'only', 'only']);
  expect(planned([], 3, seeded(1))).toEqual([]);
});

it('keeps categories short, on one line and different', () => {
  const game = addCategory(newGame(DEFAULTS, ['Movies']), 'movies');
  expect(game.categories).toEqual(['Movies']);
  expect(addCategory(game, '  \u200b ').categories).toEqual(['Movies']);
  expect(addCategory(game, 'Lego\n\nsets').categories).toEqual(['Movies', 'Lego sets']);
  expect(clean('x'.repeat(200), LONGEST.category)).toHaveLength(LONGEST.category);
});

it('ranks those who are level in the same place', () => {
  const players = [3, 9, 3, 1].map((score, n) => ({ ...asking().players[0], id: `${n}`, score }));
  expect(ranked(players as Game['players']).map(({ place }) => place)).toEqual([1, 2, 2, 4]);
});

it('leaves everything to bet on the last question', () => {
  expect(mostFor(7, { number: 10, settings: DEFAULTS })).toBe(7);
  expect(mostFor(50, { number: 10, settings: DEFAULTS })).toBe(WAGER.most);
});
