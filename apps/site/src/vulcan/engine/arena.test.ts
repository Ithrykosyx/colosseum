// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { Arena, loadPhysics, type Happening } from '@/vulcan/engine/arena';
import { block, type Block, type Kind, type Vec } from '@/vulcan/engine/blocks';
import { arch, crib, set } from '@/vulcan/engine/build';
import { duel } from '@/vulcan/engine/castles';
import { LEVEL_IDS, LEVELS, stack } from '@/vulcan/engine/levels';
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

it('comes to rest although what holds together still trembles in place', () => {
  const arena = new Arena(nth(LEVELS, LEVEL_IDS.indexOf('amphitheater')).blocks());
  arena.throw({ weapon: 'feathers', from: [0, 7, 18], to: [3, 6.9, 4.5], heat: 1 });
  let ticks = 0;
  while (!arena.settled && ticks < 1000) {
    arena.step();
    ticks++;
  }
  expect(ticks).toBeLessThan(300);
});

it.each(LEVELS)('leaves $id perfectly still until something is thrown', ({ blocks }) => {
  const arena = new Arena(blocks());
  const places = () => arena.pieces.map(({ at }) => at);
  const before = places();
  expect(arena.asleep).toBe(true);
  for (let tick = 0; tick < 60; tick++) arena.step();
  expect(places()).toEqual(before);
});

it('has everything resting on what is under it when a throw begins', () => {
  for (const { id, blocks } of LEVELS) {
    const arena = new Arena(blocks());
    arena.throw({ weapon: 'hammer', from: [60, 40, 60], to: [80, 60, 80], heat: 1 });
    for (let tick = 0; tick < 25; tick++) {
      arena.step();
      const sunk = arena.pieces.map(({ at, block: { at: before } }) => before[1] - at[1]);
      expect(Math.max(...sunk), id).toBeLessThan(0.05);
    }
    arena.dispose();
  }
});

