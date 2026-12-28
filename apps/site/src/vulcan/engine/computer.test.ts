// @vitest-environment node
import { beforeAll, expect, it } from 'vitest';
import { seeded } from '@colosseum/core/random';
import { Arena, loadPhysics } from '@/vulcan/engine/arena';
import type { Vec } from '@/vulcan/engine/blocks';
import {
  choosePull,
  consider,
  ERROR,
  shotOf,
  waver,
  worthOf,
  type Plan,
} from '@/vulcan/engine/computer';
import { duel } from '@/vulcan/engine/castles';
import { LEVELS, stack } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import { NOTHING } from '@/vulcan/engine/match';
import { facing, standAt } from '@/vulcan/engine/view';

const CENTER: Vec = [0, 0, 0];

function finish<T>(thought: Generator<undefined, T>): T {
  for (;;) {
    const next = thought.next();
    if (next.done) return next.value;
  }
}

beforeAll(loadPhysics);

it('strays by up to a tenth of the heat and three degrees, and hardly ever not at all', () => {
  const plan: Plan = {
    view: { yaw: 40, height: 6, ring: 17 },
    weapon: 'hammer',
    to: [1, 4, 0],
    heat: 0.8,
  };
  const from = standAt(CENTER, plan.view);
  const anglesTo = ([x, y, z]: Vec) => {
    const [dx, dy, dz] = [x - from[0], y - from[1], z - from[2]];
    return [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))].map((a) => (a * 180) / Math.PI);
  };
  const [yaw = 0, pitch = 0] = anglesTo(plan.to);
  const random = seeded(5);
  let widest = 0;
  let exact = 0;
  for (let i = 0; i < 500; i++) {
    const strayed = waver(plan, CENTER, random);
    const [strayedYaw = 0, strayedPitch = 0] = anglesTo(strayed.to);
    const turn = Math.abs(strayedYaw - yaw);
    const tilt = Math.abs(strayedPitch - pitch);
    const heat = Math.abs(strayed.heat / plan.heat - 1);
    expect(turn).toBeLessThanOrEqual(ERROR.degrees + 1e-6);
    expect(tilt).toBeLessThanOrEqual(ERROR.degrees + 1e-6);
    expect(heat).toBeLessThanOrEqual(ERROR.heat + 1e-6);
    widest = Math.max(widest, turn);
    if (turn < 0.2 && tilt < 0.2 && heat < 0.01) exact++;
  }
  expect(ERROR).toEqual({ heat: 0.1, degrees: 3 });
  expect(widest).toBeGreaterThan(2.5);
  expect(exact).toBeLessThan(10);
});

it('never throws hotter than white', () => {
  const plan: Plan = {
    view: { yaw: 0, height: 6, ring: 17 },
    weapon: 'hammer',
    to: [0, 4, 0],
    heat: 1,
  };
  const random = seeded(1);
  for (let i = 0; i < 50; i++) expect(waver(plan, CENTER, random).heat).toBeLessThanOrEqual(1);
});

it('finds a throw that brings down gold, without touching the arena', () => {
  const blocks = nth(LEVELS, 0).blocks();
  const arena = new Arena(blocks);
  const situation = { goal: 'gold', own: 0, center: CENTER, powers: [] } as const;
  const plan = finish(consider(arena, situation, seeded(1)));
  expect(arena.pieces.map(({ at }) => at)).toEqual(blocks.map(({ at }) => at));
  if (!plan) throw new Error('Found nothing to throw at');
  arena.throw(shotOf(plan, CENTER));
  let scored = 0;
  for (let tick = 0; tick < 1000 && !arena.settled; tick++) {
    scored += arena.step().filter(({ type }) => type === 'scored').length;
  }
  expect(scored).toBeGreaterThan(0);
});

it('finds nothing where nothing is wanted', () => {
  const arena = new Arena(stack());
  const situation = { goal: 'duel', own: 0, center: CENTER, powers: [] } as const;
  expect(finish(consider(arena, situation, seeded(1)))).toBeNull();
});

it('pulls only a block that may be pulled', () => {
  const arena = new Arena(stack());
  const pull = finish(choosePull(arena, seeded(3)));
  expect(pull && arena.isPullable(pull.id)).toBe(true);
});

it('would rather lose gold than the sacred fire, and spares its own eagles', () => {
  const gold = { ...NOTHING, gold: 5 };
  expect(worthOf({ ...gold, hearth: true }, 'vigil', 0)).toBeLessThan(0);
  expect(worthOf({ ...NOTHING, eagles: [0, 1] }, 'duel', 0)).toBeGreaterThan(0);
  expect(worthOf({ ...NOTHING, eagles: [0, 1] }, 'duel', 1)).toBeLessThan(0);
});

it('throws head-on in a duel, as a person has to', () => {
  const arena = new Arena(duel(0, 'timber'));
  const situation = { goal: 'duel', own: 0, center: [0, 0, 15], powers: [] } as const;
  const { ring, swing, yaw } = facing(0);
  for (const seed of [1, 2]) {
    const plan = finish(consider(arena, situation, seeded(seed)));
    expect(plan?.view.ring).toBe(ring);
    expect(Math.abs((plan?.view.yaw ?? 0) - yaw)).toBeLessThanOrEqual(swing);
  }
});
