// @vitest-environment node
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Bout, LONGEST } from '@/vulcan/bout';
import { setUp, type Challenge } from '@/vulcan/challenge';
import { Arena, loadPhysics } from '@/vulcan/engine/arena';
import { block } from '@/vulcan/engine/blocks';
import { LEVEL_IDS } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import { HIGHEST, MOON_HEIGHTS } from '@/vulcan/engine/view';

const FRAME = 1 / 60;
const levelOf = (id: (typeof LEVEL_IDS)[number]) => LEVEL_IDS.indexOf(id);

function until(bout: Bout, isThere: () => boolean, seconds = 60) {
  for (let i = 0; i < seconds * 60 && !isThere(); i++) bout.advance(FRAME);
  expect(isThere(), `stuck while ${bout.snapshot().phase}`).toBe(true);
}
const phaseOf = (bout: Bout) => bout.snapshot().phase;

function start(challenge: Challenge, phase = 'aiming') {
  const bout = new Bout(setUp(challenge, 4));
  until(bout, () => phaseOf(bout) === phase);
  return bout;
}

beforeAll(loadPhysics);
afterEach(() => vi.restoreAllMocks());

describe('a throw', () => {
  it('heats up, cools down again and leaves with the heat it has', () => {
    const bout = start({ mode: 'campaign', level: 0 });
    bout.begin();
    until(bout, () => bout.heat > 0.95);
    until(bout, () => bout.heat < 0.5);
    const { heat } = bout;
    bout.release();
    expect(phaseOf(bout)).toBe('flying');
    expect(bout.lastHeat[0]).toBe(heat);
  });

  it('is counted once everything lies still, and then it is time to aim again', () => {
    const bout = start({ mode: 'campaign', level: 0 });
    bout.begin();
    until(bout, () => bout.heat > 0.1);
    bout.release();
    expect(bout.snapshot().match.taken).toEqual([0]);
    until(bout, () => phaseOf(bout) === 'aiming');
    expect(bout.snapshot().match.taken).toEqual([1]);
  });

  it('cannot be aimed or changed while it is in the air', () => {
    const bout = start({ mode: 'campaign', level: levelOf('aqueduct') });
    bout.begin();
    bout.release();
    const { aim } = bout;
    bout.aimAt([0, 3, 0]);
    bout.choose('hammer');
    bout.begin();
    expect(bout.aim).toBe(aim);
    expect(bout.snapshot()).toMatchObject({ phase: 'flying', weapon: 'quake' });
  });

  it('uses a power up', () => {
    const bout = start({ mode: 'campaign', level: levelOf('aqueduct') });
    bout.begin();
    until(bout, () => bout.heat > 0.2);
    bout.release();
    until(bout, () => ['aiming', 'over'].includes(phaseOf(bout)));
    expect(bout.snapshot().match.left).toEqual([[]]);
  });
});

describe('what a god lends', () => {
  it('is in hand for the first throw, and after that the hammer is', () => {
    const bout = start({ mode: 'campaign', level: levelOf('vault') });
    expect(bout.snapshot().weapon).toBe('bolt');
    bout.choose('hammer');
    bout.begin();
    bout.release();
    until(bout, () => phaseOf(bout) === 'aiming');
    expect(bout.snapshot()).toMatchObject({ weapon: 'hammer', match: { left: [['bolt']] } });
  });

  it('waits to be chosen in a duel', () => {
    const player = { bot: false, powers: ['bolt'] } as const;
    const bout = start({ mode: 'duel', plan: 0, stuff: 'timber', players: [player, player] });
    expect(bout.snapshot().weapon).toBe('hammer');
  });

  it('is thrown from the sky if it is the moon, and from where one stood if it is not', () => {
    const bout = start({ mode: 'campaign', level: levelOf('moonrise') });
    expect(bout.view.height).toBeGreaterThanOrEqual(MOON_HEIGHTS.min);
    bout.turnView(0, -100);
    expect(bout.view.height).toBe(MOON_HEIGHTS.min);
    bout.choose('hammer');
    bout.turnView(0, -5);
    const { height } = bout.view;
    expect(height).toBeLessThan(MOON_HEIGHTS.min);
    bout.choose('moon');
    bout.choose('hammer');
    expect(bout.view.height).toBe(height);
  });

  it('has a mark for each arrow, the one that is steered first', () => {
    const bout = start({ mode: 'campaign', level: levelOf('vesta') });
    expect(bout.marks()).toHaveLength(3);
    expect(bout.marks()[0]).toBe(bout.aim);
    bout.choose('hammer');
    expect(bout.marks()).toEqual([bout.aim]);
  });
});

