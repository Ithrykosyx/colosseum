import { expect, it } from 'vitest';
import { boardOf, edgesAt, endsOf } from '@/pallas/engine/board';
import { choose, skipPeace } from '@/pallas/engine/bot';
import { newGame, play, replay, upcoming, type Setup } from '@/pallas/engine/game';
import { settleSites, stakes } from '@/pallas/engine/peace';
import { actionSchema, PATRONS, type Action } from '@/pallas/engine/state';
import type { Mode } from '@/pallas/engine/tiles';

const setup = (players: number, seed: number, mode: Mode = 'standard'): Setup => ({
  players: Array.from({ length: players }, (_, index) => ({
    patron: PATRONS[index] ?? 'pan',
    bot: true,
  })),
  length: 'short',
  mode,
  seed,
});

function playOut(start: Setup) {
  let game = newGame(start);
  const actions: Action[] = [];
  while (game.phase !== 'over' && actions.length < 6000) {
    const action = choose(game);
    const next = action && play(game, action);
    if (!next) throw new Error(`Stuck in ${game.phase}: ${JSON.stringify(action)}`);
    actions.push(action);
    game = next;
  }
  return { game, actions };
}

it.each<[number, Mode]>([
  [2, 'standard'],
  [3, 'standard'],
  [4, 'standard'],
  [5, 'standard'],
  [6, 'standard'],
  [3, 'chaos'],
  [9, 'chaos'],
])('is played to the end by %i homunculi on %s tiles', (players, mode) => {
  const start = setup(players, 40 + players, mode);
  const { game, actions } = playOut(start);
  expect(game.outcome).not.toBeNull();
  for (const action of actions) expect(actionSchema.safeParse(action).success).toBe(true);
  for (const { hand } of game.players) {
    expect(Math.min(...Object.values(hand))).toBeGreaterThanOrEqual(0);
  }
  // What is saved is only the moves, so playing them again must give the same game.
  const again = replay(start, actions);
  expect(again.game).toEqual(game);
  expect(again.actions).toHaveLength(actions.length);
});

/** The fewest towns that would leave no corner free, or null if it takes more than `most`. */
function fewestToFill(corners: readonly string[], most: number): number | null {
  const near = (corner: string) => [corner, ...edgesAt(corner).flatMap(endsOf)];
  const fill = (free: readonly string[], left: number): number | null => {
    const [first] = free;
    if (first === undefined) return 0;
    // A town takes four corners at most: its own and three beside it.
    if (free.length > left * 4) return null;
    // Something has to go on the first free corner, or beside it.
    const counts = near(first)
      .filter((corner) => free.includes(corner))
      .flatMap(
        (corner) =>
          fill(
            free.filter((each) => !near(corner).includes(each)),
            left - 1,
          ) ?? [],
      );
    return counts.length > 0 ? Math.min(...counts) + 1 : null;
  };
  return fill(corners, most);
}

it.each([6, 7, 8, 9])('has room for the towns of %i players, wherever they put them', (count) => {
  const game = newGame(setup(count, 1, 'chaos'));
  expect(fewestToFill(settleSites(game), count - 1)).toBeNull();
});

it('lets nobody begin the war without land, however many share it', () => {
  // By the time all of it is laid here, others hold every zone.
  let game = newGame(setup(9, 33, 'chaos'));
  while (game.phase !== 'verdict') {
    const action = choose(game);
    const next = action && play(game, action);
    if (!next) throw new Error(`Stuck in ${game.phase}`);
    game = next;
  }
  const held = game.players.map(
    (_, player) => game.war?.zones.filter(({ owner }) => owner === player).length,
  );
  expect(held).not.toContain(0);
});

it('can skip the peace, to a war on land that was laid by the rules', () => {
  const start = setup(3, 8);
  const { game, actions } = replay(start, skipPeace(newGame(start)));
  expect(game).toMatchObject({ phase: 'levy', outcome: null, deck: [] });
  expect(game.tiles.length).toBeGreaterThan(30);
  expect(actions).toEqual(skipPeace(newGame(start)));
});

it('stops a replay at the first move the rules do not allow', () => {
  const start = setup(2, 9);
  const { actions } = playOut(start);
  const broken = [...actions.slice(0, 5), { type: 'march-to-war' } as const, ...actions.slice(5)];
  expect(replay(start, broken).actions).toEqual(actions.slice(0, 5));
});

it('leaves the game it is given alone', () => {
  const game = newGame(setup(3, 5));
  const copy = structuredClone(game);
  const action = choose(game);
  if (action) play(game, action);
  expect(game).toEqual(copy);
});

