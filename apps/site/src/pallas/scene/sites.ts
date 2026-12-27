import { boardOf, isSliver, tileOf, type Region } from '@/pallas/engine/board';
import { centreOf, cornerKey, SIDES, wrap, type Hex } from '@/pallas/engine/hex';
import type { Game } from '@/pallas/engine/state';
import type { Design, Tile } from '@/pallas/engine/tiles';
import { besideTemple, inTemple, PRIEST_POST } from '@/pallas/scene/temples';

/*
 * Where things stand on the land. Each area has one site for its army, its stronghold and its number,
 * on the tile that it covers the most of. It keeps away from temples, and from corners with a town.
 * Where miners take the site, the number goes to the same place on another tile.
 */

export interface Point {
  x: number;
  z: number;
}
export interface Site extends Point {
  /** The tile it is on. */
  tile: number;
  /** How far around it the land is still the same. */
  room: number;
}

export const placeOf = (hex: Hex): Point => {
  const { x, y } = centreOf(hex);
  return { x, z: y };
};
const awayFrom = ({ x, z }: Point, angle: number, far: number): Point => ({
  x: x + Math.cos(angle) * far,
  z: z + Math.sin(angle) * far,
});
/** Where something stands on a side of a tile, so far from its middle. */
export const standingAt = (tile: Hex, side: number, out: number): Point =>
  awayFrom(placeOf(tile), (side * Math.PI) / 3, (Math.sqrt(3) / 2) * out);

/** Where a hoplite stands on a side of a tile, and a priest at the foot of the temple's steps. */
export function postOf(tile: Design & Hex, side: number, isPriest: boolean): Point {
  if (!tile.temple) return standingAt(tile, side, 0.62);
  const { x, z } = placeOf(tile);
  if (isPriest) return { x: x + PRIEST_POST.x, z: z + PRIEST_POST.z };
  const beside = besideTemple(tile.lands, side);
  return { x: x + beside.x, z: z + beside.z };
}
/** So near to somebody, whatever happens seems to happen to them. */
const ELBOW_ROOM = 0.3;
/** Whether there is a temple there, or a hoplite or priest close by. */
export function isOccupied({ tiles, hoplites }: Pick<Game, 'tiles' | 'hoplites'>, at: Point) {
  const isInTemple = tiles.some((tile) => {
    const { x, z } = placeOf(tile);
    return tile.temple !== null && inTemple(at.x - x, at.z - z, 0.1);
  });
  return (
    isInTemple ||
    hoplites.some(({ area, priest }) => {
      const tile = tiles[tileOf(area)];
      return tile && farFrom(postOf(tile, area % 6, priest), at) < ELBOW_ROOM;
    })
  );
}
const farFrom = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Land on a single side of a tile, on more of them, and beside a temple. */
const SPOT = {
  /** Far enough from all corners to be clear of any town. */
  aside: { out: 0.577, room: 0.27 },
  /** In peace, beside the number of its tile. */
  numbered: { out: 0.6, room: 0.34 },
  wide: { out: 0.47, room: 0.38 },
  /** On four sides or more. */
  open: { out: 0.42, room: 0.42 },
  whole: { out: 0, room: 0.64 },
  temple: { out: 0.64, room: 0.3 },
};
/** The corner in front of a temple: in peace for its priest, and in war with room for an army. */
const FRONT = 1;

/** The longest row of neighboring sides, from its first. */
function longestRow(sides: ReadonlySet<number>): { from: number; length: number } {
  const rows = [...sides].map((from) => {
    const end = SIDES.findIndex((step) => !sides.has(wrap(from + step)));
    return { from, length: end < 0 ? SIDES.length : end };
  });
  return rows.reduce((best, row) => (row.length > best.length ? row : best));
}

interface Spot extends Point {
  room: number;
  /** Of its kind on the same tile, the lowest is the best. */
  cost: number;
  /** The corner it lies in front of, where a town would be in its way. */
  corner?: string;
  /** On a single side, for want of a corner. */
  isAside?: boolean;
}
/** The places for something on one tile, the best first. */
function spotsOn(tile: Tile, row: ReturnType<typeof longestRow>, isInWar: boolean): Spot[] {
  const middle = placeOf(tile);
  const hasTemple = tile.temple !== null;
  const isWhole = row.length === SIDES.length;
  if (isInWar && !hasTemple && isWhole) return [{ ...middle, room: SPOT.whole.room, cost: 0 }];
  const clear = isInWar ? (row.length < 4 ? SPOT.wide : SPOT.open) : SPOT.numbered;
  const { out, room } = hasTemple ? SPOT.temple : clear;
  // Between two sides there is more room than on one. Further back, it hides less.
  const corners = Array.from({ length: Math.min(row.length - 1, 5) }, (_, step) => {
    const corner = wrap(row.from + step);
    return {
      ...awayFrom(middle, ((corner + 0.5) * Math.PI) / 3, out),
      room,
      corner: cornerKey(tile, wrap(corner + 1)),
      cost:
        (isWhole ? 0 : Math.abs(step - (row.length - 2) / 2)) +
        (hasTemple && corner === FRONT ? (isInWar ? -10 : 10) : 0),
    };
  });
  const sides = Array.from({ length: row.length }, (_, step) => {
    const side = wrap(row.from + step);
    const beside = hasTemple && besideTemple(tile.lands, side);
    return {
      ...(beside
        ? { x: middle.x + beside.x, z: middle.z + beside.z }
        : awayFrom(middle, (side * Math.PI) / 3, SPOT.aside.out)),
      room: SPOT.aside.room,
      isAside: true,
      cost: isWhole ? 0 : Math.abs(step - (row.length - 1) / 2),
    };
  });
  const byCost = (a: Spot, b: Spot) => a.cost - b.cost || a.z - b.z;
  return [...corners.sort(byCost), ...sides.sort(byCost)];
}