describe('the bow', () => {
  const loose = (bout: Bout) => {
    bout.begin();
    bout.release();
    until(bout, () => phaseOf(bout) !== 'flying');
  };

  /** One piece of gold on a table, with or without a wall before it that nothing brings down. */
  const range = (isWalled: boolean) => {
    const bout = new Bout({
      blocks: [
        block('adamant', [0, 1, 0], [8, 2, 8]),
        block('gold', [0, 2.6, 0], [1.2, 1.2, 1.2]),
        ...(isWalled ? [block('adamant', [0, 4, 2.5], [8, 4, 1])] : []),
      ],
      rules: { goal: 'gold', rounds: 5 },
      players: [{ bot: false, powers: ['arrows'] }],
      centers: [[0, 0, 0]],
      seed: 1,
    });
    until(bout, () => phaseOf(bout) === 'aiming');
    return bout;
  };

  it('is drawn twice for one throw, and cannot be put down in between', () => {
    const bout = range(true);
    loose(bout);
    expect(bout.snapshot()).toMatchObject({ phase: 'aiming', weapon: 'arrows', volley: 1 });
    expect(bout.snapshot().match).toMatchObject({ taken: [0], left: [['arrows']] });
    bout.choose('hammer');
    expect(bout.snapshot().weapon).toBe('arrows');
    loose(bout);
    expect(bout.snapshot()).toMatchObject({ weapon: 'hammer', volley: 0 });
    expect(bout.snapshot().match).toMatchObject({ taken: [1], left: [[]] });
  });

  it('is put down early once there is nothing left to hit', () => {
    const bout = range(false);
    bout.begin();
    until(bout, () => bout.heat > 0.95);
    bout.release();
    until(bout, () => phaseOf(bout) === 'over');
    expect(bout.snapshot().match.taken).toEqual([1]);
  });

  // Computers try dozens of throws out here, which takes seconds beside other tests.
  it('is drawn twice by a computer too', { timeout: 20_000 }, () => {
    const bot = { bot: true, powers: ['arrows'] } as const;
    const bout = start({ mode: 'duel', plan: 0, stuff: 'timber', players: [bot, bot] }, 'thinking');
    const volleys = new Set<number>();
    bout.subscribe(() => {
      const { weapon, volley, phase } = bout.snapshot();
      if (weapon === 'arrows' && phase === 'flying') volleys.add(volley);
      else if (volley) expect(weapon).toBe('arrows');
    });
    until(bout, () => bout.snapshot().match.left.some((left) => !left.length), 900);
    expect([...volleys]).toEqual([0, 1]);
  });
});

