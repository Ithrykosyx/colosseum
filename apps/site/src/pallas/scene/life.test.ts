import { Color } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { seeded } from '@colosseum/core/random';
import { newGame } from '@/pallas/engine/game';
import type { Game } from '@/pallas/engine/state';
import type { Tile } from '@/pallas/engine/tiles';
import type { Crowd } from '@/pallas/scene/crowd';
import { Life, REACH } from '@/pallas/scene/life';
import { felled } from '@/pallas/scene/shapes';

// Whether an animal crosses over in time is up to chance, which has to fall the same way every time.
beforeEach(() => {
  vi.spyOn(Math, 'random').mockImplementation(seeded(1));
});
afterEach(() => {
  vi.restoreAllMocks();
});

const meadow = (count: number): Tile[] =>
  Array.from({ length: count }, (_, q) => ({
    q,
    r: 0,
    lands: Array.from({ length: 6 }, () => 'pasture' as const),
    temple: null,
    number: 5,
  }));
const on = (tiles: Tile[]): Game => ({
  ...newGame({
    players: [
      { patron: 'hestia', bot: false },
      { patron: 'selene', bot: false },
    ],
    length: 'short',
    mode: 'standard',
    seed: 1,
  }),
  tiles,
});

/** Where each animal is seen at one moment. */
function setUp() {
  const draw = vi.fn();
  const crowd = { draw } as unknown as Crowd;
  const life = new Life(
    crowd,
    () => 0,
    () => new Color(),
    vi.fn(),
  );
  const look = (game: Game, delta: number) => {
    draw.mockClear();
    life.update(delta, 0, game, () => true);
    return draw.mock.calls.map((call) => (call[1] as { x: number }).x);
  };
  const herd = () =>
    draw.mock.calls.map((call) => ({
      reach: REACH[call[0] as keyof typeof REACH],
      ...(call[1] as { x: number; z: number }),
    }));
  return { life, look, herd };
}

it('feeds two animals on a pasture, and one more for each further tile', () => {
  for (const [tiles, animals] of [
    [1, 2],
    [2, 3],
    [5, 6],
  ] as const) {
    const { life, look } = setUp();
    const game = on(meadow(tiles));
    life.sync(game, () => 0);
    expect(look(game, 0)).toHaveLength(animals);
  }
});

it('keeps animals away from a temple, whose tile feeds none', () => {
  const holy = (tiles: Tile[], at: number) =>
    on(tiles.map((tile, index) => (index === at ? { ...tile, temple: 'hera' as const } : tile)));
  const alone = setUp();
  const single = holy(meadow(1), 0);
  alone.life.sync(single, () => 0);
  expect(alone.look(single, 0)).toHaveLength(0);

  const { life, look } = setUp();
  const game = holy(meadow(3), 1);
  life.sync(game, () => 0);
  expect(look(game, 0)).toHaveLength(3);
  const edge = Math.sqrt(3) / 2;
  for (let step = 0; step < 6000; step++) {
    for (const x of look(game, 0.1)) expect(x < edge || x > edge * 3).toBe(true);
  }
});

it('lets them wander off to the other tiles of their pasture', () => {
  const { life, look } = setUp();
  const small = on(meadow(1));
  life.sync(small, () => 0);
  const wide = on(meadow(2));
  life.sync(wide, () => 0);
  // Two of the three begin on the first tile. Ten minutes are enough for someone to cross over.
  const tileOf = (x: number) => Math.round(x / Math.sqrt(3));
  const seen = new Set<string>();
  for (let step = 0; step < 6000; step++) {
    look(wide, 0.1).forEach((x, animal) => seen.add(`${animal} ${tileOf(x)}`));
  }
  const travelled = [0, 1, 2].filter((animal) =>
    [0, 1].every((tile) => seen.has(`${animal} ${tile}`)),
  );
  expect(travelled.length).toBeGreaterThan(0);
});

it('never lets two animals walk into each other, however small their pasture is', () => {
  const narrow = meadow(3).map((tile) => ({
    ...tile,
    lands: tile.lands.map((land, side) => (side % 3 === 0 ? land : ('farm' as const))),
  }));
  for (const tiles of [meadow(1), meadow(3), narrow]) {
    const { life, look, herd } = setUp();
    // One tile after the other, as they are laid.
    tiles.forEach((_, index) => life.sync(on(tiles.slice(0, index + 1)), () => 0));
    const game = on(tiles);
    for (let step = 0; step < 6000; step++) {
      look(game, 0.1);
      const animals = herd();
      animals.forEach((one, index) => {
        for (const other of animals.slice(index + 1)) {
          const far = Math.hypot(one.x - other.x, one.z - other.z);
          if (far <= one.reach + other.reach) expect(far).toBeGreaterThan(one.reach + other.reach);
        }
      });
    }
  }
});

it('lets a tree fall inland, and leaves it standing if there is no room', () => {
  const fallen = (isLand: (x: number, z: number) => boolean) => {
    felled.toward.value.set(0, 0);
    const life = new Life(
      { draw: vi.fn() } as unknown as Crowd,
      (x, z) => (isLand(x, z) ? 0 : null),
      () => new Color(),
      vi.fn(),
    );
    life.fell([{ x: 0, z: 0 }], 60);
    return felled.toward.value.clone();
  };
  for (let time = 0; time < 50; time++) {
    // The shore is close by in the east.
    expect(fallen((x) => x < 0.16).x).toBeLessThan(0.31);
  }
  expect(fallen((x, z) => Math.hypot(x, z) < 0.3).length()).toBe(0);
});
