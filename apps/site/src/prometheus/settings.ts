import type { Random } from '@colosseum/core/random';
import type { Geometry } from '@/prometheus/engine/mesh';
import type { Flag, Look } from '@/prometheus/engine/paint';
import { PATTERNS, type PatternSettings } from '@/prometheus/engine/pattern';
import type { FlagId } from '@/prometheus/flags';
import type { FileFormat } from '@/prometheus/encode';
import { PALETTES, type PaletteId } from '@/prometheus/palettes';
import { BANDS, CUTS, FINISHES, JULIA_SETS, MOVEMENTS, scenesOf } from '@/prometheus/presets';

export const STYLES = ['facets', ...PATTERNS] as const;
export type Style = (typeof STYLES)[number];

/** Where the colors come from. */
export const SOURCES = ['palette', 'own', 'one', 'two'] as const;
export type Source = (typeof SOURCES)[number];

export interface Settings {
  style: Style;
  /** Whether a pattern is cut into facets too. */
  cut: boolean;
  source: Source;
  palette: PaletteId;
  /** Colors being made by hand. The name may still be empty. */
  own: Flag;
  /** Null until one is chosen. */
  first: FlagId | null;
  second: FlagId | null;
  geometry: Geometry;
  look: Look;
  pattern: PatternSettings;
  format: FileFormat;
  /** The most the file may weigh, in kilobytes, or null for any size. */
  limit: number | null;
}

export const DEFAULT_SETTINGS: Settings = {
  style: 'facets',
  cut: false,
  source: 'palette',
  palette: 'dusk',
  own: { name: '', direction: 'horizontal', stripes: PALETTES.tide },
  first: null,
  second: null,
  geometry: { width: 1170, height: 2532, seed: 2718, ...CUTS.gem },
  look: { axis: 'x', fit: 'stretch', blend: 0.35, ...FINISHES.gem },
  pattern: {
    view: { x: 0, y: 0, zoom: 0, turn: 0 },
    shading: { shift: 0, ...BANDS.soft },
    fractal: 'mandelbrot',
    julia: JULIA_SETS.lace,
    depth: 5,
    ...MOVEMENTS.lively,
    formula: 'sin(x) * cos(y)',
    k: 1,
  },
  format: 'png',
  limit: null,
};

/** Sizes in pixels, the most common of each kind first. */
export const DEVICES = {
  phone: ['1170x2532', '1080x2400', '1290x2796', '1440x3200', '1080x1920'],
  tablet: ['1640x2360', '2048x2732', '1600x2560', '2360x1640'],
  desktop: ['1920x1080', '2560x1440', '3840x2160', '2560x1600', '3440x1440'],
  profile: ['512x512', '256x256', '400x400', '1024x1024'],
} as const;
export type Device = keyof typeof DEVICES;
export const DEVICE_IDS = Object.keys(DEVICES) as Device[];

export function sizeOf(name: string): { width: number; height: number } {
  const [width = 0, height = 0] = name.split('x').map(Number);
  return { width, height };
}

export const SIDE = { min: 16, max: 6000 } as const;
export const MAX_SEED = 999_999;

/** Formulas to start from. */
export const EXAMPLES = {
  weave: 'sin(x) * cos(y)',
  ripples: 'sin(2r) / (1 + r / 6)',
  spiral: '3a / tau + k ln(r + 0.1)',
  moire: '(x^2 + y^2) / 7',
  plasma: '(sin(x) + sin(y) + sin((x + y) / 2) + sin(r)) / 3',
  petals: 'r / 8 - cos(5a) / 3',
  tiles: 'abs(sin(x / 2)) + abs(cos(y / 2)) + floor(x / 6) / 5',
  marble: '2 noise(x / 4, y / 4) + x / 12',
} as const;
export type ExampleId = keyof typeof EXAMPLES;
export const EXAMPLE_IDS = Object.keys(EXAMPLES) as ExampleId[];

/** The settings with their view moved to where the style is best begun. */
export function withFirstScene(settings: Settings): Settings {
  const { style, pattern } = settings;
  if (style === 'facets') return settings;
  const [place] = Object.values(scenesOf(style, pattern.fractal));
  return { ...settings, pattern: { ...pattern, view: { turn: 0, x: 0, y: 0, zoom: 0, ...place } } };
}

/** Somewhere new, in the same style. */
export function shuffled(settings: Settings, random: Random): Settings {
  const pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)];
  const seed = 1 + Math.floor(random() * MAX_SEED);
  const next = { ...settings, geometry: { ...settings.geometry, seed } };
  const { pattern, style } = settings;
  if (style === 'facets') return next;

  const shading = { ...pattern.shading, shift: Math.floor(random() * 20) / 20 };
  const view = { ...pattern.view, turn: Math.floor(random() * 36) * 10 - 180 };
  // Only a fractal has places of its own; the others change with the seed or the formula.
  if (style === 'fractal')
    Object.assign(view, pick(Object.values(scenesOf(style, pattern.fractal))));
  else Object.assign(view, { x: 0, y: 0 });
  const isJulia = style === 'fractal' && pattern.fractal === 'julia';
  const julia = isJulia ? pick(Object.values(JULIA_SETS)) : undefined;
  const formula = style === 'formula' ? pick(Object.values(EXAMPLES)) : undefined;
  return {
    ...next,
    pattern: {
      ...pattern,
      view,
      shading,
      julia: julia ?? pattern.julia,
      formula: formula ?? pattern.formula,
    },
  };
}

/** Keeps letters of every alphabet, so names in any language survive. */
export function fileName(
  names: readonly string[],
  style: Style,
  seed: number,
  format: FileFormat,
): string {
  const slugs = names.map((name) =>
    name
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, ''),
  );
  const extension = format === 'jpeg' ? 'jpg' : 'png';
  return `${[...slugs, style, seed].filter((part) => part !== '').join('-')}.${extension}`;
}
