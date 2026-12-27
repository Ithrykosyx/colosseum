// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { Arena, loadPhysics, type Happening } from '@/vulcan/engine/arena';
import { block, type Block, type Kind, type Vec } from '@/vulcan/engine/blocks';
import { crib } from '@/vulcan/engine/build';
import { duel } from '@/vulcan/engine/castles';
import { stack } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import type { Shot } from '@/vulcan/engine/weapons';

const FLOOR = block('adamant', [0, 1, 0], [8, 2, 8]);

/** Lets everything come to rest, and gives back all that happened. */
function settle(arena: Arena): Happening[] {
  const all: Happening[] = [];
  for (let tick = 0; tick < 1000 && !arena.settled; tick++) all.push(...arena.step());
  expect(arena.settled).toBe(true);
  return all;
}

function after(blocks: readonly Block[], shot: Shot) {
  const arena = new Arena(blocks);
  arena.throw(shot);
  const happenings = settle(arena);
  return { arena, happenings, types: happenings.map(({ type }) => type) };
}

const hammer = (at: Vec, heat: number): Shot => ({
  weapon: 'hammer',
  from: [at[0], at[1] + 1, at[2] + 13],
  to: at,
  heat,
});

const cube = (kind: Kind, at: Vec = [0, 2.6, 0]) => block(kind, at, [1.2, 1.2, 1.2]);
const toppled = ({ pieces }: Arena) => pieces.filter(({ fallen }) => fallen).length;

let early: Arena;

beforeAll(async () => {
  const [one, two] = [loadPhysics(), loadPhysics()];
  await one;
  early = new Arena([FLOOR, cube('timber')]);
  await two;
});

it('keeps an arena alive when the engine is asked for twice at once', () => {
  early.throw(hammer([0, 2.6, 0], 1));
  expect(settle(early).length).toBeGreaterThan(0);
});

describe('blows', () => {
  it('break timber where marble holds', () => {
    expect(after([FLOOR, cube('timber')], hammer([0, 2.6, 0], 0.6)).types).toContain('broke');
    expect(after([FLOOR, cube('marble')], hammer([0, 2.6, 0], 0.6)).types).not.toContain('broke');
  });

  it('break marble at white heat, but never iron', () => {
    expect(after([FLOOR, cube('marble')], hammer([0, 2.6, 0], 1)).types).toContain('broke');
    expect(after([FLOOR, cube('iron')], hammer([0, 2.6, 0], 1)).types).not.toContain('broke');
  });

  it('never move adamant', () => {
    const { arena } = after([FLOOR, cube('iron')], hammer([0, 2.6, 0], 1));
    expect(nth(arena.pieces, 0).at).toEqual(FLOOR.at);
  });

  it('score gold once, when it is struck hard', () => {
    const { types, arena } = after([FLOOR, cube('gold')], hammer([0, 2.6, 0], 1));
    expect(types.filter((type) => type === 'scored')).toHaveLength(1);
    expect(nth(arena.pieces, 1).state).toBe('gone');
  });

  it('make mist vanish at a touch', () => {
    expect(after([FLOOR, cube('mist')], hammer([0, 2.6, 0], 0.6)).types).toContain('vanished');
  });
});

describe('falling', () => {
  const drop = (kind: Kind) => {
    const arena = new Arena([block('adamant', [20, 0.5, 0], [1, 1, 1]), cube(kind)], true);
    return settle(arena).map(({ type }) => type);
  };

  it('scores gold and bursts Greek fire', () => {
    expect(drop('gold')).toEqual(['scored']);
    expect(drop('fire')).toContain('burst');
  });

  it('is reported once for anything else', () => {
    expect(drop('eagle')).toEqual(['fell']);
    expect(drop('gorgon')).toEqual(['fell']);
  });
});

it('bursts outward alike on every side', () => {
  const sides: Vec[] = [
    [2, 2.4, 0],
    [-2, 2.4, 0],
    [0, 2.4, 2],
    [0, 2.4, -2],
  ];
  const size: Vec = [0.8, 0.8, 0.8];
  const arena = new Arena([
    FLOOR,
    block('fire', [0, 2.4, 0], size),
    ...sides.map((at) => block('iron', at, size)),
  ]);
  arena.throw({ weapon: 'bolt', from: [0, 5, 12], to: [0, 2.4, 0], heat: 0 });
  for (let tick = 0; tick < 20; tick++) arena.step();
  const reached = arena.pieces.slice(2).map(({ at: [x, , z] }) => Math.hypot(x, z));
  for (const distance of reached) {
    expect(distance).toBeGreaterThan(2.5);
    expect(distance).toBeCloseTo(nth(reached, 0), 1);
  }
});

