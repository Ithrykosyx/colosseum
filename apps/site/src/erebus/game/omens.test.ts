import { Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { seeded } from '@colosseum/core/random';
import { Omens, OMENS } from '@/erebus/game/omens';
import type { Sound } from '@/erebus/game/sensing';

const STEP = 1 / 20;
const HERE = new Vector3(0, 0.95, 0);
const DOWN = new Vector3(20, -2, 0);
const UP = new Vector3(-20, 4, 0);
const HEADING = new Vector3(1, 0, 0);

function setUp() {
  const stir = vi.fn();
  const sounds: Sound[] = [];
  const world = {
    stir,
    wayToward: (_: Vector3, deeper: boolean) => [deeper ? DOWN : UP],
    routes: () => [[DOWN], [UP]],
  };
  const omens = new Omens(world, seeded(2), (sound) => sounds.push(sound));
  const seen: { omen: string; toward: Vector3 | null; sounds: Sound[]; called: boolean }[] = [];
  for (let t = 0; t < 1800; t += STEP) {
    const sign = omens.update(STEP, HERE, 0.5, HEADING);
    if (sign) {
      sounds.length = 0;
      seen.push({ ...sign, sounds: [], called: omens.lure !== null });
    }
    const last = seen.at(-1);
    if (last) last.sounds = [...sounds];
  }
  return { seen, stir, omens };
}

it('brings every omen in time, and never the same twice in a row', () => {
  const { seen } = setUp();
  expect(new Set(seen.map(({ omen }) => omen))).toEqual(new Set(OMENS));
  expect(seen.some(({ omen }, index) => omen === seen[index + 1]?.omen)).toBe(false);
  expect(seen.length).toBeGreaterThan(20);
  expect(seen.length).toBeLessThan(70);
});

it('sends water down and air from above, as sounds that no presence made', () => {
  const { seen } = setUp();
  for (const [name, end] of [
    ['water', DOWN],
    ['draft', UP],
  ] as const) {
    const sign = seen.find(({ omen }) => omen === name);
    expect(Math.sign(sign?.toward?.x ?? 0)).toBe(Math.sign(end.x));
    const heard = sign?.sounds ?? [];
    expect(heard.length).toBeGreaterThan(5);
    expect(heard.every(({ byPlayer }) => byPlayer)).toBe(true);
    expect(Math.abs(heard.at(-1)?.origin.x ?? 0)).toBeGreaterThan(10);
  }
});

it('sends a wail from the way ahead, over the player, to the way behind', () => {
  const heard = setUp().seen.find(({ omen }) => omen === 'wail')?.sounds ?? [];
  const along = heard.map(({ origin }) => origin.x);
  expect(along[0]).toBeGreaterThan(10);
  expect(along.at(-1)).toBeLessThan(-10);
  expect(along).toEqual([...along].sort((a, b) => b - a));
  // From above the way itself, wherever it leads, so that it reaches the walls and the ceiling.
  for (const { origin } of heard) {
    const end = origin.x > HERE.x ? DOWN : UP;
    const way = HERE.y + (end.y - HERE.y) * (origin.x / end.x);
    expect(origin.y - way).toBeGreaterThan(0.2);
  }
  expect(heard.every(({ byPlayer }) => byPlayer)).toBe(true);
});

it('stirs the caves only when the rock moves, and draws presences only when a name is called', () => {
  const { seen, stir, omens } = setUp();
  expect(stir).toHaveBeenCalledTimes(seen.filter(({ omen }) => omen === 'tremor').length);
  for (const { omen, called } of seen) expect(called).toBe(omen === 'called');
  for (let t = 0; t < 15; t += STEP) omens.update(STEP, HERE, 0.5, HEADING);
  expect(omens.lure).toBeNull();
});

it('brings an omen when it is summoned, and all of them faster at a higher rate', () => {
  const world = { stir: vi.fn(), wayToward: () => [DOWN], routes: () => [[DOWN], [UP]] };
  const omens = new Omens(world, seeded(4), vi.fn());
  const count = (seconds: number) => {
    const seen: string[] = [];
    for (let t = 0; t < seconds; t += STEP) {
      const sign = omens.update(STEP, HERE, 0.5, HEADING);
      if (sign) seen.push(sign.omen);
    }
    return seen;
  };
  omens.summon(3, 'wail');
  omens.summon(5, null);
  expect(count(2.5)).toEqual([]);
  expect(count(1)).toEqual(['wail']);
  expect(count(2)).toHaveLength(1);
  const usual = count(600).length;
  omens.rate = 4;
  expect(count(600).length).toBeGreaterThan(usual * 3);
});
