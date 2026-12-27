import type { Geometry } from '@/prometheus/engine/mesh';
import type { Look } from '@/prometheus/engine/paint';
import type { Fractal, Pattern, Shading } from '@/prometheus/engine/pattern';

/*
 * Named choices for people who would rather not move sliders. A setting that matches none of them
 * is called custom.
 */

type Cut = Pick<Geometry, 'detail' | 'variety' | 'irregularity' | 'shapes' | 'share'>;
type Finish = Omit<Look, 'axis' | 'fit' | 'blend'>;
interface Place {
  x: number;
  y: number;
  zoom: number;
}

const EVERY_SHAPE = { tri: true, pent: true, hept: true };

export const CUTS = {
  gem: { detail: 5, variety: 0.6, irregularity: 0.85, shapes: EVERY_SHAPE, share: 0.8 },
  shards: {
    detail: 4,
    variety: 0.9,
    irregularity: 1,
    shapes: { tri: true, pent: false, hept: false },
    share: 0.8,
  },
  mosaic: { detail: 7, variety: 0.1, irregularity: 0.3, shapes: EVERY_SHAPE, share: 0.95 },
  boulders: { detail: 2, variety: 0.5, irregularity: 0.7, shapes: EVERY_SHAPE, share: 0.6 },
  dust: { detail: 10, variety: 0.4, irregularity: 0.9, shapes: EVERY_SHAPE, share: 0.5 },
} satisfies Record<string, Cut>;

export const FINISHES = {
  gem: { contrast: 1, colorVariation: 0.35, edgeMixing: 0.6, gradient: 0.25, waviness: 0.4 },
  silk: { contrast: 0.5, colorVariation: 0.15, edgeMixing: 0.3, gradient: 1, waviness: 0.7 },
  crisp: { contrast: 0.7, colorVariation: 0.1, edgeMixing: 0, gradient: 0, waviness: 0 },
  storm: { contrast: 1.7, colorVariation: 0.8, edgeMixing: 1, gradient: 0.6, waviness: 1 },
} satisfies Record<string, Finish>;

export const BLENDS = {
  sharp: { blend: 0 },
  soft: { blend: 0.35 },
  melted: { blend: 1 },
} satisfies Record<string, Pick<Look, 'blend'>>;

export const BANDS = {
  smooth: { cycles: 1, smoothness: 1 },
  soft: { cycles: 1, smoothness: 0.8 },
  echoes: { cycles: 3, smoothness: 0.8 },
  flat: { cycles: 1, smoothness: 0 },
  contours: { cycles: 5, smoothness: 0.15 },
} satisfies Record<string, Pick<Shading, 'cycles' | 'smoothness'>>;

export const MOVEMENTS = {
  calm: { warp: 0.2 },
  lively: { warp: 0.6 },
  wild: { warp: 1 },
} satisfies Record<string, { warp: number }>;

const DISTANCES = {
  near: { x: 0, y: 0, zoom: 1.5 },
  middle: { x: 0, y: 0, zoom: 0 },
  far: { x: 0, y: 0, zoom: -1.5 },
} satisfies Record<string, Place>;

/** Points on the edges of fractals where there is something to see, and how close to look. */
const SCENES = {
  mandelbrot: {
    whole: { x: -0.5, y: 0, zoom: 0 },
    seahorses: { x: -0.743643887, y: 0.131825904, zoom: 11 },
    elephants: { x: 0.2925755, y: -0.0149977, zoom: 9 },
    spirals: { x: -0.088, y: 0.654, zoom: 5 },
    needle: { x: -1.25066, y: 0.02012, zoom: 10 },
    galaxy: { x: -0.77568377, y: 0.13646737, zoom: 9 },
    lightning: { x: -0.1010963638, y: 0.9562865108, zoom: 8 },
  },
  julia: {
    whole: { x: 0, y: 0, zoom: 0 },
    near: { x: 0, y: 0, zoom: 1 },
  },
  burningShip: {
    whole: { x: -0.45, y: 0.5, zoom: 0 },
    armada: { x: -1.762, y: 0.028, zoom: 5 },
    mast: { x: -1.625, y: 0, zoom: 4 },
  },
  newton: {
    whole: { x: 0, y: 0, zoom: 0 },
    branch: { x: -0.65, y: 0, zoom: 3 },
    knot: { x: 0.33, y: 0.57, zoom: 3 },
  },
} satisfies Record<Fractal, Record<string, Place>>;

type NamesIn<T> = T extends T ? keyof T : never;
export type SceneId = NamesIn<(typeof SCENES)[Fractal] | typeof DISTANCES>;

/** Where there is to look, by name. The first of them is where to begin. */
export function scenesOf(pattern: Pattern, fractal: Fractal): Partial<Record<SceneId, Place>> {
  if (pattern === 'fractal') return SCENES[fractal];
  const { middle, near, far } = DISTANCES;
  return { middle, near, far };
}

/** The numbers Julia sets are made from. */
export const JULIA_SETS = {
  lace: { x: -0.7269, y: 0.1889 },
  dragon: { x: -0.8, y: 0.156 },
  whirlpools: { x: 0.285, y: 0.01 },
  coral: { x: -0.4, y: 0.6 },
  fronds: { x: -0.70176, y: -0.3842 },
  lightning: { x: -0.835, y: -0.2321 },
  pearls: { x: 0, y: -0.8 },
  rabbit: { x: -0.123, y: 0.745 },
} as const;

export const namesOf = <T extends string>(presets: Partial<Record<T, object>>) =>
  Object.keys(presets) as T[];

/** The name of the preset that `current` agrees with, or null if it is custom. */
export function presetOf<T extends string>(
  presets: Partial<Record<T, object>>,
  current: object,
): T | null {
  const now: Record<string, unknown> = { ...current };
  const agrees = (preset: object) =>
    Object.entries(preset).every(
      ([key, value]) => JSON.stringify(now[key]) === JSON.stringify(value),
    );
  const found = Object.entries<object | undefined>(presets).find(
    ([, each]) => each && agrees(each),
  );
  return (found?.[0] as T | undefined) ?? null;
}
