import { areaOf, tileOf, type Board } from '@/pallas/engine/board';
import { centreOf, cornerKey, cornerPlace, wrap } from '@/pallas/engine/hex';

/*
 * What shows where an army goes: a line around a zone, and an arrow from one sign to another.
 */

export interface Point {
  x: number;
  y: number;
}

/** Every stretch of the line around a zone, on the ground. Part of it can run through a tile. */
export function borderOf(board: Board, zone: number): [Point, Point][] {
  const isInside = (area: number | null) => area !== null && board.province(area).id === zone;
  return board.province(zone).areas.flatMap((area) => {
    const [index, side] = [tileOf(area), area % 6];
    const tile = board.tiles[index];
    if (!tile) return [];
    const middle = centreOf(tile);
    const [from, to] = [side, side + 1].map((each) => cornerPlace(cornerKey(tile, wrap(each))));
    if (!from || !to) return [];
    const lines: [Point, Point][] = [];
    if (!isInside(board.across(area))) lines.push([from, to]);
    if (!isInside(areaOf(index, side - 1))) lines.push([middle, from]);
    if (!isInside(areaOf(index, side + 1))) lines.push([middle, to]);
    return lines;
  });
}

/** Pixels that an arrow keeps from the middle of the signs at its ends, and the size of its head. */
const GAP = { from: 20, to: 24 };
const HEAD = { length: 17, width: 11 };
/** Half the size of what is written beside an arrow, and the room between the two. */
const WORD = { across: 38, down: 16, gap: 12 };
/** How far an arrow bends away from a straight line, as a part of its length and at least. */
const BEND = { share: 0.2, least: 24 };

export interface Arrow {
  line: string;
  head: string;
  /** Beside the middle of its bend, where there is room for a word about it. */
  beside: Point;
}
const round = ({ x, y }: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** An arrow that bends upward, so that it can be seen even between signs that almost touch. */
export function arrowOf(from: Point, to: Point): Arrow {
  const length = Math.max(Math.hypot(to.x - from.x, to.y - from.y), 1);
  const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  const up = along.x >= 0 ? { x: along.y, y: -along.x } : { x: -along.y, y: along.x };
  const bend = Math.max(length * BEND.share, BEND.least);
  const top = {
    x: (from.x + to.x) / 2 + up.x * bend * 2,
    y: (from.y + to.y) / 2 + up.y * bend * 2,
  };
  const toward = (start: Point, end: Point, far: number): Point => {
    const way = Math.max(Math.hypot(end.x - start.x, end.y - start.y), 1);
    const share = Math.min(far / way, 0.45);
    return { x: start.x + (end.x - start.x) * share, y: start.y + (end.y - start.y) * share };
  };
  const [start, tip] = [toward(from, top, GAP.from), toward(to, top, GAP.to)];
  const neck = toward(tip, top, HEAD.length);
  const way = Math.max(Math.hypot(tip.x - neck.x, tip.y - neck.y), 0.01);
  const across = {
    x: (-(tip.y - neck.y) / way) * HEAD.width,
    y: ((tip.x - neck.x) / way) * HEAD.width,
  };
  const wings = [1, -1].map((side) => ({
    x: neck.x + across.x * side,
    y: neck.y + across.y * side,
  }));
  const clear = Math.abs(up.x) * WORD.across + Math.abs(up.y) * WORD.down + WORD.gap;
  return {
    line: `M${round(start)}Q${round(top)} ${round(neck)}`,
    head: `M${[tip, ...wings].map(round).join('L')}Z`,
    // A curve like this passes halfway between its top and the middle of its ends.
    beside: {
      x: (from.x + to.x) / 2 + up.x * (bend + clear),
      y: (from.y + to.y) / 2 + up.y * (bend + clear),
    },
  };
}
