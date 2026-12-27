import { cornerKey, edgeKey, hexKey, neighbour, SIDES, wrap, type Hex } from '@/pallas/engine/hex';
import { isLake, isWalled, type Design, type Land, type Tile } from '@/pallas/engine/tiles';

/** One of the six areas of a tile: six for each tile, in the order they were laid. */
export const areaOf = (tile: number, side: number) => tile * 6 + wrap(side);
export const tileOf = (area: number) => Math.floor(area / 6);

/** The tile that was laid last, which the lakes that it made come after. */
export const lastLaid = (tiles: readonly Tile[]) => tiles.findLastIndex((tile) => !isLake(tile));

/** Connected areas of one land. */
export interface Region {
  /** Its lowest area, which never changes once it is closed. */
  id: number;
  land: Land;
  areas: number[];
  tiles: number[];
  /** Sides that still face empty ground. */
  open: number;
  /** Regions that share a border with it. */
  touches: number[];
}

/** Land that one tile both begins and closes, which nobody can claim. */
export const isSliver = ({ open, tiles }: Region) => open === 0 && tiles.length === 1;

/** Regions of one tile are too small to fight over, and go with the largest that they touch. */
function provincesOf(regions: readonly Region[], tiles: readonly Tile[]): Region[] {
  const isOutpost = ({ id }: Region) => tiles[tileOf(id)]?.isOutpost ?? false;
  const isScrap = (region: Region) => region.tiles.length < 2 && !isOutpost(region);
  const byId = new Map(regions.map((region) => [region.id, region]));
  const home = new Map<number, number>();
  for (const region of regions) {
    const around = region.touches
      .flatMap((id) => byId.get(id) ?? [])
      .filter((other) => !isScrap(other) && !isOutpost(other));
    const [largest] = around.sort((a, b) => b.tiles.length - a.tiles.length || a.id - b.id);
    home.set(region.id, isScrap(region) && largest ? largest.id : region.id);
  }
  const joined = new Map<number, Region>();
  for (const region of regions) {
    if (home.get(region.id) === region.id) joined.set(region.id, { ...region, touches: [] });
  }
  for (const region of regions) {
    const id = home.get(region.id) ?? region.id;
    const province = joined.get(id);
    if (!province) continue;
    if (id !== region.id) province.areas = [...province.areas, ...region.areas];
    const touches = region.touches.map((other) => home.get(other) ?? other);
    province.touches = [...new Set([...province.touches, ...touches])].filter((o) => o !== id);
  }
  return [...joined.values()];
}

/** Everything that follows from which tiles lie where. */
export class Board {
  readonly at = new Map<string, number>();
  readonly regions: Region[];
  /** What the land is divided into for war. */
  readonly provinces: Region[];
  private readonly byArea: Region[] = [];
  private readonly provinceByArea: Region[] = [];
  private readonly corners = new Map<string, number[]>();
  private readonly edges = new Map<string, number[]>();

