import { describe, expect, it } from 'vitest';
import { choose } from '@/pallas/engine/bot';
import { newGame, play, replay, upcoming, type Setup } from '@/pallas/engine/game';
import { claims, spotsOf } from '@/pallas/engine/peace';
import { neighbour, SIDES } from '@/pallas/engine/hex';
import { PATRONS, type Action, type Game, type Turn } from '@/pallas/engine/state';
import type { Design, Land, Mode } from '@/pallas/engine/tiles';
import { seenBy, turnsIn } from '@/pallas/engine/turns';
import { heldBy, targets, zoneOf } from '@/pallas/engine/war';

const setup = (players: number, seed: number, mode: Mode = 'chaos'): Setup => ({
  players: PATRONS.slice(0, players).map((patron) => ({ patron, bot: true })),
  length: 'short',
  mode,
  seed,
});

function must(game: Game, action: Action | null): Game {
  const next = action && play(game, action);
  if (!next) throw new Error(`Refused in ${game.phase}: ${JSON.stringify(action)}`);
  return next;
}
/** One move by a player, as a homunculus would make it. */
function moveBy(game: Game, by: number): { game: Game; action: Action } {
  const chosen = choose(seenBy(game, by));
  const action = chosen && { ...chosen, by };
  return { game: must(game, action), action: action as Action };
}
/** Everyone whose turn it is makes a move in turn, until it is as it should be. */
function playUntil(from: Game, isThere: (game: Game) => boolean, actions: Action[] = []) {
  let game = from;
  for (let n = 0; !isThere(game) && game.phase !== 'over' && n < 9000; n++) {
    const now = turnsIn(game);
    const by = now[n % now.length];
    const next = by === undefined ? choose(game) : null;
    if (next) [game] = [must(game, next), actions.push(next)];
    else if (by !== undefined) {
      const moved = moveBy(game, by);
      game = moved.game;
      actions.push(moved.action);
    }
  }
  return game;
}
const settled = (players: number, seed = 5, mode: Mode = 'chaos') =>
  playUntil(newGame(setup(players, seed, mode)), ({ phase }) => phase === 'roll');

describe('who plays at the same time', () => {
  it.each<[number, ...number[][]]>([
    [7, [0, 2, 4, 6], [1, 3, 5]],
    [8, [0, 2, 4, 6], [1, 3, 5, 7]],
    [9, [0, 3, 6], [1, 4, 7], [2, 5, 8]],
  ])('takes %i players in groups, one after the other', (players, ...groups) => {
    let game = settled(players);
    for (const group of [...groups, groups[0] ?? []]) {
      expect(turnsIn(game)).toEqual(group);
      const [first] = group;
      const rest = groups.flat().filter((each) => !group.includes(each));
      expect(upcoming(game).toSorted()).toEqual(rest.toSorted());
      // Everyone can begin before anyone has finished.
      for (const by of [...group].reverse()) game = must(game, { type: 'roll', by });
      expect(turnsIn(game)).toEqual(group);
      game = playUntil(game, (each) => !turnsIn(each).includes(first ?? -1));
      game = playUntil(game, (each) => !turnsIn(each).some((player) => group.includes(player)));
    }
  });

  it.each<[number, Mode]>([
    [6, 'chaos'],
    [6, 'standard'],
  ])('leaves %i players on %s tiles one turn at a time', (players, mode) => {
    const game = settled(players, 5, mode);
    expect(turnsIn(game)).toEqual([0]);
    expect(play(game, { type: 'roll', by: 1 })).toBeNull();
  });

  it('settles one by one, and refuses whoever is not in the group', () => {
    expect(turnsIn(newGame(setup(8, 5)))).toEqual([0]);
    const game = settled(8);
    expect(play(game, { type: 'roll', by: 1 })).toBeNull();
    // And whoever has ended their turn is done, until it is their group's again.
    const done = playUntil(game, (each) => turnsIn(each).length === 3);
    const gone = [0, 2, 4, 6].find((each) => !turnsIn(done).includes(each)) ?? 0;
    expect(play(done, { type: 'end', by: gone })).toBeNull();
    expect(upcoming(done)).toContain(gone);
  });
});

