import { boardOf, tileOf } from '@/pallas/engine/board';
import type { Game } from '@/pallas/engine/state';
import { isWalled } from '@/pallas/engine/tiles';
import { heartOf, standingAt } from '@/pallas/scene/sites';

/*
 * Every zone has a sign with its owner and soldiers. A sign can be anywhere on its zone, so those
 * that would cover each other move apart. Only where there is no room at all do they leave it.
 */

export interface Box {
  /** The middle, in pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Label {
  id: number;
  width: number;
  height: number;
  /** Where its middle can be, the best first. */
  places: readonly { x: number; y: number; isAside?: boolean }[];
}

/** For each pixel of another label, of something that stays, and of the way from the best place. */
const COST = { label: 8, fixed: 1, way: 0.6, aside: 400 };
const SWEEPS = 10;
/** A sign clears the towers of a stronghold, which are higher where there is more room. */
const HEIGHT = { heart: 0.95, stronghold: 1.9, ground: 0.12 };

export const overlap = (a: Box, b: Box): number =>
  Math.max(0, (a.width + b.width) / 2 - Math.abs(a.x - b.x)) *
  Math.max(0, (a.height + b.height) / 2 - Math.abs(a.y - b.y));

/** Picks a place for every label. Those that are in nobody's way stay where they were in `kept`. */
export function spread(
  labels: readonly Label[],
  fixed: readonly Box[],
  kept: ReadonlyMap<number, number>,
): Map<number, number> {
  const chosen = new Map(
    labels.map(({ id, places }) => {
      const before = kept.get(id) ?? 0;
      return [id, before < places.length ? before : 0];
    }),
  );
  const boxAt = ({ width, height, places }: Label, index: number): Box => ({
    ...(places[index] ?? { x: 0, y: 0 }),
    width,
    height,
  });
  const boxes = new Map(labels.map((each) => [each.id, boxAt(each, chosen.get(each.id) ?? 0)]));
  const crowding = (id: number, box: Box) => {
    let sum = 0;
    for (const [other, theirs] of boxes) if (other !== id) sum += overlap(box, theirs) * COST.label;
    for (const each of fixed) sum += overlap(box, each) * COST.fixed;
    return sum;
  };
  // Each move makes things better for all of them together, so this comes to rest.
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    let hasMoved = false;
    for (const label of labels) {
      const { id, places } = label;
      const now = chosen.get(id) ?? 0;
      const [home] = places;
      if (!home || crowding(id, boxAt(label, now)) === 0) continue;
      let best = { index: now, cost: Infinity };
      places.forEach(({ x, y, isAside }, index) => {
        const way = Math.hypot(x - home.x, y - home.y) * COST.way + (isAside ? COST.aside : 0);
        if (way >= best.cost) return;
        const cost = way + crowding(id, boxAt(label, index));
        if (cost < best.cost) best = { index, cost };
      });
      if (best.index === now) continue;
      chosen.set(id, best.index);
      boxes.set(id, boxAt(label, best.index));
      hasMoved = true;
    }
    if (!hasMoved) break;
  }
  return chosen;
}

export interface Place {
  x: number;
  z: number;
  up: number;
  /** Off its land, and so far from there in pixels at full size. */
  aside?: { x: number; y: number };
}
/** Around the soldiers, first near and then further away. */
const ASIDE = [20, 34, 48].flatMap((far) =>
  Array.from({ length: 12 }, (_, step) => ({
    x: Math.cos((step * Math.PI) / 6) * far * 1.3,
    y: Math.sin((step * Math.PI) / 6) * far,
  })),
);
/** Above the soldiers of a zone, or on any part of its land. */
export function placesIn(game: Pick<Game, 'tiles' | 'towns'>, region: number): readonly Place[] {
  const { land, areas } = boardOf(game.tiles).province(region);
  const site = heartOf(game, region);
  const up = isWalled(land) ? HEIGHT.stronghold * Math.sqrt(site.room) : HEIGHT.heart;
  const heart = { ...site, up };
  return [
    heart,
    ...areas.flatMap((area) => {
      const tile = game.tiles[tileOf(area)];
      if (!tile) return [];
      return [0.35, 0.62, 0.88].map((out) => ({
        ...standingAt(tile, area % 6, out),
        up: HEIGHT.ground,
      }));
    }),
    ...ASIDE.map((aside) => ({ ...heart, aside })),
  ];
}