it.each([0, 0.1, 0.2])('does not draw gold at %d back to what it rolls off', (x) => {
  const { arena } = after(
    [
      FLOOR,
      block('iron', [-0.6, 2.9, 0], [1.2, 1.8, 1.2]),
      block('timber', [1, 2.9, 0], [2, 1.8, 1.2]),
      block('gold', [x, 4.2, 0], [0.8, 0.8, 0.8]),
      // Raises the heart, below which neighbors cling the hardest.
      ...[2.8, 4.4, 6, 7.6].map((y) => block('iron', [-3, y, 0], [1.6, 1.6, 1.6])),
    ],
    hammer([1.4, 2.9, 0.6], 0.5),
  );
  expect(nth(arena.pieces, 2).state).toBe('gone');
  expect(nth(arena.pieces, 3).at[0]).toBeGreaterThan(x);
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

  it('only crack concrete at first, and then break it', () => {
    const arena = new Arena([FLOOR, block('concrete', [0, 3, 0], [2, 2, 2])]);
    const blow = () => {
      arena.throw(hammer([0, 2.6, 0], 1));
      return settle(arena).map(({ type }) => type);
    };
    const first = blow();
    expect(first).toContain('cracked');
    expect(first).not.toContain('broke');
    expect(blow()).toContain('broke');
  });

  // `to` is on the foot of a tower, and `off` is where it is thrown from, seen from there.
  it.each<[string, Vec, Vec, number]>([
    ['on its narrow side', [0.4, 2.8, 0], [13, 1, 0], 0.6],
    ['on its broad side', [0, 2.8, 1], [0, 1, 13], 0.6],
    ['at a slant', [0, 2.8, 1], [9, 1, 9], 0.6],
    ['almost along it', [0, 2.8, 1], [12, 1, 4.4], 0.6],
  ])('crack concrete at the foot of a tower %s', (_, to, off, heat) => {
    const foot = block('concrete', [0, 2.8, 0], [0.8, 1.6, 2]);
    const tower = [
      FLOOR,
      foot,
      ...[4.4, 6, 7.6].map((y) => block('marble', [0, y, 0], [0.8, 1.6, 2])),
    ];
    const from: Vec = [to[0] + off[0], to[1] + off[1], to[2] + off[2]];
    expect(after(tower, { weapon: 'hammer', from, to, heat }).types).toContain('cracked');
  });

  it('do not crack concrete by a feeble blow', () => {
    const { types } = after([FLOOR, block('concrete', [0, 3, 0], [2, 2, 2])], hammer([0, 3, 0], 0));
    expect(types).toContain('hit');
    expect(types).not.toContain('cracked');
  });

  it('are thrown back by bronze, as they are not by iron', () => {
    const back = (kind: Kind) => {
      const arena = new Arena([FLOOR, block(kind, [0, 3.5, 0], [3, 3, 1])]);
      arena.throw(hammer([0, 3.5, 0], 1));
      for (let tick = 0; tick < 90; tick++) arena.step();
      return arena.flying[0]?.at[2] ?? 0;
    };
    expect(back('bronze')).toBeGreaterThan(back('iron') + 5);
  });

  it('bring down an arch by its keystone', () => {
    const blocks = [FLOOR, ...arch([0, 2, 0], 3, 2, 1.2, 'marble')];
    const keystone = blocks.find(({ kind }) => kind === 'keystone');
    if (!keystone) throw new Error('No keystone');
    const { arena, types } = after(blocks, hammer(keystone.at, 1));
    expect(types).toContain('loosened');
    expect(toppled(arena)).toBe(blocks.length - 2);
  });

  it('win a laurel once, whether it is struck or falls', () => {
    const { types } = after([FLOOR, cube('laurel')], hammer([0, 2.6, 0], 1));
    expect(types.filter((type) => type === 'laurel')).toHaveLength(1);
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
    expect(drop('eagle').filter((type) => type === 'fell')).toHaveLength(1);
    expect(drop('gorgon')).toEqual(['fell']);
  });

  it('is over for a drum that goes on rolling on its side', () => {
    const drum = block('marble', [0, 2.6, 0], [1.7, 1.2, 1.7], { shape: 'drum' });
    const arena = new Arena([block('adamant', [20, 0.5, 0], [1, 1, 1]), drum], true);
    const rolling = nth(arena.pieces, 1);
    rolling.turn = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    const trial = arena.fork([0, 0, 0]);
    trial.pull(1, [0, 0, 1]);
    const types = new Set<string>();
    for (let tick = 0; tick < 120; tick++) for (const { type } of trial.step()) types.add(type);
    expect([...types]).toEqual(['fell', 'crumbled']);
  });

  it('keeps nobody waiting for a hammer that only rolls about on the ground', () => {
    const arena = new Arena([FLOOR, cube('iron')]);
    arena.throw({ weapon: 'hammer', from: [12, 3, 13], to: [12, 0, 0], heat: 1 });
    let ticks = 0;
    while (!arena.calm && ticks < 1000) {
      arena.step();
      ticks++;
    }
    expect(arena.flying).toHaveLength(1);
    expect(ticks).toBeLessThan(90);
  });

  it('keeps nobody waiting for a hammer that bounces away behind everything', () => {
    const arena = new Arena([FLOOR, cube('iron')]);
    arena.throw({ weapon: 'hammer', from: [0, 7, -10], to: [0, 7, 0], heat: 0.3 });
    while (!arena.calm) arena.step();
    const calm: boolean[] = [];
    for (let tick = 0; tick < 100; tick++) {
      arena.step();
      calm.push(arena.calm);
    }
    expect(arena.flying).toHaveLength(1);
    expect(calm).not.toContain(false);
  });

  it('comes to rest for a drum that rolls on a level floor', () => {
    const drum = block('timber', [0, 2.85, 0], [1.7, 1.2, 1.7], { shape: 'drum' });
    const arena = new Arena([FLOOR, drum], true);
    nth(arena.pieces, 1).turn = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    const trial = arena.fork([0, 0, 0]);
    trial.pull(1, [0.3, 0, 0]);
    for (let tick = 0; tick < 20; tick++) trial.step();
    trial.release();
    for (let tick = 0; tick < 400; tick++) trial.step();
    const { at } = nth(trial.pieces, 1);
    for (let tick = 0; tick < 120; tick++) trial.step();
    expect(nth(trial.pieces, 1).fallen).toBe(false);
    expect(Math.abs(nth(trial.pieces, 1).at[0] - at[0])).toBeLessThan(0.05);
  });

  it('ends in dust soon after, so that nothing is left lying around', () => {
    const arena = new Arena([block('adamant', [20, 0.5, 0], [1, 1, 1]), cube('marble')], true);
    const ticks = { fell: 0, crumbled: 0 };
    for (let tick = 1; tick < 1000 && !arena.settled; tick++) {
      for (const { type } of arena.step())
        if (type === 'fell' || type === 'crumbled') ticks[type] = tick;
    }
    expect(nth(arena.pieces, 1).state).toBe('gone');
    expect(ticks.crumbled - ticks.fell).toBeGreaterThan(10);
    expect(ticks.crumbled - ticks.fell).toBeLessThan(90);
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

  it('bore down to the foot of a tower, and then burst there', () => {
    const tower = [FLOOR, ...crib([0, 2, 0], 10, 'marble')];
    const arena = new Arena(tower);
    arena.throw({ weapon: 'bolt', from: [0, 8, 17], to: [0, 7.5, 0.9], heat: 1 });
    const [first] = arena.step().filter(({ type }) => type === 'bolt');
    if (first?.type !== 'bolt') throw new Error('No lightning');
    expect(first.foot[1]).toBeLessThan(3);
    expect(arena.settled).toBe(false);
    const all = settle(arena);
    expect(all.filter(({ type }) => type === 'thunder')).toHaveLength(1);
    const standing = arena.pieces.filter(({ state }) => state === 'whole');
    expect(standing.length).toBeLessThan((tower.length * 2) / 3);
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

describe('what the gods lend', () => {
  const count = (types: readonly string[], wanted: string) =>
    types.filter((type) => type === wanted).length;
  const lent = (weapon: Shot['weapon'], at: Vec, heat = 1) => ({ ...hammer(at, heat), weapon });

  it('is a spear that goes through more than a hammer does', () => {
    const row = [2, 0, -2].map((z) => block('timber', [0, 2.6, z], [1.2, 1.2, 0.5]));
    expect(count(after([FLOOR, ...row], lent('spear', [0, 2.6, 2])).types, 'broke')).toBe(3);
    expect(count(after([FLOOR, ...row], hammer([0, 2.6, 2], 1)).types, 'broke')).toBeLessThan(3);
  });

  it('is a feather that finds gold behind a wall nothing can break', () => {
    const wall = block('bronze', [0, 3.2, 1.5], [6, 2.4, 0.5]);
    const gold = [-2, 0, 2].map((x) => cube('gold', [x, 2.6, -1]));
    const { arena, types } = after([FLOOR, wall, ...gold], lent('feathers', [0, 3, 1.5]));
    expect(count(types, 'scored')).toBeGreaterThan(1);
    expect(nth(arena.pieces, 1).state).toBe('whole');
    // Won where it stood, not pushed off the edge.
    expect(nth(arena.pieces, 2).at[1]).toBeCloseTo(2.6, 1);
  });

  it('is an ember that burns timber and what timber it touches, and nothing else', () => {
    const beams = [-1.3, 0, 1.3].map((x) => cube('timber', [x, 2.6, 0]));
    const blocks = [FLOOR, ...beams, cube('marble', [3, 2.6, 0])];
    const { arena, types } = after(blocks, lent('ember', [0, 2.6, 0.6]));
    expect(count(types, 'burnt')).toBe(3);
    expect(nth(arena.pieces, 4).state).toBe('whole');
  });

  it('is an ember whose fire spreads only once, however far the timber goes on', () => {
    const beams = [-2.6, -1.3, 0, 1.3, 2.6].map((x) => cube('timber', [x, 2.6, 0]));
    const { arena, types } = after([FLOOR, ...beams], lent('ember', [0, 2.6, 0.6]));
    expect(count(types, 'burnt')).toBe(3);
    for (const id of [1, 5]) expect(nth(arena.pieces, id).state).toBe('whole');
  });

  it('is an ember that lets fall what stood on the last thing to burn', () => {
    const post = block('timber', [0, 3, 0], [1.2, 2, 1.2]);
    const plank = block('timber', [0, 4.3, 0], [3, 0.6, 3]);
    const load = cube('marble', [0, 5.2, 0]);
    const { arena, types } = after([FLOOR, post, plank, load], lent('ember', [0, 3, 0.6]));
    expect(count(types, 'burnt')).toBe(2);
    expect(nth(arena.pieces, 3).at[1]).toBeLessThan(2.8);
  });

  it('is an ember that picks what it strikes, or else the timber next to that', () => {
    const [timber, marble] = [cube('timber', [1.3, 2.6, 0]), cube('marble', [0, 2.6, 0])];
    const arena = new Arena([FLOOR, marble, timber, cube('marble', [-3, 2.6, 0])]);
    const pick = (x: number) => arena.tinder([x, 3.6, 13], [x, 2.6, 0.6])?.id;
    expect([pick(1.3), pick(0.2), pick(-3)]).toEqual([2, 2, undefined]);
  });

  it('is an ember that lights what it picked and not what it passes close by', () => {
    const posts = [-2, 2].map((x) => block('marble', [x, 2.9, 3], [1, 1.8, 1]));
    const lintel = block('timber', [0, 4.1, 3], [5, 0.6, 1]);
    const shot = { from: [0, 5.2, 13], to: [0, 2.6, -2.4] } as const;
    const arena = new Arena([FLOOR, cube('timber', [0, 2.6, -3]), ...posts, lintel]);
    expect(arena.tinder(shot.from, shot.to)?.id).toBe(1);
    arena.throw({ weapon: 'ember', heat: 1, ...shot });
    const lit: Happening[] = [];
    for (let tick = 0; tick < 60; tick++) lit.push(...arena.step());
    expect(lit.filter(({ type }) => type === 'lit')).toMatchObject([{ id: 1 }]);
  });

  it('is an ember that lights what it picked even when it is thrown past it', () => {
    const [from, to] = [
      [0, 3.5, 13],
      [0, 3.5, 0],
    ] as const;
    const { types } = after([FLOOR, cube('timber')], { weapon: 'ember', heat: 1, from, to });
    expect(count(types, 'burnt')).toBe(1);
  });

  it('is a winter after which even iron shatters', () => {
    const iron = [0, 2.4].map((x) => cube('iron', [x, 2.6, 0]));
    const arena = new Arena([FLOOR, ...iron]);
    arena.throw(lent('winter', [0, 2.6, 0.6]));
    settle(arena);
    expect(nth(arena.pieces, 2).frozen).toBe(true);
    arena.throw(hammer([2.4, 2.6, 0.6], 0.6));
    expect(settle(arena).map(({ type }) => type)).toContain('broke');
  });

  it('is an underworld that swallows more the longer it is summoned', () => {
    const pile = [FLOOR, ...crib([0, 2, 0], 6, 'timber')];
    const swallowed = (heat: number) =>
      count(after(pile, lent('abyss', [0, 3.5, 0], heat)).types, 'swallowed');
    expect(swallowed(0)).toBeGreaterThan(0);
    expect(swallowed(1)).toBeGreaterThan(swallowed(0));
  });

  it('is a moon that no tower of marble throws back', () => {
    const tower = [FLOOR, ...crib([0, 2, 0], 10, 'marble')];
    const from: Vec = [0, 18, 17];
    const { arena } = after(tower, { weapon: 'moon', from, to: [0, 6, 0], heat: 1 });
    expect(toppled(arena)).toBeGreaterThan(tower.length / 2);
  });
});

it('foresees where each of three arrows lands', () => {
  const arena = new Arena([FLOOR, block('iron', [0, 4, 0], [7, 4, 1])]);
  const shot: Shot = { ...hammer([0, 4, 0.5], 1), weapon: 'arrows' };
  const [left, middle, right] = arena.foresee(shot);
  if (!left || !middle || !right) throw new Error('Not three');
  expect(middle[0]).toBeCloseTo(0);
  expect(left[0]).toBeCloseTo(-right[0]);
  expect(Math.abs(left[0])).toBeGreaterThan(0.5);
  for (const [, , z] of [left, middle, right]) expect(z).toBeCloseTo(0.5, 1);
  expect(arena.flying).toHaveLength(0);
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

describe('a vase', () => {
  const vase = set('fire', [0, 2, 0], 1.2);

  it('lets gold slide off its shoulder, as nothing holds it up beside the mouth', () => {
    const arena = new Arena([FLOOR, vase, block('gold', [0.5, 3.6, 0], [0.8, 0.8, 0.8])], true);
    settle(arena);
    expect(nth(arena.pieces, 2).at[1]).toBeLessThan(3);
  });

  it('is only in the way where it is seen', () => {
    const arena = new Arena([FLOOR, vase, cube('iron', [0, 2.6, -2])]);
    const seen = (x: number, y: number) => arena.look([x, y, 9], [0, 0, -1])?.id;
    expect(seen(0.45, 2.7)).toBe(1);
    expect(seen(0.45, 3.1)).toBe(2);
    expect(seen(0.45, 2.1)).toBe(2);
  });

  describe('goes off', () => {
    const bursts = (blocks: Block[]) =>
      settle(new Arena(blocks, true)).some(({ type }) => type === 'burst');

    it('when a block crashes down on it, but not when one is set down on it', () => {
      const above = (gap: number) => block('timber', [0, 3.5 + gap, 0], [1.2, 0.6, 1.2]);
      expect(bursts([FLOOR, vase, above(2)])).toBe(true);
      expect(bursts([FLOOR, vase, above(0.02)])).toBe(false);
    });

    it('when it crashes down itself', () => {
      const dropped = (gap: number) => set('fire', [0, 2 + gap, 0], 1.2);
      expect(bursts([FLOOR, dropped(2)])).toBe(true);
      expect(bursts([FLOOR, dropped(0.02)])).toBe(false);
    });
  });
});
