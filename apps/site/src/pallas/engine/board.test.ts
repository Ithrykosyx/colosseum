import { expect, it } from 'vitest';
import { areaOf, Board, edgesAt, endsOf, turned } from '@/pallas/engine/board';
import { cornerKey, edgeKey, neighbour, SIDES, type Hex } from '@/pallas/engine/hex';
import { DECKS, GODS, isWalled, MODES, type Land, type Tile } from '@/pallas/engine/tiles';

const [f, q, p, a] = ['forest', 'quarry', 'pasture', 'farm'] as const;
const tile = (at: Hex, ...lands: Land[]): Tile => ({ ...at, lands, temple: null, number: 5 });
const MIDDLE = { q: 0, r: 0 };

it('names edges and corners the same way from every tile that shares them', () => {
  for (const side of SIDES) {
    const other = neighbour(MIDDLE, side);
    expect(edgeKey(other, side + 3)).toBe(edgeKey(MIDDLE, side));
    expect(endsOf(edgeKey(MIDDLE, side)).sort()).toEqual(
      [cornerKey(MIDDLE, side), cornerKey(MIDDLE, side + 1)].sort(),
    );
    const edges = edgesAt(cornerKey(MIDDLE, side));
    expect(new Set(edges).size).toBe(3);
    for (const edge of edges) expect(endsOf(edge)).toContain(cornerKey(MIDDLE, side));
  }
});

it('joins a land across tiles, and closes a forest only when no side is open', () => {
  // A forest on the east side of one tile, and on the west side of the next.
  const first = tile(MIDDLE, f, p, p, p, p, p);
  const alone = new Board([first]).region(areaOf(0, 0));
  expect(alone).toMatchObject({ land: f, open: 1 });

  const both = new Board([first, tile(neighbour(MIDDLE, 0), a, a, a, f, a, a)]);
  const forest = both.region(areaOf(0, 0));
  expect(both.region(areaOf(1, 3))).toBe(forest);
  expect(forest).toMatchObject({ open: 0, tiles: [0, 1] });
  expect(forest.touches).toHaveLength(2);
});

it('lets walls meet only their own kind, and open land meet any open land', () => {
  const board = new Board([tile(MIDDLE, f, q, p, p, p, p)]);
  const [east, southEast, west] = [0, 1, 3].map((side) => neighbour(MIDDLE, side));
  const all = (land: Land) => ({ lands: Array.from({ length: 6 }, () => land), temple: null });
  expect(east && board.fits(all(f), east, 0)).toBe(true);
  expect(east && board.fits(all(q), east, 0)).toBe(false);
  expect(southEast && board.fits(all(p), southEast, 0)).toBe(false);
  expect(west && board.fits(all(a), west, 0)).toBe(true);
  expect(board.fits(all(p), MIDDLE, 0)).toBe(false);
  expect(board.fits(all(p), { q: 5, r: 5 }, 0)).toBe(false);
});

it('gives scraps of one tile to a larger neighbor for the war', () => {
  const board = new Board([
    tile(MIDDLE, q, p, p, p, p, p),
    tile(neighbour(MIDDLE, 3), p, p, p, p, p, p),
  ]);
  expect(board.regions).toHaveLength(2);
  expect(board.provinces).toHaveLength(1);
  expect(board.province(areaOf(0, 0)).land).toBe(p);
});

it.each(MODES)('has a %s deck of 72, with each god once', (mode) => {
  expect(DECKS[mode]).toHaveLength(72);
  expect(DECKS[mode].flatMap(({ temple }) => temple ?? []).sort()).toEqual([...GODS].sort());
});

it('divides standard tiles so that forests and quarries always line up', () => {
  // Turned by thirds, sides 1 and 2, 3 and 4, and 5 and 6 always stay together.
  for (const { lands } of DECKS.standard) {
    for (const side of [0, 2, 4]) {
      const [one, other] = lands.slice(side, side + 2);
      const isOneWall = one !== undefined && isWalled(one) && one === other;
      const isOpen = [one, other].every((land) => land !== undefined && !isWalled(land));
      expect(isOneWall || isOpen).toBe(true);
    }
  }
});

it('turns a tile clockwise', () => {
  expect(turned({ lands: [f, q, p, p, p, a], temple: null }, 1)).toEqual([a, f, q, p, p, p]);
});

it('offers only the turns that look different', () => {
  const land = (...lands: Land[]): Tile => ({ q: 0, r: 0, lands, temple: null, number: null });
  const turnsOf = (step: number, ...lands: Land[]) =>
    new Board([land('farm', 'farm', 'farm', 'farm', 'farm', 'farm')])
      .spots({ lands, temple: null }, step)
      .map(({ turns }) => turns.length);
  const [f, p] = ['farm', 'pasture'] as const;
  expect(turnsOf(1, f, f, f, f, f, f)).toEqual([1, 1, 1, 1, 1, 1]);
  expect(turnsOf(1, f, p, f, p, f, p)).toEqual([2, 2, 2, 2, 2, 2]);
  expect(turnsOf(1, f, f, f, p, p, p)).toEqual([6, 6, 6, 6, 6, 6]);
  expect(turnsOf(2, f, f, f, p, p, p)).toEqual([3, 3, 3, 3, 3, 3]);
});

it('takes a lake for neither land nor a place to lay a tile', () => {
  const lake: Tile = { ...neighbour(MIDDLE, 0), lands: [], temple: null, number: null };
  const board = new Board([tile(MIDDLE, f, p, p, p, p, p), lake]);
  // It closes the forest beside it, and anything may lie against it.
  expect(board.region(areaOf(0, 0)).open).toBe(0);
  expect(board.across(areaOf(0, 0))).toBeNull();
  expect(board.regions).toHaveLength(2);
  const quarry = { lands: Array.from({ length: 6 }, () => q), temple: null };
  expect(board.fits(quarry, neighbour(lake, 0), 0)).toBe(true);
  expect(board.fits(quarry, lake, 0)).toBe(false);
});
