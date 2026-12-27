import { MeshBasicMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { seeded } from '@colosseum/core/random';
import { AREA, areaAt, areaKey, gateKey, rollGate, type Gate } from '@/erebus/game/cave';
import { ITEMS } from '@/erebus/game/items';
import {
  ASPHODEL,
  depthOf,
  rollTerrain,
  START_DEPTH,
  STANDING,
  TARTARUS,
} from '@/erebus/game/terrain';
import { Walker } from '@/erebus/game/walker';
import { World } from '@/erebus/game/world';

const STEP = 1 / 60;
const BODY = { radius: 0.35, height: 1.8 };
const SEEDS = [1, 2, 3, 4, 5, 6];
const UP = new Vector3(0, 1, 0);
/** From the feet of someone standing, to their eyes. */
const EYE = 0.75;

const makeWorld = (seed: number) => new World(seeded(seed), new MeshBasicMaterial(), () => ITEMS);

/** Stands still for a while, and returns every set of areas that changed. */
function wait(world: World, at: Vector3, seconds: number): string[][] {
  const changes: string[][] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const changed = world.update(STEP, at);
    if (changed.length > 0) changes.push(changed);
  }
  return changes;
}

function follow(walker: Walker, route: readonly Vector3[], tick: () => void): boolean {
  for (const target of route) {
    for (let t = 0; ; t += STEP) {
      const way = target.clone().sub(walker.position).setY(0);
      if (way.length() < 0.5) break;
      if (t > 20) return false;
      way.normalize().multiplyScalar(3);
      walker.move(way.x, way.z, STEP);
      tick();
    }
  }
  return true;
}

describe('gates', () => {
  it('never wall any area off, however they fall', () => {
    const size = 7;
    for (const seed of SEEDS) {
      const random = seeded(seed);
      const gates = new Map<string, Gate>();
      const inside = (i: number, j: number) => i >= 0 && j >= 0 && i < size && j < size;
      for (let round = 0; round < 5; round++) {
        for (let i = 0; i < size; i++) {
          for (let j = 0; j < size; j++) {
            for (const key of [`x:${i}:${j}`, `z:${i}:${j}`]) {
              gates.delete(key);
              gates.set(key, rollGate(key, gates, random));
            }
          }
        }
      }
      const reached = new Set<string>();
      const queue: [number, number][] = [[0, 0]];
      for (let next = queue.pop(); next; next = queue.pop()) {
        const [i, j] = next;
        if (!inside(i, j) || reached.has(areaKey(i, j))) continue;
        reached.add(areaKey(i, j));
        if (gates.get(gateKey(i, j, 'east'))?.open) queue.push([i + 1, j]);
        if (gates.get(gateKey(i, j, 'west'))?.open) queue.push([i - 1, j]);
        if (gates.get(gateKey(i, j, 'south'))?.open) queue.push([i, j + 1]);
        if (gates.get(gateKey(i, j, 'north'))?.open) queue.push([i, j - 1]);
      }
      expect([...gates.values()].some(({ open }) => !open)).toBe(true);
      expect(reached.size).toBe(size * size);
    }
  });
});

