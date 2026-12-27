import { Color } from 'three';
import { expect, it, vi } from 'vitest';
import { newGame } from '@/pallas/engine/game';
import type { Game } from '@/pallas/engine/state';
import type { Tile } from '@/pallas/engine/tiles';
import type { Crowd } from '@/pallas/scene/crowd';
import { Life } from '@/pallas/scene/life';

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
  return { life, look };
}

it('feeds three animals on a pasture, and one more for each further tile', () => {
  for (const [tiles, animals] of [
    [1, 3],
    [2, 4],
    [5, 7],
  ] as const) {
    const { life, look } = setUp();
    const game = on(meadow(tiles));
    life.sync(game, () => 0);
    expect(look(game, 0)).toHaveLength(animals);
  }
});

it('lets them wander off to the other tiles of their pasture', () => {
  const { life, look } = setUp();
  const small = on(meadow(1));
  life.sync(small, () => 0);
  const wide = on(meadow(2));
  life.sync(wide, () => 0);
  // Three of the four begin on the first tile. Ten minutes are enough for someone to cross over.
  const tileOf = (x: number) => Math.round(x / Math.sqrt(3));
  const seen = new Set<string>();
  for (let step = 0; step < 6000; step++) {
    look(wide, 0.1).forEach((x, animal) => seen.add(`${animal} ${tileOf(x)}`));
  }
  const travelled = [0, 1, 2, 3].filter((animal) =>
    [0, 1].every((tile) => seen.has(`${animal} ${tile}`)),
  );
  expect(travelled.length).toBeGreaterThan(0);
});