it('knows whose turn comes next, from the first town to the end of the war', () => {
  let game = newGame(setup(4, 12));
  expect(upcoming(game)).toEqual([1, 2, 3]);
  let changes = 0;
  while (game.phase !== 'over') {
    const action = choose(game);
    const next = action && play(game, action);
    if (!next) throw new Error(`Stuck in ${game.phase}`);
    const isPassed = next.turn !== game.turn && next.phase !== 'verdict' && next.phase !== 'over';
    if (isPassed && game.phase !== 'verdict') {
      expect(next.turn).toBe(upcoming(game)[0]);
      changes++;
    }
    // Nobody is left to come once the last goods are spent.
    if (game.phase === 'last' && next.phase === 'verdict') expect(upcoming(game)).toEqual([]);
    game = next;
  }
  expect(changes).toBeGreaterThan(30);
  expect(upcoming(game)).toEqual([]);
});

it('gives everyone closed land in reverse order, if the game begins with enough', () => {
  const settled = (players: number, seed: number) => {
    let game = newGame(setup(players, seed));
    while (game.phase === 'settle') {
      const action = choose(game);
      const next = action && play(game, action);
      if (!next) throw new Error('Cannot settle');
      if (next.turn !== game.turn) expect(next.turn).toBe(upcoming(game)[0]);
      game = next;
    }
    return game;
  };
  const start = settled(2, 1);
  expect(start).toMatchObject({ phase: 'stake', turn: 1 });
  expect(upcoming(start)).toEqual([0]);
  const [first, second] = stakes(start).map(({ id }) => id);
  if (first === undefined || second === undefined) throw new Error('Too little closed land');
  const open = boardOf(start.tiles).regions.find((region) => region.open > 0);
  expect(play(start, { type: 'stake', region: open?.id ?? 0 })).toBeNull();

  const between = play(start, { type: 'stake', region: first });
  if (!between) throw new Error('Refused');
  expect(between).toMatchObject({ phase: 'stake', turn: 0 });
  expect(play(between, { type: 'stake', region: first })).toBeNull();
  const after = play(between, { type: 'stake', region: second });
  expect(after).toMatchObject({ phase: 'roll', turn: 0, hoplites: [] });
  expect(after?.deeds.map(({ region, shares }) => ({ region, shares }))).toEqual([
    { region: first, shares: [0, 1] },
    { region: second, shares: [1, 0] },
  ]);

  // One closed region is not enough for three.
  const few = settled(3, 1);
  expect(stakes(few)).toHaveLength(1);
  expect(few).toMatchObject({ phase: 'roll', turn: 0, deeds: [] });
});

it('refuses a move that belongs to another step', () => {
  const game = newGame(setup(2, 1));
  expect(play(game, { type: 'roll' })).toBeNull();
  expect(play(game, { type: 'march-to-war' })).toBeNull();
});

it('gives everyone the same number of tiles to lay', () => {
  for (const players of [2, 3, 4, 5, 6]) {
    expect(newGame(setup(players, 1)).deck.length % players).toBe(0);
  }
});

it('lets whoever rolls highest begin, and those who tie roll again', () => {
  let ties = 0;
  for (let seed = 0; seed < 30; seed++) {
    const start = setup(6, seed);
    const { players, opening } = newGame(start);
    expect(players.map(({ patron }) => patron)).toEqual(
      opening.map(({ seat }) => start.players[seat]?.patron),
    );
    expect(new Set(opening.map(({ seat }) => seat)).size).toBe(6);
    const sums = opening.map(({ rolls }) => rolls.map(([a, b]) => a + b));
    sums.slice(1).forEach((after, index) => {
      const before = sums[index] ?? [];
      const at = before.findIndex((sum, round) => sum !== after[round]);
      ties += at;
      expect(before[at]).toBeGreaterThan(after[at] ?? Infinity);
    });
  }
  expect(ties).toBeGreaterThan(0);
});

it('lets a person who plays only computers begin, with the highest roll', () => {
  const firsts = (people: number[]) =>
    Array.from({ length: 30 }, (_, seed) => {
      const start = setup(4, seed);
      start.players.forEach((player, seat) => (player.bot = !people.includes(seat)));
      const { players, opening } = newGame(start);
      expect(opening.map(({ seat }) => seat).sort()).toEqual([0, 1, 2, 3]);
      expect(players.map(({ patron }) => patron)).toEqual(
        opening.map(({ seat }) => start.players[seat]?.patron),
      );
      const sums = opening.map(({ rolls: [[a, b] = [0, 0]] }) => a + b);
      expect(sums[0]).toBe(Math.max(...sums));
      return opening[0]?.seat;
    });
  expect(new Set(firsts([2]))).toEqual(new Set([2]));
  // Among several people, or none, the dice decide.
  expect(new Set(firsts([1, 2])).size).toBe(4);
  expect(new Set(firsts([])).size).toBe(4);
});

it('gives everyone one more turn without dice once the last tile lies', () => {
  let game = newGame(setup(3, 21));
  const last: number[] = [];
  while (game.phase !== 'verdict') {
    if (game.phase === 'last') {
      expect(play(game, { type: 'roll' })).toBeNull();
      if (last.at(-1) !== game.turn) last.push(game.turn);
    }
    const action = choose(game);
    const next = action && play(game, action);
    if (!next) throw new Error(`Stuck in ${game.phase}`);
    game = next;
  }
  expect(last).toEqual([0, 1, 2]);
});