describe('a tower', () => {
  const tower = [FLOOR, ...crib([0, 2, 0], 10, 'timber')];

  it('topples when it is hit above its heart and holds when hit below', () => {
    const { heart } = new Arena(tower);
    const high = after(tower, hammer([0, heart + 1.3, 0], 0.7));
    const low = after(tower, hammer([0, 2.7, 0], 0.7));
    expect(toppled(high.arena)).toBeGreaterThan(5);
    expect(toppled(low.arena)).toBe(0);
  });

  it('keeps its heart where it was as blocks fall', () => {
    const arena = new Arena(tower);
    const { heart } = arena;
    arena.throw(hammer([0, heart + 1.3, 0], 1));
    settle(arena);
    expect(arena.heart).toBe(heart);
    expect(arena.fork([0, 0, 0]).heart).toBe(heart);
  });

  it('falls the same way every time', () => {
    const poses = () => after(tower, hammer([0, 6, 0], 0.9)).arena.pieces.map(({ at }) => at);
    expect(poses()).toEqual(poses());
  });

  it('is left alone by whatever is tried out in a fork', () => {
    const arena = new Arena(tower);
    const fork = arena.fork([0, 0, 0]);
    fork.throw(hammer([0, 6, 0], 1));
    settle(fork);
    expect(toppled(fork)).toBeGreaterThan(0);
    expect(arena.pieces.map(({ at }) => at)).toEqual(tower.map(({ at }) => at));
  });
});

describe('powers', () => {
  it('shake only the castle under the mark', () => {
    const blocks = duel(0, 'timber');
    const { arena } = after(blocks, {
      weapon: 'quake',
      from: [0, 7, -2],
      to: [0, 5, 15],
      heat: 1,
    });
    // Half a block, because whatever stands on something settles a little by itself.
    const moved = (side: number) =>
      arena.pieces.filter(
        ({ block: { kind, side: own, at }, at: now }) =>
          kind !== 'adamant' && own === side && Math.hypot(now[0] - at[0], now[2] - at[2]) > 0.3,
      ).length;
    expect(moved(1)).toBeGreaterThan(0);
    expect(moved(0)).toBe(0);
  });

  it('strike through more than one block with lightning', () => {
    const pile = [2.4, 3.2, 4].map((y) => block('timber', [0, y, 0], [0.8, 0.8, 0.8]));
    const { types } = after([FLOOR, ...pile], {
      weapon: 'bolt',
      from: [0, 6, 12],
      to: [0, 4.4, 0],
      heat: 1,
    });
    expect(types.filter((type) => type === 'broke').length).toBeGreaterThan(1);
  });

  it('send three arrows and one moon', () => {
    const arena = new Arena([FLOOR, cube('iron')]);
    const shot = hammer([0, 2.6, 0], 1);
    arena.throw({ ...shot, weapon: 'arrows' });
    expect(arena.flying).toHaveLength(3);
    arena.throw({ ...shot, weapon: 'moon' });
    expect(arena.flying).toHaveLength(4);
  });
});

describe('tongs', () => {
  it('may only take what something rests on', () => {
    const arena = new Arena([FLOOR, cube('timber'), cube('timber', [0, 3.8, 0])]);
    expect(arena.isPullable(0)).toBe(false);
    expect(arena.isPullable(1)).toBe(true);
    expect(arena.isPullable(2)).toBe(false);
    expect(arena.isPullable(99)).toBe(false);
  });

  it('take one block out of the stack without the rest falling', () => {
    const arena = new Arena(stack());
    // A middle beam that lies along z, the way it is pulled.
    const beam = arena.pieces.find(
      ({ id, block: { at, size } }) =>
        arena.isPullable(id) && size[2] > size[0] && Math.abs(at[0]) < 0.1,
    );
    if (!beam) throw new Error('Nothing to pull');
    const all: Happening[] = [];
    for (let tick = 0; tick < 600 && beam.state === 'whole'; tick++) {
      arena.pull(beam.id, [0, 0, 1]);
      all.push(...arena.step());
    }
    arena.release();
    all.push(...settle(arena));
    expect(all.filter(({ type }) => type === 'taken')).toHaveLength(1);
    expect(all.filter(({ type }) => type === 'fell')).toHaveLength(0);
  });
});

it('sees the nearest block on a line and nothing beside it', () => {
  const arena = new Arena([FLOOR, cube('timber'), cube('marble', [0, 2.6, -3])]);
  expect(arena.look([0, 2.6, 10], [0, 0, -1])?.id).toBe(1);
  expect(arena.look([20, 2.6, 10], [0, 0, -1])).toBeNull();
});
