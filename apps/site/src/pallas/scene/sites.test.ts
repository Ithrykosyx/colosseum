import { expect, it } from 'vitest';
import { areaOf, Board } from '@/pallas/engine/board';
import { cornerKey, cornerPlace, hexAt, hexKey, neighbour, SIDES } from '@/pallas/engine/hex';
import type { Land, Tile } from '@/pallas/engine/tiles';
import {
  heartOf,
  homeOf,
  isOccupied,
  mineOf,
  placeOf,
  postOf,
  standingAt,
} from '@/pallas/scene/sites';
import { inTemple } from '@/pallas/scene/temples';

const [f, q, p] = ['forest', 'quarry', 'pasture'] as const;
const MIDDLE = { q: 0, r: 0 };
const tile = (hex: { q: number; r: number }, ...lands: Land[]): Tile => ({
  ...hex,
  lands,
  temple: null,
  number: 5,
});
const east = neighbour(MIDDLE, 0);
const far = neighbour(east, 0);

/** The same land with a town on some of its corners. */
const built = ({ tiles }: Board, ...corners: string[]) => ({
  tiles,
  towns: Object.fromEntries(corners.map((corner) => [corner, { player: 0, city: false }])),
});

/** The area at a point of the board. */
function areaAt(board: Board, { x, z }: { x: number; z: number }): number {
  const { hex, side } = hexAt({ x, y: z });
  return areaOf(board.at.get(hexKey(hex)) ?? -1, side);
}

it('puts an area on the tile that it covers the most of', () => {
  // It begins on the first and runs through the second, but has the most of the third.
  const board = new Board([
    tile(MIDDLE, f, p, p, p, p, p),
    tile(east, f, f, f, f, p, p),
    tile(far, f, f, f, f, f, p),
  ]);
  const heart = heartOf(built(board), areaOf(0, 0));
  expect(heart.tile).toBe(2);
  expect(board.region(areaAt(board, heart)).id).toBe(areaOf(0, 0));
});

it('picks the one nearest to the middle if several are as wide', () => {
  const board = new Board([MIDDLE, east, far].map((hex) => tile(hex, f, f, f, f, f, f)));
  expect(heartOf(built(board), 0).tile).toBe(1);
});

it('leaves the middle of a whole tile to its number until there is war', () => {
  const board = new Board([tile(MIDDLE, q, q, q, q, q, q)]);
  const inPeace = homeOf(built(board), 0);
  expect(Math.hypot(inPeace.x, inPeace.z)).toBeGreaterThan(0.5);
  const inWar = heartOf(built(board), 0);
  expect(Math.hypot(inWar.x, inWar.z)).toBe(0);

  const holy = new Board([{ ...tile(MIDDLE, q, q, q, q, q, q), temple: 'hera' }]);
  const beside = heartOf(built(holy), 0);
  expect(Math.hypot(beside.x, beside.z)).toBeGreaterThan(0.5);
});

it('stays on the land of a zone, and not on a scrap that went with it', () => {
  const board = new Board([tile(MIDDLE, f, q, q, q, q, f), tile(east, f, f, p, f, f, f)]);
  for (const { id, land } of board.provinces) {
    const at = areaAt(board, heartOf(built(board), id));
    expect(board.tiles[Math.floor(at / 6)]?.lands[at % 6]).toBe(land);
  }
});

it('keeps the number of closed land on it, and off the number of its tile', () => {
  const board = new Board([
    tile(MIDDLE, q, q, p, p, p, p),
    tile(east, p, p, p, p, p, p),
    tile(neighbour(MIDDLE, 1), p, p, p, p, p, p),
  ]);
  for (const region of board.regions) {
    const home = homeOf(built(board), region.id);
    const { hex } = hexAt({ x: home.x, y: home.z });
    const middle = placeOf(hex);
    expect(Math.hypot(home.x - middle.x, home.z - middle.z)).toBeGreaterThanOrEqual(0.44);
    expect(board.region(areaAt(board, home)).id).toBe(region.id);
  }
});

/** A closed quarry around one corner, on two sides of each of three tiles. */
const south = neighbour(MIDDLE, 1);
const around = (...temples: Tile['temple'][]): Board =>
  new Board(
    [
      tile(MIDDLE, q, q, p, p, p, p),
      tile(east, p, p, q, q, p, p),
      tile(south, p, p, p, p, q, q),
    ].map((each, index) => ({ ...each, temple: temples[index] ?? null })),
  );
const outOf = (board: Board, at: { x: number; z: number }) => {
  const { hex } = hexAt({ x: at.x, y: at.z });
  const middle = placeOf(hex);
  return { tile: board.at.get(hexKey(hex)), far: Math.hypot(at.x - middle.x, at.z - middle.z) };
};

it('puts the number of a quarry where its miners would be, on another of its tiles', () => {
  const board = around();
  const [mine, number] = [mineOf(built(board), 0), homeOf(built(board), 0)];
  expect(mine).not.toBeNull();
  const [one, other] = [outOf(board, mine ?? number), outOf(board, number)];
  expect(other.tile).not.toBe(one.tile);
  expect(other.far).toBeCloseTo(one.far);
  expect(board.region(areaAt(board, number)).id).toBe(0);
});

