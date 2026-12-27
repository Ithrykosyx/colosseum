import type { VisionMode } from '@colosseum/core/preferenceOptions';

export type Rgb = readonly [number, number, number];

/** How many presences can be told apart, by those who know to look. */
export const VOICES = 4;

export interface CloudColors {
  /** Quiet, and what every sound fades to. */
  base: Rgb;
  loud: Rgb;
  /** For what must stand out: one shade for each voice. */
  alien: readonly [Rgb, ...Rgb[]];
  /** Extra size for those points, for when color cannot tell them apart. */
  alienScale: number;
}

/** Sounds the player did not make. Nothing else in the game may use these reds. */
const REDS = [
  [1, 0.1, 0.1],
  [0.82, 0.02, 0.05],
  [1, 0.27, 0.16],
  [0.9, 0.08, 0.24],
] as const;
const FULL_COLOR: CloudColors = {
  base: [0.92, 0.96, 1],
  loud: [0.3, 0.55, 1],
  alien: REDS,
  alienScale: 1,
};
/** Red looks near-black without red cones, so the alarm becomes amber, opposite the blue. */
const RED_GREEN: CloudColors = {
  ...FULL_COLOR,
  alien: [
    [1, 0.62, 0],
    [0.84, 0.46, 0],
    [1, 0.74, 0.22],
    [0.92, 0.55, 0.16],
  ],
  alienScale: 1.25,
};

export const SOUND_PALETTES: Record<VisionMode, CloudColors> = {
  default: FULL_COLOR,
  protanopia: RED_GREEN,
  deuteranopia: RED_GREEN,
  tritanopia: { ...FULL_COLOR, loud: [0.2, 0.8, 0.85] },
  achromatopsia: {
    base: [0.55, 0.55, 0.55],
    loud: [0.8, 0.8, 0.8],
    alien: [
      [1, 1, 1],
      [0.88, 0.88, 0.88],
      [0.94, 0.94, 0.94],
      [0.82, 0.82, 0.82],
    ],
    alienScale: 2.2,
  },
};

/** How many colors the scanner can draw in. */
export const TINTS = 4;

export interface ScanColors {
  /** In the order they are turned through. The last leads back to the first. */
  tints: readonly [Rgb, Rgb, Rgb, Rgb];
  /** Whatever can be picked up. Nothing else in the game may use this color. */
  item: Rgb;
  itemScale: number;
}

const WHITE = [0.96, 0.98, 1] as const;
/** Bright, but never the blue of the player, the red of a presence or the green of an item. */
const FULL_SCAN: ScanColors = {
  tints: [WHITE, [1, 0.93, 0.2], [1, 0.7, 0.36], [1, 0.8, 0.9]],
  item: [0.2, 1, 0.45],
  itemScale: 1.7,
};
/** Told apart by lightness and by blue against yellow. Orange would be taken for a presence. */
const RED_GREEN_SCAN: ScanColors = {
  tints: [WHITE, [1, 0.96, 0.45], [0.66, 0.66, 0.7], [0.82, 0.78, 1]],
  item: [0, 0.85, 1],
  itemScale: 2.1,
};

export const SCAN_PALETTES: Record<VisionMode, ScanColors> = {
  default: FULL_SCAN,
  protanopia: RED_GREEN_SCAN,
  deuteranopia: RED_GREEN_SCAN,
  // Yellow and pink look alike here, so one gives way to a grey.
  tritanopia: {
    tints: [WHITE, [0.66, 0.68, 0.7], [1, 0.72, 0.5], [1, 0.86, 0.88]],
    item: [0.1, 1, 0.6],
    itemScale: 2.1,
  },
  achromatopsia: {
    tints: [
      [0.82, 0.82, 0.82],
      [0.66, 0.66, 0.66],
      [0.52, 0.52, 0.52],
      [0.4, 0.4, 0.4],
    ],
    item: [1, 1, 1],
    itemScale: 2.8,
  },
};

/** The color at a place between the tints, as the scanner draws it. */
export function tintAt({ tints }: ScanColors, place: number): Rgb {
  const first = tints[Math.floor(place) % TINTS] ?? tints[0];
  const second = tints[(Math.floor(place) + 1) % TINTS] ?? tints[0];
  const mix = (channel: 0 | 1 | 2) =>
    first[channel] + (second[channel] - first[channel]) * (place % 1);
  return [mix(0), mix(1), mix(2)];
}