describe('when things go on falling', () => {
  const person = { bot: false, powers: [] };
  const restless = (rounds: number, count = 1) => {
    const bout = new Bout({
      blocks: [
        block('adamant', [0, 1, 0], [8, 2, 8]),
        block('gold', [-2, 2.6, 0], [1.2, 1.2, 1.2]),
        block('gorgon', [2, 2.6, 0], [1.2, 1.2, 1.2]),
      ],
      rules: { goal: count > 1 ? 'spoils' : 'gold', rounds },
      players: Array.from({ length: count }, () => person),
      centers: Array.from({ length: count }, () => [0, 0, 0] as const),
      seed: 1,
    });
    until(bout, () => phaseOf(bout) === 'aiming');
    vi.spyOn(Arena.prototype, 'calm', 'get').mockReturnValue(false);
    vi.spyOn(bout.arena, 'step').mockReturnValue([]);
    bout.begin();
    bout.release();
    return bout;
  };
  const pass = (bout: Bout, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) bout.advance(FRAME);
  };

  it('gives whoever plays alone the next throw after five seconds', () => {
    const bout = restless(5);
    expect(LONGEST.alone).toBe(5);
    pass(bout, 4.9);
    expect(phaseOf(bout)).toBe('flying');
    pass(bout, 0.2);
    expect(bout.snapshot()).toMatchObject({ phase: 'aiming', match: { taken: [1] } });
  });

  it('passes the turn on after ten seconds when there are more', () => {
    const bout = restless(5, 2);
    expect(LONGEST.together).toBe(10);
    pass(bout, 9.9);
    expect(phaseOf(bout)).toBe('flying');
    pass(bout, 0.2);
    expect(bout.snapshot()).toMatchObject({ phase: 'passing', match: { turn: 1 } });
  });

  it('counts what falls while the next throw is being aimed', () => {
    const bout = restless(5);
    pass(bout, 5.1);
    vi.spyOn(bout.arena, 'step').mockReturnValueOnce([{ type: 'fell', id: 2, at: [2, 0, 0] }]);
    pass(bout, 0.1);
    expect(bout.snapshot()).toMatchObject({ phase: 'aiming', match: { taken: [2] } });
  });

  it('lets things fall for as long as anyone cares to wait', () => {
    const bout = restless(5);
    pass(bout, 5.1);
    vi.spyOn(Arena.prototype, 'calm', 'get').mockReturnValue(true);
    vi.spyOn(Arena.prototype, 'asleep', 'get').mockReturnValue(false);
    pass(bout, 60);
    expect(phaseOf(bout)).toBe('aiming');
    const { id } = nth(bout.arena.pieces, 2);
    vi.spyOn(bout.arena, 'step').mockReturnValueOnce([{ type: 'fell', id, at: [2, 0, 0] }]);
    pass(bout, 0.1);
    expect(bout.snapshot().match.taken).toEqual([2]);
  });

  it('does not call the last throw lost before everything lies still', () => {
    const bout = restless(1);
    pass(bout, 8);
    expect(phaseOf(bout)).toBe('flying');
    vi.spyOn(Arena.prototype, 'calm', 'get').mockReturnValue(true);
    pass(bout, 1);
    expect(phaseOf(bout)).toBe('over');
  });
});

describe('the ember', () => {
  /** Gold out of reach of any fire, and some timber beside it. */
  const range = (beams: number) => {
    const bout = new Bout({
      blocks: [
        block('adamant', [0, 1, 0], [8, 2, 8]),
        block('gold', [-3, 2.6, 0], [1.2, 1.2, 1.2]),
        ...[0, 3].slice(0, beams).map((x) => block('timber', [x, 2.6, 0], [1.2, 1.2, 1.2])),
      ],
      rules: { goal: 'gold', rounds: 5 },
      players: [{ bot: false, powers: ['ember'] }],
      centers: [[0, 0, 0]],
      seed: 1,
    });
    until(bout, () => phaseOf(bout) === 'aiming');
    return bout;
  };
  const toss = (bout: Bout, x: number) => {
    bout.aimAt([x, 2.6, 0]);
    bout.begin();
    expect(phaseOf(bout)).toBe('flying');
    until(bout, () => phaseOf(bout) !== 'flying');
  };

  it('is tossed at once, twice for one throw, at the timber it has picked', () => {
    const bout = range(2);
    bout.aimAt([0, 2.6, 0]);
    expect(bout.snapshot().held).toBe(2);
    toss(bout, 0);
    expect(bout.snapshot()).toMatchObject({ phase: 'aiming', weapon: 'ember', volley: 1 });
    expect(bout.snapshot().match.taken).toEqual([0]);
    toss(bout, 3);
    expect(bout.snapshot().match).toMatchObject({ taken: [1], left: [[]] });
    expect(bout.arena.pieces.filter(({ state }) => state === 'gone')).toHaveLength(2);
  });

  it('is not tossed again once there is nothing left to burn', () => {
    const bout = range(1);
    toss(bout, 0);
    expect(bout.snapshot()).toMatchObject({ weapon: 'hammer', volley: 0 });
    expect(bout.snapshot().match.taken).toEqual([1]);
  });

  it('shows what it would burn only while it is in hand', () => {
    const bout = range(2);
    bout.aimAt([0, 2.6, 0]);
    bout.choose('hammer');
    expect(bout.snapshot().held).toBeNull();
  });
});

