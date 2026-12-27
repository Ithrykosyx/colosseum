import { Ray, Vector3 } from 'three';
import { bone, castAtFigure, joint } from '@/erebus/game/presenceBody';
import { ITEM_SURFACE, type Hit } from '@/erebus/game/sensing';

/** Left in the dark to be found, the most useful first. */
export const ITEMS = ['glasses', 'map', 'boxes', 'knife', 'tube'] as const;
export type ItemId = (typeof ITEMS)[number];

/** How close someone has to stand to pick something up. */
export const ARM_LENGTH = 1.7;
const BOUNDS = 0.45;

const at = (x: number, y: number, z = 0) => new Vector3(x, y, z);
const ring = (x: number, y: number, radius: number) =>
  Array.from({ length: 8 }, (_, k) => {
    const point = (n: number) => {
      const angle = (n / 8) * Math.PI * 2;
      return at(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    };
    return bone(point(k), point(k + 1), 0.022, radius);
  });

/** Larger than life, so that a scan from across a chamber still shows what each one is. */
const SHAPES: Record<ItemId, ReturnType<typeof bone>[]> = {
  glasses: [
    ...ring(-0.15, 0.14, 0.11),
    ...ring(0.15, 0.14, 0.11),
    bone(at(-0.05, 0.16), at(0.05, 0.16), 0.018),
    bone(at(-0.26, 0.16), at(-0.26, 0.13, 0.3), 0.018),
    bone(at(0.26, 0.16), at(0.26, 0.13, 0.3), 0.018),
  ],
  map: [0, 1, 2, 3, 4].map((row) =>
    bone(at(-0.24, 0.05 + row * 0.07), at(0.24, 0.05 + row * 0.07), 0.034),
  ),
  boxes: [-0.09, 0, 0.09].flatMap((z) => [
    bone(at(-0.16, 0.08, z), at(0.16, 0.08, z), 0.07),
    bone(at(-0.16, 0.19, z), at(0.16, 0.19, z), 0.05),
    joint(at(0.27, 0.13), 0.035),
  ]),
  knife: [bone(at(0, 0.02), at(0, 0.16), 0.032), bone(at(0, 0.16), at(0, 0.44), 0.016)],
  tube: [bone(at(0, 0.02), at(0, 0.44), 0.05)],
};

export interface Placed {
  id: ItemId;
  at: Vector3;
}

/** The nearest item along a ray, if one is nearer than `range`. */
export function castAtItems(
  items: readonly Placed[],
  origin: Vector3,
  direction: Vector3,
  range: number,
): Hit | null {
  let nearest: Hit | null = null;
  for (const { id, at: place } of items) {
    const ray = new Ray(origin.clone().sub(place), direction);
    if (ray.distanceSqToPoint(at(0, 0.2)) > BOUNDS ** 2) continue;
    const hit = castAtFigure(SHAPES[id], ray, nearest?.distance ?? range);
    if (!hit) continue;
    nearest = {
      point: origin.clone().addScaledVector(direction, hit.distance),
      normal: hit.normal,
      distance: hit.distance,
      surface: ITEM_SURFACE,
    };
  }
  return nearest;
}

/** The nearest thing within arm's length, if any. */
export function withinReach<T extends { at: Vector3 }>(
  things: readonly T[],
  from: Vector3,
): T | null {
  let nearest: T | null = null;
  let distance = ARM_LENGTH;
  for (const thing of things) {
    const away = Math.hypot(thing.at.x - from.x, thing.at.z - from.z);
    if (away > distance) continue;
    nearest = thing;
    distance = away;
  }
  return nearest;
}
