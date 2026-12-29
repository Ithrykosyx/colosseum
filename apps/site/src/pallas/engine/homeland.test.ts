import { expect, it } from 'vitest';
import { Board, isSliver } from '@/pallas/engine/board';
import { neighbour, SIDES } from '@/pallas/engine/hex';
import { homeland } from '@/pallas/engine/homeland';
import { MODES } from '@/pallas/engine/tiles';

const deal = { standard: 3, chaos: 4 };
const landsOf = (mode: (typeof MODES)[number]) =>
  Array.from({ length: 40 }, (_, seed) => homeland({ seed }, mode, 6));

it.each(MODES)('lays every %s homeland by the rules, all around its middle', (mode) => {
  for (const tiles of landsOf(mode)) {
    expect(tiles).toHaveLength(7);
    tiles.forEach((tile, index) => {
      if (index === 0) return;
      const before = new Board(tiles.slice(0, index));
      expect(before.fits(tile, tile, 0)).toBe(true);
      expect(before.seams(tile, tile, 0)).toBe(0);
    });
    expect(new Board(tiles).crowd({ q: 0, r: 0 })).toBe(6);
  }
});

it.each(MODES)('varies the middle of a %s homeland, and gives each tile its own number', (mode) => {
  for (const [middle, ...around] of landsOf(mode)) {
    expect(new Set(middle?.lands).size).toBe(deal[mode]);
    const numbers = [middle, ...around].map((tile) => tile?.number);
    expect(new Set(numbers).size).toBe(7);
    expect(numbers).not.toContain(null);
    expect(numbers).not.toContain(7);
  }
});

it.each(MODES)('never closes land on a single tile of a %s homeland', (mode) => {
  for (const tiles of landsOf(mode)) {
    expect(new Board(tiles).regions.filter(isSliver)).toEqual([]);
  }
});

it('is the same for the same seed, and another for each other one', () => {
  const lands = landsOf('standard');
  expect(homeland({ seed: 3 }, 'standard', 6)).toEqual(lands[3]);
  expect(new Set(lands.map((tiles) => JSON.stringify(tiles))).size).toBe(lands.length);
});

it.each([7, 8, 9])('is larger for %i players, and lies by the same rules', (players) => {
  for (let seed = 0; seed < 20; seed++) {
    const tiles = homeland({ seed }, 'chaos', players);
    expect(tiles).toHaveLength(players + 1);
    const board = new Board(tiles);
    expect(board.regions.filter(isSliver)).toEqual([]);
    for (const tile of tiles) {
      const beside = SIDES.map((side) => neighbour(tile, side));
      const same = tiles.filter(
        ({ q, r, number }) =>
          number === tile.number && beside.some((each) => each.q === q && each.r === r),
      );
      expect(same).toEqual([]);
    }
  }
});
