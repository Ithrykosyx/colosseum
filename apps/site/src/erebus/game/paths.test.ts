import { describe, expect, it } from 'vitest';
import type { Room, Spot, Tunnel } from '@/erebus/game/cave';
import { Paths } from '@/erebus/game/paths';

const room = (x: number, z: number, radius: number): Room => ({
  x,
  z,
  radius,
  height: 3,
  lobes: [],
});
const tunnel = (from: Spot, to: Spot): Tunnel => ({
  from,
  to,
  width: 1.5,
  fromHeight: 3,
  toHeight: 3,
});
const WEST = room(0, 0, 5);
const EAST = room(16, 0, 5);
const BETWEEN = tunnel(WEST, EAST);

/** The least distance between a stone and a walk. */
function nearest(stone: Spot, walk: readonly Spot[]): number {
  let least = Infinity;
  walk.slice(1).forEach((to, index) => {
    const from = walk[index] ?? to;
    for (let t = 0; t <= 1; t += 0.01) {
      const [x, z] = [from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t];
      least = Math.min(least, Math.hypot(x - stone.x, z - stone.z));
    }
  });
  return least;
}

describe('Paths', () => {
  it('goes straight there when nothing is in the way', () => {
    const paths = new Paths([{ rooms: [WEST, EAST], tunnels: [BETWEEN], obstacles: [] }]);
    const to = { x: 2, z: 2 };
    expect(paths.way({ x: -2, z: 2 }, to)).toEqual([to]);
  });

  it('goes around a stone that stands in the same room', () => {
    const stone = { x: 0, z: 2.2, radius: 0.7 };
    const paths = new Paths([{ rooms: [WEST, EAST], tunnels: [BETWEEN], obstacles: [stone] }]);
    const [from, to] = [
      { x: -3, z: 2.2 },
      { x: 3, z: 2.2 },
    ];
    const way = paths.way(from, to);
    expect(way.at(-1)).toEqual(to);
    expect(nearest(stone, [from, ...way])).toBeGreaterThan(stone.radius + 0.5);
  });

  it('does not cut a corner through the rock between two tunnels', () => {
    const [corner, end] = [
      { x: 0, z: 8 },
      { x: 8, z: 8 },
    ];
    const start = room(0, 0, 2);
    const paths = new Paths([
      { rooms: [start], tunnels: [tunnel(start, corner), tunnel(corner, end)], obstacles: [] },
    ]);
    const from = { x: 0, z: 3 };
    // The rock inside the bend, just beyond the walls of both tunnels.
    expect(nearest({ x: 1.5, z: 6.5 }, [from, ...paths.way(from, end)])).toBeGreaterThan(1);
  });

  it('finds nothing where no tunnel leads', () => {
    const [far, dead] = [room(60, 0, 3), { x: 64, z: 0 }];
    const paths = new Paths([
      { rooms: [WEST, EAST, far], tunnels: [BETWEEN, tunnel(far, dead)], obstacles: [] },
    ]);
    expect(paths.way(WEST, far)).toEqual([]);
  });
});