it('leaves tiles with a temple to it for as long as there is another', () => {
  const holy = around('hera', null, null);
  expect(mineOf(built(holy), 0)?.tile).toBeGreaterThan(0);
  expect(outOf(holy, homeOf(built(holy), 0)).tile).toBeGreaterThan(0);

  // Wide as it is, the first tile has a temple on it.
  const field = new Board([
    { ...tile(MIDDLE, p, p, p, f, f, f), temple: 'zeus' },
    tile(east, f, f, p, p, f, f),
  ]);
  expect(outOf(field, homeOf(built(field), 0)).tile).toBe(1);
});

it('does without miners where only a temple would leave room for the number', () => {
  const board = around('hera', 'zeus', null);
  expect(mineOf(built(board), 0)).toBeNull();
  expect(outOf(board, homeOf(built(board), 0)).tile).toBe(2);
});

/** The corner that all of that quarry lies around, and how far something is from it. */
const shared = cornerKey(MIDDLE, 1);
const fromTown = ({ x, z }: { x: number; z: number }, corner = shared) => {
  const place = cornerPlace(corner);
  return Math.hypot(x - place.x, z - place.y);
};
/** The paving of a town, with a number or the trodden earth of a mine beside it. */
const APART = 0.27 + 0.25;

it('keeps miners and numbers clear of a town, on land of their own', () => {
  const board = around();
  const before = homeOf(built(board), 0);
  expect(fromTown(before)).toBeLessThan(APART);
  const town = built(board, shared);
  const [mine, number] = [mineOf(town, 0), homeOf(town, 0)];
  if (!mine) throw new Error('The miners have left');
  for (const place of [mine, number]) {
    expect(fromTown(place)).toBeGreaterThan(APART);
    expect(board.region(areaAt(board, place)).id).toBe(0);
  }
  expect(outOf(board, number).tile).not.toBe(outOf(board, mine).tile);
});

it('moves a number to another part of its land before it gives up the best place on a tile', () => {
  // Three sides of one tile, so two corners to stand in front of.
  const board = new Board([tile(MIDDLE, f, f, f, p, p, p)]);
  for (const corner of [cornerKey(MIDDLE, 1), cornerKey(MIDDLE, 2)]) {
    const number = homeOf(built(board, corner), 0);
    expect(fromTown(number, corner)).toBeGreaterThan(APART);
    expect(outOf(board, number).far).toBeCloseTo(outOf(board, homeOf(built(board), 0)).far);
  }
});

it('stays clear of towns in a war too, and of temples', () => {
  const holy = around('hera', null, null);
  for (const board of [around(), holy]) {
    const heart = heartOf(built(board, shared), 0);
    expect(fromTown(heart)).toBeGreaterThan(APART);
    expect(board.tiles[heart.tile]?.temple).toBeNull();
  }
});

it('has miners in the same quarries, whatever is built around them', () => {
  for (const board of [around(), around('hera', null, null), around('hera', 'zeus', null)]) {
    expect(mineOf(built(board, shared), 0) === null).toBe(mineOf(built(board), 0) === null);
  }
});

it('lets miners settle only in a quarry that is closed', () => {
  const settled = (...tiles: Tile[]) => {
    const board = new Board(tiles);
    return mineOf(built(board), 0) !== null;
  };
  const plain = (side: number) => tile(neighbour(MIDDLE, side), p, p, p, p, p, p);
  const quarry = tile(MIDDLE, q, q, p, p, p, p);
  expect(settled(quarry)).toBe(false);
  expect(settled(quarry, plain(0))).toBe(false);
  expect(settled(quarry, plain(0), plain(1))).toBe(true);
  expect(settled(tile(MIDDLE, f, f, p, p, p, p), plain(0), plain(1))).toBe(false);
});

it('puts a hoplite beside a temple on their own land, and never where a priest stands', () => {
  for (const from of SIDES) {
    const lands = SIDES.map((side) => ([0, 1].includes((side - from + 6) % 6) ? f : p));
    const holy: Tile = { ...tile(MIDDLE, ...lands), temple: 'artemis' };
    const board = new Board([holy]);
    for (const side of SIDES) {
      const post = postOf(holy, side, false);
      expect(board.region(areaAt(board, post)).id).toBe(board.region(side).id);
      expect(inTemple(post.x, post.z, 0.1)).toBe(false);
      expect(Math.abs(post.x)).toBeGreaterThan(0.5);
    }
  }
  expect(postOf({ ...tile(MIDDLE), temple: 'hera' }, 0, true).x).toBe(0);
});

it('knows where somebody stands, and where a temple is', () => {
  const tiles = [tile(MIDDLE, q, q, p, p, p, p), { ...tile(east), temple: 'ares' as const }];
  const claimed = { tiles, hoplites: [{ player: 0, area: areaOf(0, 0), priest: false }] };
  const [quarry = MIDDLE] = tiles;
  const claimedSide = standingAt(quarry, 0, 0.7);
  expect(isOccupied(claimed, claimedSide)).toBe(true);
  expect(isOccupied({ ...claimed, hoplites: [] }, claimedSide)).toBe(false);
  expect(isOccupied(claimed, standingAt(quarry, 1, 0.7))).toBe(false);
  expect(isOccupied({ ...claimed, hoplites: [] }, placeOf(east))).toBe(true);
});
