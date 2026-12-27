import { expect, it } from 'vitest';
import { areaOf, Board, edgesAt, endsOf, turned, waysToTurn } from '@/pallas/engine/board';
import { cornerKey, edgeKey, hexKey, neighbour, SIDES, type Hex } from '@/pallas/engine/hex';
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

it('never divides a standard tile in halves, which chaos tiles may be', () => {
  const hasHalves = (mode: (typeof MODES)[number]) =>
    DECKS[mode].some(({ lands }) =>
      lands.some((land) => lands.filter((each) => each === land).length === 3),
    );
  expect(hasHalves('standard')).toBe(false);
  expect(hasHalves('chaos')).toBe(true);
});

it('lays farm against farm and pasture against pasture wherever that is possible', () => {
  const mixed = { lands: [a, a, p, p, p, p], temple: null };
  // Two farms side by side, and the place that touches both of them.
  const farms = [tile(MIDDLE, a, a, a, a, a, a), tile(neighbour(MIDDLE, 0), a, a, a, a, a, a)];
  const board = new Board(farms);
  const between = neighbour(MIDDLE, 1);
  const spot = board.spots(mixed, 1).find(({ place }) => hexKey(place) === hexKey(between));
  expect(spot?.turns).toHaveLength(1);
  expect(board.seams(mixed, between, spot?.turns[0] ?? 0)).toBe(0);
  // It would fit in other ways, which are not offered.
  expect(board.fits(mixed, between, (spot?.turns[0] ?? 0) + 1)).toBe(true);
});

it('offers places with a seam only to a tile that has none without', () => {
  const both = new Board([
    tile(MIDDLE, a, a, a, a, a, a),
    tile(neighbour(MIDDLE, 0), p, p, p, p, p, p),
  ]);
  const pasture = { lands: [p, p, p, p, p, p], temple: null };
  const clean = both.spots(pasture, 1);
  expect(clean.length).toBeGreaterThan(0);
  expect(clean.every(({ place }) => both.seams(pasture, place, 0) === 0)).toBe(true);
  const farmsOnly = new Board([tile(MIDDLE, a, a, a, a, a, a)]);
  expect(farmsOnly.spots(pasture, 1)).toHaveLength(6);
});

it('turns a tile clockwise', () => {
  expect(turned({ lands: [f, q, p, p, p, a], temple: null }, 1)).toEqual([a, f, q, p, p, p]);
});

it('offers only the turns that look different', () => {
  const turnsOf = (step: number, ...lands: Land[]) => waysToTurn({ lands, temple: null }, step);
  expect(turnsOf(1, a, a, a, a, a, a)).toEqual([0]);
  expect(turnsOf(1, a, p, a, p, a, p)).toEqual([0, 1]);
  expect(turnsOf(1, a, a, a, p, p, p)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(turnsOf(2, a, a, a, p, p, p)).toEqual([0, 2, 4]);
});

it('takes a lake for neither land nor a place to lay a tile', () => {
  const lake: Tile = { ...neighbour(MIDDLE, 0), lands: [], temple: null, number: null };
  const board = new Board([tile(MIDDLE, f, p, p, p, p, p), lake]);
  // It closes the forest beside it, and says nothing about what may lie against it.
  expect(board.region(areaOf(0, 0)).open).toBe(0);
  expect(board.across(areaOf(0, 0))).toBeNull();
  expect(board.regions).toHaveLength(2);
  const quarry = { lands: Array.from({ length: 6 }, () => q), temple: null };
  expect(board.fits(quarry, lake, 0)).toBe(false);
  // Nothing is laid where there is only water beside it.
  expect(board.fits(quarry, neighbour(lake, 0), 0)).toBe(false);
  expect(board.frontier()).not.toContainEqual(neighbour(lake, 0));
});