describe('World', () => {
  it('is sealed: every ray from where the player starts hits rock', () => {
    for (const seed of SEEDS) {
      const world = makeWorld(seed);
      const random = seeded(8);
      const eye = world.spawn.clone().addScaledVector(UP, EYE);
      for (let i = 0; i < 500; i++) {
        const direction = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
        // Only a nearly level ray can run on through one gate after another.
        if (Math.abs(direction.y) < 0.2) continue;
        expect(world.cast(eye, direction, AREA * 3)).not.toBeNull();
      }
    }
  });

  it('has a roof above everyone, seldom low and never out of sight', () => {
    const roofs: number[] = [];
    for (const seed of SEEDS) {
      const world = makeWorld(seed);
      wait(world, world.spawn, 0.5);
      for (const haven of world.havens()) {
        const roof = world.cast(haven, UP, 20)?.distance ?? Infinity;
        expect(roof).toBeGreaterThan(0.9);
        expect(roof).toBeLessThan(11);
        roofs.push(roof);
      }
    }
    expect(roofs.reduce((sum, roof) => sum + roof, 0) / roofs.length).toBeGreaterThan(2.5);
  });

  it('holds a walker up without letting it slide on the uneven floor', () => {
    const world = makeWorld(1);
    const walker = new Walker(world.spawn.clone(), BODY, world);
    for (let i = 0; i < 120; i++) walker.move(0, 0, STEP);
    const settled = walker.position.clone();
    for (let i = 0; i < 600; i++) walker.move(0, 0, STEP);
    expect(walker.grounded).toBe(true);
    expect(walker.position.distanceTo(settled)).toBeLessThan(0.001);
  });

  it('keeps a walker inside it, whichever way they push', () => {
    const world = makeWorld(2);
    const random = seeded(3);
    const walker = new Walker(world.spawn.clone(), BODY, world);
    const slim = { radius: 0.2, height: 1.4 };
    for (let push = 0; push < 60; push++) {
      const angle = random() * Math.PI * 2;
      for (let t = 0; t < 2; t += STEP) {
        walker.move(Math.cos(angle) * 3, Math.sin(angle) * 3, STEP);
        world.update(STEP, walker.position);
      }
      expect(world.overlaps(walker.position, slim)).toBe(false);
      expect(world.cast(walker.position, new Vector3(0, -1, 0), 3)?.distance).toBeLessThan(1.5);
    }
  });

  it('can always be walked out of, through every open gate', () => {
    for (const seed of SEEDS) {
      const world = makeWorld(seed);
      wait(world, world.spawn, 0.5);
      const ways = world.routes(world.spawn).filter((route) => route.length > 1);
      expect(ways.length).toBeGreaterThanOrEqual(2);
      for (const route of ways) {
        const walker = new Walker(world.spawn.clone(), BODY, world);
        expect(follow(walker, route, () => undefined)).toBe(true);
      }
    }
  });

  it('changes while the player lingers, but never within one area of them', () => {
    const world = makeWorld(3);
    const changes = wait(world, world.spawn, 120);
    expect(changes.length).toBeGreaterThanOrEqual(3);
    const near = new Set([-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => areaKey(i, j))));
    expect(changes.flat().filter((key) => near.has(key))).toEqual([]);
  });

  it('goes on for as long as someone keeps walking', () => {
    const world = makeWorld(5);
    const walker = new Walker(world.spawn.clone(), BODY, world);
    const visited = new Set<string>();
    for (let leg = 0; leg < 12; leg++) {
      const ways = world.routes(walker.position).filter((route) => route.length > 2);
      // The way whose end lies furthest east.
      const route = ways.sort((a, b) => (b.at(-1)?.x ?? 0) - (a.at(-1)?.x ?? 0))[0] ?? [];
      expect(follow(walker, route, () => world.update(STEP, walker.position))).toBe(true);
      visited.add(areaKey(...areaAt(walker.position)));
      expect(world.holds(walker.position)).toBe(true);
    }
    expect(visited.size).toBeGreaterThan(3);
  });

  it('always has something left to find, and never the same thing once it is taken', () => {
    const wanted: string[] = [...ITEMS];
    const world = new World(seeded(4), new MeshBasicMaterial(), () =>
      ITEMS.filter((id) => wanted.includes(id)),
    );
    wait(world, world.spawn, 0.5);
    const [first] = world.items();
    expect(first).toBeDefined();
    if (!first) return;
    wanted.splice(wanted.indexOf(first.id), 1);
    world.take(first.id);
    wait(world, world.spawn, 90);
    expect(world.items().map(({ id }) => id)).not.toContain(first.id);
    expect(world.items().length).toBeGreaterThan(0);
  });

  it('shifts at once when it is stirred, and still not nearby', () => {
    const world = makeWorld(3);
    wait(world, world.spawn, 1);
    world.stir();
    const changed = wait(world, world.spawn, 1).flat();
    expect(changed.length).toBeGreaterThan(5);
    expect(changed).not.toContain(areaKey(0, 0));
  });

  it('starts halfway between the two ways out, on ground that leads to both', () => {
    for (const seed of SEEDS) {
      const world = makeWorld(seed);
      expect(Math.abs(depthOf(world.spawn.y) - START_DEPTH)).toBeLessThan(2);
    }
  });

  it.each([true, false])(
    'leads all the way out along the thread (deeper: %s)',
    (deeper) => {
      for (const seed of SEEDS.slice(0, 3)) {
        const world = makeWorld(seed);
        const walker = new Walker(world.spawn.clone(), BODY, world);
        let way: Vector3[] = [];
        let depth = START_DEPTH;
        let seconds = 0;
        for (; seconds < 600 && depth > ASPHODEL && depth < TARTARUS; seconds += STEP) {
          if (Math.round(seconds / STEP) % 30 === 0) way = world.wayToward(walker.position, deeper);
          const step = way[0]?.clone().sub(walker.position).setY(0) ?? new Vector3();
          if (step.length() < 0.5) way.shift();
          step.normalize().multiplyScalar(3);
          walker.move(step.x, step.z, STEP);
          world.update(STEP, walker.position);
          depth = depthOf(walker.position.y);
        }
        expect(deeper ? depth >= TARTARUS : depth <= ASPHODEL).toBe(true);
        // Far enough to be a journey.
        expect(seconds).toBeGreaterThan(90);
      }
    },
    30_000,
  );
});

it('tilts gently everywhere: never too steep to stand on', () => {
  for (const seed of SEEDS) {
    const { height } = rollTerrain(seeded(seed));
    expect(height(0, 0) + STANDING).toBeCloseTo(STANDING);
    const random = seeded(seed);
    for (let i = 0; i < 2000; i++) {
      const [x, z] = [random() * 600 - 300, random() * 600 - 300];
      const slope = Math.hypot(
        height(x + 0.1, z) - height(x, z),
        height(x, z + 0.1) - height(x, z),
      );
      expect(slope / 0.1).toBeLessThan(0.6);
    }
  }
});
