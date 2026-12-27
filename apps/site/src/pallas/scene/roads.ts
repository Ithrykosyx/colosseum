import type { BufferGeometry } from 'three';
import { boardOf, endsOf } from '@/pallas/engine/board';
import { cornerPlace, edgePlace } from '@/pallas/engine/hex';
import type { Game } from '@/pallas/engine/state';
import { join, part, prism, SHAPES } from '@/pallas/scene/shapes';

/*
 * Flagstones between two curbs in the color of their owner. A road leaves both of its corners free,
 * where a joint leads it on to the others.
 */

const { box } = SHAPES;
const OWN = '#ffffff';
const [BED, STONE, WORN] = ['#8d7d60', '#cbbf9f', '#b7aa8a'];
/** From the corner to where a road begins. */
export const REACH = 0.07;
const LENGTH = 1 - 2 * REACH;
/** From the middle of a road to where each part of it ends. */
const WIDE = { stones: 0.032, bed: 0.05, curb: { from: 0.038, to: 0.064 } };
const HIGH = { bed: 0.014, stones: 0.024, curb: 0.032 };

/**
 * Along x. As many milestones stand on it as the number of its owner's seat, so that color is not
 * all there is.
 */
export const road = (seat: number) =>
  join([
    part(box, BED, { size: [LENGTH, HIGH.bed, WIDE.bed * 2] }),
    ...Array.from({ length: 11 }, (_, index) =>
      part(box, index % 3 ? STONE : WORN, {
        at: [(index - 5) * 0.077, HIGH.bed, index % 2 ? 0.004 : -0.004],
        turn: [0, index % 2 ? 0.05 : -0.05, 0],
        size: [0.068, HIGH.stones - HIGH.bed, 0.062],
      }),
    ),
    ...[-1, 1].map((side) =>
      part(box, OWN, {
        at: [0, 0, (side * (WIDE.curb.from + WIDE.curb.to)) / 2],
        size: [LENGTH, HIGH.curb, WIDE.curb.to - WIDE.curb.from],
        tint: 1,
      }),
    ),
    ...Array.from({ length: seat + 1 }, (_, index) => {
      const x = (index - seat / 2) * 0.075;
      return [
        part(box, OWN, { at: [x, 0.02, 0], size: [0.05, 0.03, 0.055], tint: 1 }),
        part(box, '#fffaf0', { at: [x, 0.05, 0], size: [0.034, 0.012, 0.04] }),
      ];
    }).flat(),
  ]);

const THIRD = (Math.PI * 2) / 3;
export type Arms = 1 | 2 | 3;
/** Leads roads into each other, the first along x and the others a third of a turn on. */
export function joint(arms: Arms): BufferGeometry {
  return join(
    Array.from({ length: arms }, (_, arm) => {
      const angle = arm * THIRD;
      const at = (along: number, aside: number) =>
        [
          Math.cos(angle) * along - Math.sin(angle) * aside,
          Math.sin(angle) * along + Math.cos(angle) * aside,
        ] as const;
      /** Where a line beside this arm meets the same line beside the next one on that side. */
      const meet = (aside: number, side: 1 | -1) => {
        if (arms === 1) return at(0, aside * side);
        const isNear = arms === 3 || (arm === 0) === (side === 1);
        return at((aside / Math.tan(THIRD / 2)) * (isNear ? 1 : -1), aside * side);
      };
      const lane = (wide: number) => [
        at(REACH, wide),
        meet(wide, 1),
        at(0, 0),
        meet(wide, -1),
        at(REACH, -wide),
      ];
      const { from, to } = WIDE.curb;
      return [
        part(prism(lane(WIDE.bed), HIGH.bed), BED),
        part(prism(lane(WIDE.stones), HIGH.stones), arm === 0 ? STONE : WORN),
        ...([1, -1] as const).map((side) => {
          const curb = [
            at(REACH, from * side),
            meet(from, side),
            meet(to, side),
            at(REACH, to * side),
          ];
          return part(prism(curb, HIGH.curb), OWN, { tint: 1 });
        }),
      ];
    }).flat(),
  );
}

export interface Joint {
  corner: string;
  player: number;
  /** From x toward z, to its first arm. */
  turn: number;
  arms: Arms;
}
/** Where roads of one player meet. A town takes in the roads that lead to it, but for the shore. */
export function jointsOf({
  roads,
  towns,
  tiles,
}: Pick<Game, 'roads' | 'towns' | 'tiles'>): Joint[] {
  const board = boardOf(tiles);
  const meeting = new Map<string, { corner: string; player: number; angles: number[] }>();
  for (const [edge, player] of Object.entries(roads)) {
    const middle = edgePlace(edge);
    for (const corner of endsOf(edge)) {
      const town = towns[corner];
      if (town && (town.player !== player || board.beside(edge).length > 1)) continue;
      const { x, y } = cornerPlace(corner);
      const key = `${corner} ${player}`;
      const known = meeting.get(key) ?? { corner, player, angles: [] };
      known.angles.push(Math.atan2(middle.y - y, middle.x - x));
      meeting.set(key, known);
    }
  }
  return [...meeting.values()].flatMap(({ corner, player, angles }): Joint[] => {
    const arms = angles.length;
    if (arms !== 2 && arms !== 3 && !(arms === 1 && towns[corner])) return [];
    /** The one that has the other a third of a turn further on. */
    const first = angles.find((angle) =>
      angles.some((other) => Math.cos(other - angle - THIRD) > 0.9),
    );
    return [{ corner, player, turn: first ?? angles[0] ?? 0, arms }];
  });
}