it('keeps the view and the mark within the arena', () => {
  const bout = start({ mode: 'campaign', level: 0 });
  bout.turnView(400, 100);
  expect(bout.view.height).toBe(HIGHEST);
  bout.aimAt([500, 500, 0]);
  expect(Math.hypot(bout.aim[0], bout.aim[2])).toBeLessThanOrEqual(9.001);
  expect(bout.aim[1]).toBeLessThan(30);
});

it('looks at the other castle from either side of a duel', () => {
  const person = { bot: false, powers: [] };
  const bout = start({ mode: 'duel', plan: 0, stuff: 'timber', players: [person, person] });
  expect(bout.center[2]).toBeGreaterThan(0);
  bout.begin();
  bout.release();
  until(bout, () => phaseOf(bout) === 'aiming');
  expect(bout.snapshot().match.turn).toBe(1);
  expect(bout.center[2]).toBeLessThan(0);
});

it('has a computer think while the turn is passed on to it', () => {
  const players = [
    { bot: false, powers: [] },
    { bot: true, powers: [] },
  ] as const;
  const bout = start({ mode: 'duel', plan: 0, stuff: 'timber', players });
  const fork = vi.spyOn(Arena.prototype, 'fork');
  bout.begin();
  bout.release();
  until(bout, () => phaseOf(bout) === 'passing');
  expect(fork).not.toHaveBeenCalled();
  until(bout, () => phaseOf(bout) === 'thinking');
  expect(fork).toHaveBeenCalled();
});

it('has whoever plays a duel throw head-on', () => {
  const person = { bot: false, powers: [] };
  const bout = start({ mode: 'duel', plan: 0, stuff: 'timber', players: [person, person] });
  bout.turnView(300, 0);
  expect(bout.view.yaw).toBe(202.5);
  bout.turnView(-300, 0);
  expect(bout.view.yaw).toBe(157.5);
});

it('lets a computer think and throw by itself, and nobody throw for it', () => {
  const bot = { bot: true, powers: [] };
  const bout = start({ mode: 'duel', plan: 0, stuff: 'timber', players: [bot, bot] }, 'thinking');
  const { aim } = bout;
  bout.aimAt([0, 0, 0]);
  expect(bout.aim).toBe(aim);
  until(bout, () => phaseOf(bout) === 'heating', 600);
  bout.release();
  expect(phaseOf(bout)).toBe('heating');
  until(bout, () => phaseOf(bout) === 'flying');
  until(bout, () => bout.snapshot().match.taken[0] === 1);
});

it('gives the turn back when the tongs are opened too soon', () => {
  const bout = start({ mode: 'games', contest: 'tongs', seats: [{ cyclops: 0, bot: false }] });
  const block = bout.arena.pieces.find(
    ({ id, block: { at, size } }) =>
      bout.arena.isPullable(id) && size[2] > size[0] && Math.abs(at[0]) < 0.1,
  );
  if (!block) throw new Error('Nothing to pull');
  bout.turnView(-bout.view.yaw, block.at[1] - bout.view.height);
  bout.aimAt(block.at);
  expect(bout.snapshot().held).toBe(block.id);
  bout.begin();
  expect(phaseOf(bout)).toBe('pulling');
  bout.release();
  until(bout, () => phaseOf(bout) === 'aiming');
  expect(bout.snapshot().match.taken).toEqual([0]);
});