describe('in peace', () => {
  it('lets each draw, lay and claim a tile of their own', () => {
    let game = settled(8);
    for (const by of [0, 2]) game = must(must(game, { type: 'roll', by }), { type: 'draw', by });
    const [mine, theirs] = [seenBy(game, 0), seenBy(game, 2)];
    expect(mine.drawn).not.toBeNull();
    expect(theirs.drawn).not.toBeNull();
    expect(game.deck).toHaveLength(newGame(setup(8, 5)).deck.length - 2);
    const laid = moveBy(game, 0).game;
    expect(seenBy(laid, 2)).toMatchObject({ phase: 'explore', drawn: theirs.drawn });
  });

  it('claims on the tile that was laid by whoever claims, and not on the last one', () => {
    for (let seed = 0; seed < 40; seed++) {
      let game = settled(8, seed);
      for (const by of [0, 2]) {
        for (const type of ['roll', 'draw'] as const) game = must(game, { type, by });
        game = moveBy(game, by).game;
      }
      if ([0, 2].some((by) => seenBy(game, by).phase !== 'claim')) continue;
      const mine = seenBy(game, 0);
      const side = claims(mine).find((each) => typeof each === 'number');
      if (side === undefined) continue;
      const tile = mine.laid;
      // Someone else’s was laid after it.
      expect(seenBy(game, 2).laid).toBeGreaterThan(tile ?? Infinity);
      const claimed = must(game, { type: 'claim', side, by: 0 });
      const placed = claimed.hoplites.find(({ player }) => player === 0);
      if (!placed) continue;
      expect(Math.floor(placed.area / 6)).toBe(tile);
      return;
    }
    throw new Error('Nobody could claim');
  });

  it('gives another tile to whoever holds one that no longer fits', () => {
    const all = (land: Land): Design => ({ lands: SIDES.map(() => land), temple: null });
    const start = settled(8);
    const [f, q, p] = ['forest', 'quarry', 'pasture'] as const;
    const middle = { q: 0, r: 0, lands: [f, f, f, f, f, p], temple: null, number: 5 };
    const other = start.others.map((each): Turn =>
      each.player === 2 ? { ...each, phase: 'explore', drawn: all(p) } : each,
    );
    const game: Game = {
      ...start,
      tiles: [middle],
      towns: {},
      roads: {},
      deck: [all(q)],
      phase: 'explore',
      drawn: { lands: [q, q, p, q, q, q], temple: null },
      others: other,
    };
    expect(spotsOf(seenBy(game, 2))).toHaveLength(1);
    const place = neighbour(middle, 5);
    const laid = must(game, { type: 'lay', place, turn: 0, by: 0 });
    // It lies at the bottom of the pile, and the next one is theirs to draw.
    expect(seenBy(laid, 2)).toMatchObject({ phase: 'draw', drawn: null });
    expect(laid.deck).toEqual([all(p), all(q)]);
  });

  it('loses no tile, and leaves nobody with one that they cannot lay', () => {
    for (let seed = 0; seed < 4; seed++) {
      const start = settled(9, seed);
      const lying = ({ tiles }: Game) => tiles.filter(({ lands }) => lands.length > 0).length;
      const all = start.deck.length + lying(start);
      const end = playUntil(start, (game) => {
        const views = turnsIn(game).map((each) => seenBy(game, each));
        const held = views.filter(({ drawn }) => drawn);
        if (game.deck.length > 0) expect(game.deck.length + held.length + lying(game)).toBe(all);
        for (const view of held) expect(spotsOf(view).length).toBeGreaterThan(0);
        return game.phase === 'verdict';
      });
      expect(end.phase).toBe('verdict');
    }
  });
});

describe('in war', () => {
  const start = setup(9, 7);
  const war = () => {
    const actions: Action[] = [];
    const game = playUntil(newGame(start), ({ phase }) => phase === 'levy', actions);
    return { game, actions };
  };

  it('raises and strikes in groups, the lowest scores first', () => {
    const { game } = war();
    const order = game.war?.order ?? [];
    expect(turnsIn(game)).toEqual([order[0], order[3], order[6]]);
    for (const each of turnsIn(game)) {
      expect(seenBy(game, each).war?.levy).toBeGreaterThanOrEqual(5);
    }
  });

  it('keeps others off the zones between which someone is still moving in', () => {
    let seen = 0;
    playUntil(war().game, (game) => {
      for (const each of turnsIn(game)) {
        const { assault } = seenBy(game, each).war ?? {};
        if (!assault) continue;
        for (const other of turnsIn(game).filter((player) => player !== each)) {
          const view = seenBy(game, other);
          if (view.phase !== 'attack' || !view.war) continue;
          const prey = heldBy(view.war, other).flatMap(({ region }) => targets(view, region));
          expect(prey).not.toContain(assault.from);
          expect(prey).not.toContain(assault.to);
          seen++;
        }
        expect(zoneOf(game, assault.from)?.owner).toBe(each);
      }
      return false;
    });
    expect(seen).toBeGreaterThan(0);
  });

  it.each([7, 8, 9])('is played to the end by %i, and plays out the same again', (players) => {
    const begun = setup(players, 40 + players);
    const actions: Action[] = [];
    const game = playUntil(
      newGame(begun),
      (each) => {
        // Whoever has lost everything has no turn left to end.
        const { war: now } = each;
        if (now && each.phase !== 'verdict')
          for (const player of turnsIn(each)) expect(heldBy(now, player).length).toBeGreaterThan(0);
        return false;
      },
      actions,
    );
    expect(game.phase).toBe('over');
    expect(turnsIn(game)).toEqual([]);
    expect(replay(begun, actions).game).toEqual(game);
  });
});