interface Place extends Site, Spot {
  /** On how many sides in a row its tile has the same land. */
  width: number;
  hasTemple: boolean;
}
type Built = Pick<Game, 'tiles' | 'towns'>;
/** For each tile of an area, the places on it. */
function placesIn({ tiles }: Built, { land, areas }: Region, time: 'peace' | 'war'): Place[][] {
  const sidesOn = new Map<number, Set<number>>();
  for (const area of areas) {
    // A zone also takes in scraps of other lands.
    if (tiles[tileOf(area)]?.lands[area % 6] !== land) continue;
    const sides = sidesOn.get(tileOf(area)) ?? new Set();
    sidesOn.set(tileOf(area), sides.add(area % 6));
  }
  return [...sidesOn].flatMap(([index, sides]) => {
    const tile = tiles[index];
    if (!tile) return [];
    const row = longestRow(sides);
    const about = { tile: index, width: row.length, hasTemple: tile.temple !== null };
    return [spotsOn(tile, row, time === 'war').map((spot) => ({ ...spot, ...about }))];
  });
}
/** Whether no town or city is in the way. On a single side there never is one. */
const isFree = ({ towns }: Built, { corner }: Spot) => corner === undefined || !towns[corner];

/**
 * Away from temples and towns if it can be, on the widest part of an area, and of several as wide
 * the one nearest to its middle. In a war the numbers of tiles are gone, and it may take a whole tile.
 */
function siteOf(game: Built, region: Region, time: 'peace' | 'war'): Place {
  const places = placesIn(game, region, time);
  // Whatever is built, the middle stays where it is.
  const firsts = places.flatMap(([first]) => first ?? []);
  const middle = {
    x: firsts.reduce((sum, { x }) => sum + x, 0) / firsts.length,
    z: firsts.reduce((sum, { z }) => sum + z, 0) / firsts.length,
  };
  const [best] = places
    .flatMap((spots) => spots.find((spot) => isFree(game, spot)) ?? [])
    .sort(
      (a, b) =>
        Number(a.hasTemple) - Number(b.hasTemple) ||
        Number(a.isAside ?? false) - Number(b.isAside ?? false) ||
        b.width - a.width ||
        farFrom(a, middle) - farFrom(b, middle) ||
        a.tile - b.tile,
    );
  if (!best) throw new Error(`No land in ${region.id}`);
  return best;
}

/** Where the army of a zone stands. */
export const heartOf = (game: Built, region: number): Site =>
  siteOf(game, boardOf(game.tiles).province(region), 'war');

/** So far from a mining town, a number does not cover it. */
const BESIDE = 0.36;
/** Where the miners of an area and its number go, which never share a place. */
function settle(game: Built, area: number): { mine: Site | null; number: Point } {
  const region = boardOf(game.tiles).region(area);
  const site = siteOf(game, region, 'peace');
  const hasRoom = !site.hasTemple && site.width > 1;
  if (region.land !== 'quarry' || region.open > 0 || !hasRoom) return { mine: null, number: site };
  /** On another tile where it is as wide as here, then further along on this one. */
  const rank = ({ tile, width }: Place) => (tile === site.tile ? 1 : width > 1 ? 0 : 2);
  const [other] = placesIn(game, region, 'peace')
    .flat()
    .filter(
      (each) =>
        !each.hasTemple &&
        isFree(game, each) &&
        (each.tile !== site.tile || each.width > 2) &&
        farFrom(each, site) >= BESIDE,
    )
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        Number(a.isAside ?? false) - Number(b.isAside ?? false) ||
        farFrom(a, site) - farFrom(b, site) ||
        b.z - a.z ||
        a.tile - b.tile,
    );
  // Nobody can claim land on a single tile, so it never has a number.
  return { mine: other || isSliver(region) ? site : null, number: other ?? site };
}
/** Where the number of a closed region goes. */
export const homeOf = (game: Built, area: number): Point => settle(game, area).number;
/** Where miners settle once a quarry is closed, or null if they do not. */
export const mineOf = (game: Built, area: number): Site | null => settle(game, area).mine;