  constructor(readonly tiles: readonly Tile[]) {
    tiles.forEach((tile, index) => this.at.set(hexKey(tile), index));
    const root = Array.from({ length: tiles.length * 6 }, (_, area) => area);
    const find = (area: number): number => {
      let at = area;
      for (let up = root[at]; up !== undefined && up !== at; up = root[at]) at = up;
      root[area] = at;
      return at;
    };
    const borders: [number, number][] = [];
    const meet = (a: number, b: number) => {
      if (this.landOf(a) !== this.landOf(b)) borders.push([a, b]);
      else root[Math.max(find(a), find(b))] = Math.min(find(a), find(b));
    };
    tiles.forEach((tile, index) => {
      if (isLake(tile)) return;
      for (const side of SIDES) {
        const area = areaOf(index, side);
        meet(area, areaOf(index, side + 1));
        const across = this.across(area);
        if (across !== null) meet(area, across);
        push(this.edges, edgeKey(tile, side), area);
        push(this.corners, cornerKey(tile, side), areaOf(index, side - 1), area);
      }
    });

    const regions = new Map<number, Region>();
    root.forEach((_, area) => {
      if (this.isWater(area)) return;
      const id = find(area);
      const region = regions.get(id) ?? {
        id,
        land: this.landOf(id),
        areas: [],
        tiles: [],
        open: 0,
        touches: [],
      };
      regions.set(id, region);
      region.areas.push(area);
      if (region.tiles.at(-1) !== tileOf(area)) region.tiles.push(tileOf(area));
      if (this.isOpen(area)) region.open++;
      this.byArea[area] = region;
    });
    for (const [a, b] of borders) {
      const [one, other] = [this.region(a), this.region(b)];
      if (!one.touches.includes(other.id)) one.touches.push(other.id);
      if (!other.touches.includes(one.id)) other.touches.push(one.id);
    }
    this.regions = [...regions.values()];
    this.provinces = provincesOf(this.regions, tiles);
    for (const province of this.provinces) {
      for (const area of province.areas) this.provinceByArea[area] = province;
    }
  }

  region(area: number): Region {
    const region = this.byArea[area];
    if (!region) throw new Error(`No area ${area}`);
    return region;
  }

  province(area: number): Region {
    return this.provinceByArea[area] ?? this.region(area);
  }

  private beyond(area: number): number | undefined {
    const tile = this.tiles[tileOf(area)];
    return tile && this.at.get(hexKey(neighbour(tile, area % 6)));
  }
  private isWater(area: number): boolean {
    const tile = this.tiles[tileOf(area)];
    return tile !== undefined && isLake(tile);
  }

  /** The area on the other side of the edge, if there is land. */
  across(area: number): number | null {
    const other = this.beyond(area);
    return other === undefined || this.isWater(areaOf(other, 0)) ? null : areaOf(other, area + 3);
  }
  /** Whether a tile may still be laid there. Neither land nor a lake leaves room for one. */
  private isOpen(area: number): boolean {
    return this.beyond(area) === undefined;
  }

  /** The areas that meet at a corner, two from each tile there. */
  around(corner: string): readonly number[] {
    return this.corners.get(corner) ?? [];
  }

  /** The one or two areas on either side of an edge. */
  beside(edge: string): readonly number[] {
    return this.edges.get(edge) ?? [];
  }

  get allCorners(): string[] {
    return [...this.corners.keys()];
  }

  get allEdges(): string[] {
    return [...this.edges.keys()];
  }

  /** How many of the six places around a tile are taken. */
  crowd(tile: Hex): number {
    return SIDES.filter((side) => this.at.has(hexKey(neighbour(tile, side)))).length;
  }

  /** Empty places next to the land. */
  frontier(): Hex[] {
    const places = new Map<string, Hex>();
    for (const tile of this.tiles) {
      if (isLake(tile)) continue;
      for (const side of SIDES) {
        const place = neighbour(tile, side);
        if (!this.at.has(hexKey(place))) places.set(hexKey(place), place);
      }
    }
    return [...places.values()];
  }

  /** Forests meet forests, quarries meet quarries, and open land meets open land. */
  fits(design: Design, place: Hex, turn: number): boolean {
    if (this.at.has(hexKey(place))) return false;
    let neighbours = 0;
    for (const side of SIDES) {
      const other = this.at.get(hexKey(neighbour(place, side)));
      if (other === undefined || this.isWater(areaOf(other, 0))) continue;
      neighbours++;
      const theirs = this.landOf(areaOf(other, side + 3));
      const ours = design.lands[wrap(side - turn)];
      if (!ours || (theirs !== ours && (isWalled(theirs) || isWalled(ours)))) return false;
    }
    return neighbours > 0;
  }

  /** On how many sides a tile that fits would have a farm against a pasture. */
  seams(design: Design, place: Hex, turn: number): number {
    return SIDES.filter((side) => {
      const other = this.at.get(hexKey(neighbour(place, side)));
      if (other === undefined || this.isWater(areaOf(other, 0))) return false;
      return this.landOf(areaOf(other, side + 3)) !== design.lands[wrap(side - turn)];
    }).length;
  }

