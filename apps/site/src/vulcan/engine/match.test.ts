import { describe, expect, it } from 'vitest';
import type { Happening } from '@/vulcan/engine/arena';
import { block } from '@/vulcan/engine/blocks';
import {
  endTurn,
  fallLate,
  medalFor,
  NOTHING,
  startMatch,
  tallyOf,
  type Match,
  type Player,
  type Rules,
  type Standing,
  type Tally,
} from '@/vulcan/engine/match';

const STANDING: Standing = { gold: 3, eagles: [5, 5], pullable: 9 };
const seats = (count: number): Player[] =>
  Array.from({ length: count }, () => ({ bot: false, powers: ['bolt'] }));

const begin = (goal: Rules['goal'], count: number, rounds = 5) =>
  startMatch({ goal, rounds, medals: [1, 2, 5] }, seats(count));

const go = (match: Match, tally: Partial<Tally> = {}, standing: Partial<Standing> = {}) =>
  endTurn(match, 'hammer', { ...NOTHING, ...tally }, { ...STANDING, ...standing });

describe('one player bringing down gold', () => {
  it('earns a better medal for fewer throws', () => {
    const first = go(begin('gold', 1), {}, { gold: 0 });
    expect(first.result).toMatchObject({ winners: [0], medal: 3 });
    const third = go(go(go(begin('gold', 1))), {}, { gold: 0 });
    expect(third.result).toMatchObject({ winners: [0], medal: 1 });
    expect(medalFor(6, [1, 2, 5])).toBeNull();
  });

  it('runs out of throws', () => {
    let match = begin('gold', 1, 2);
    match = go(match);
    expect(match.result).toBeNull();
    expect(go(match).result).toEqual({ winners: [], medal: null, hearth: false });
  });

  it('pays a throw for each gorgon, and can lose by it', () => {
    expect(go(begin('gold', 1), { gorgons: 1 }).taken).toEqual([2]);
    expect(go(begin('gold', 1, 2), { gorgons: 2 }, { gold: 0 }).result?.winners).toEqual([]);
  });

  it('gets a throw back for each laurel, but never more than were thrown', () => {
    const third = go(go(go(begin('gold', 1))), { laurels: 1 });
    expect(third.taken).toEqual([2]);
    expect(go(begin('gold', 1), { laurels: 3 }).taken).toEqual([0]);
  });

  it('loses when the sacred fire falls, even with the last of the gold', () => {
    const { result } = go(begin('gold', 1), { hearth: true, gold: 3 }, { gold: 0 });
    expect(result).toEqual({ winners: [], medal: null, hearth: true });
  });
});

describe('what falls after the turn is over', () => {
  const late = (match: Match, by: number, tally: Partial<Tally>, standing = STANDING) =>
    fallLate(match, by, { ...NOTHING, ...tally }, standing);

  it('wins with the throws there have been, and is not a throw of its own', () => {
    const first = go(begin('gold', 1));
    expect(late(first, 0, { gold: 1 }).taken).toEqual([1]);
    const { result } = late(first, 0, { gold: 1 }, { ...STANDING, gold: 0 });
    expect(result).toMatchObject({ winners: [0], medal: 3 });
  });

  it('still costs a throw for a gorgon', () => {
    expect(late(go(begin('gold', 1)), 0, { gorgons: 1 }).taken).toEqual([2]);
  });

  it('goes to whoever threw, and leaves the turn with the next', () => {
    const match = late(go(begin('spoils', 2)), 0, { gold: 3 });
    expect(match).toMatchObject({ scores: [3, 0], taken: [1, 0], turn: 1 });
  });
});

describe('a duel', () => {
  it('gives the second player as many throws as the first', () => {
    const first = go(begin('duel', 2), { eagles: [0, 5] }, { eagles: [5, 0] });
    expect(first).toMatchObject({ result: null, turn: 1 });
    expect(go(first, {}, { eagles: [5, 0] }).result?.winners).toEqual([0]);
  });

  it('is nobody’s alone when both lose everything', () => {
    const first = go(begin('duel', 2), { eagles: [0, 5] }, { eagles: [5, 0] });
    const second = go(first, { eagles: [5, 0] }, { eagles: [0, 0] });
    expect(second.result?.winners).toEqual([0, 1]);
  });

  it('counts an eagle of one’s own for the other side', () => {
    expect(go(begin('duel', 2), { eagles: [1, 0] }).scores).toEqual([0, 1]);
  });

  it('goes to whoever is ahead after the last round', () => {
    const first = go(begin('duel', 2, 1), { eagles: [0, 1] });
    expect(go(first).result?.winners).toEqual([0]);
  });
});

describe('the contests', () => {
  it('give the most gold the win once it is all gone', () => {
    const first = go(begin('spoils', 2), { gold: 2 });
    expect(go(first, { gold: 3 }, { gold: 0 }).result?.winners).toEqual([1]);
  });

  it('never take more gold for a gorgon than there is', () => {
    expect(go(begin('spoils', 2), { gorgons: 3 }).scores).toEqual([0, 0]);
  });

  it('put out whoever lets the sacred fire fall, whatever they had', () => {
    const match = go(begin('vigil', 3), { gold: 9, hearth: true });
    expect(match.result?.winners).toEqual([1, 2]);
  });

  it('go on without whoever let a block fall, until one is left', () => {
    const first = go(begin('tongs', 3), { pulled: 1, dropped: 1 });
    expect(first).toMatchObject({ result: null, out: [true, false, false], turn: 1 });
    const second = go(first, { pulled: 1 });
    const third = go(second, { pulled: 1 });
    expect(third.turn).toBe(1);
    expect(go(third, { dropped: 2 }).result?.winners).toEqual([2]);
  });
});

it('lets each power be used once, by each player', () => {
  const match = endTurn(begin('spoils', 2), 'bolt', NOTHING, STANDING);
  expect(match.left).toEqual([[], ['bolt']]);
});

it('counts what happened by what each block is', () => {
  const at = [0, 0, 0] as const;
  const size = [1, 1, 1] as const;
  const blocks = [
    block('gold', at, size, { worth: 3 }),
    block('gorgon', at, size, { worth: 2 }),
    block('eagle', at, size, { side: 1 }),
    block('hearth', at, size),
    block('timber', at, size),
    block('laurel', at, size),
  ];
  const happenings: Happening[] = [
    { type: 'quake' },
    { type: 'scored', id: 0, at },
    { type: 'fell', id: 1, at },
    { type: 'fell', id: 2, at },
    { type: 'fell', id: 3, at },
    { type: 'fell', id: 4, at },
    { type: 'broke', id: 4, at },
    { type: 'laurel', id: 5, at },
    { type: 'crumbled', id: 2, at },
    { type: 'frost', at, radius: 2 },
  ];
  expect(tallyOf(happenings, blocks, 4)).toEqual({
    gold: 3,
    gorgons: 2,
    laurels: 1,
    hearth: true,
    eagles: [0, 1],
    pulled: 1,
    dropped: 3,
  });
});