  /** Whether a tile can go there at all, turned so many sides at a time. */
  hasRoom(design: Design, place: Hex, step: number): boolean {
    return waysToTurn(design, step).some((turn) => this.fits(design, place, turn));
  }

  /**
   * Where a tile can go, and how it can be turned there. Only the ways with the fewest seams count,
   * and if any place has none, only such places do.
   */
  spots(design: Design, step: number): Spot[] {
    const ways = waysToTurn(design, step);
    const spots = this.frontier().flatMap((place) => {
      const fitting = ways
        .filter((turn) => this.fits(design, place, turn))
        .map((turn) => ({ turn, seams: this.seams(design, place, turn) }));
      const fewest = Math.min(...fitting.map(({ seams }) => seams));
      const turns = fitting.filter(({ seams }) => seams === fewest).map(({ turn }) => turn);
      return turns.length > 0 ? [{ place, turns, fewest }] : [];
    });
    const clean = spots.filter(({ fewest }) => fewest === 0);
    return (clean.length > 0 ? clean : spots).map(({ place, turns }) => ({ place, turns }));
  }

  private landOf(area: number): Land {
    return this.tiles[tileOf(area)]?.lands[area % 6] ?? 'pasture';
  }
}

/** A place for a tile, and the ways it can lie there. */
export interface Spot {
  place: Hex;
  turns: number[];
}
/** A tile that looks the same turned another way has not been turned. */
export function waysToTurn(design: Design, step: number): number[] {
  const turns = SIDES.filter((turn) => turn % step === 0);
  const looks = turns.map((turn) => turned(design, turn).join());
  return turns.filter((_, index) => looks.indexOf(looks[index] ?? '') === index);
}

/** Turned clockwise, one side at a time. */
export const turned = (design: Design, turn: number): Land[] =>
  SIDES.map((side) => design.lands[wrap(side - turn)] ?? 'pasture');

function push<K, V>(map: Map<K, V[]>, key: K, ...values: V[]): void {
  map.set(key, [...(map.get(key) ?? []), ...values]);
}

const boards = new WeakMap<readonly Tile[], Board>();
/** Worked out once for each set of tiles, which is never changed in place. */
export function boardOf(tiles: readonly Tile[]): Board {
  const board = boards.get(tiles) ?? new Board(tiles);
  boards.set(tiles, board);
  return board;
}

/** The two corners at the ends of an edge, and the edges that meet at a corner. */
export function endsOf(edge: string): [string, string] {
  const [hex, side] = edgeParts(edge);
  return [cornerKey(hex, side), cornerKey(hex, side + 1)];
}
export function edgesAt(corner: string): string[] {
  const [q = 0, r = 0] = corner.split(',').map(Number);
  // Of the three hexes at a corner, the rounded middle is one of them.
  const middle = { q: Math.round(q / 3), r: Math.round(r / 3) };
  for (const hex of [middle, ...SIDES.map((side) => neighbour(middle, side))]) {
    const at = SIDES.find((side) => cornerKey(hex, side) === corner);
    if (at === undefined) continue;
    return [edgeKey(hex, at - 1), edgeKey(hex, at), edgeKey(neighbour(hex, at), at - 2)];
  }
  return [];
}
function edgeParts(edge: string): [Hex, number] {
  const [q = 0, r = 0] = edge.split(',').map(Number);
  const [oddQ, oddR] = [q % 2 !== 0, r % 2 !== 0];
  // Which of the three directions the two hexes lie apart in, told by what is odd.
  if (oddQ && oddR) return [{ q: (q + 1) / 2, r: (r - 1) / 2 }, 2];
  return oddQ ? [{ q: (q - 1) / 2, r: r / 2 }, 0] : [{ q: q / 2, r: (r - 1) / 2 }, 1];
}
