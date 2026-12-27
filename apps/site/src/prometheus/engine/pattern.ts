import { readFormula } from '@/prometheus/engine/formula';
import { clamp, hash, layeredNoise, mix, smooth } from '@/prometheus/engine/noise';
import { parseColor, type Rgb } from '@/prometheus/engine/paint';

export const PATTERNS = ['fractal', 'flow', 'dunes', 'cells', 'formula'] as const;
export type Pattern = (typeof PATTERNS)[number];

export const FRACTALS = ['mandelbrot', 'julia', 'burningShip', 'newton'] as const;
export type Fractal = (typeof FRACTALS)[number];

/** Which part of the endless plane is in the picture. */
export interface View {
  x: number;
  y: number;
  /** Doublings: 3 is eight times closer. */
  zoom: number;
  /** In degrees. */
  turn: number;
}

export interface Shading {
  /** How often the colors repeat. */
  cycles: number;
  /** Where in the colors to start, from 0 to 1. */
  shift: number;
  /** 0 for flat bands, 1 for one color melting into the next. */
  smoothness: number;
}

export interface PatternSettings {
  view: View;
  shading: Shading;
  fractal: Fractal;
  /** The number a Julia set is made from. */
  julia: { x: number; y: number };
  /** From 1 to 10: how closely the edge of a fractal is followed. */
  depth: number;
  /** From 0 to 1: how far a flow, dunes or cells are pulled out of shape. */
  warp: number;
  /** Always one that can be read. */
  formula: string;
  k: number;
}

export const MIN_ZOOM = -2;

/** Any closer, and most of what there is to see is a single color. */
export function maxZoom(pattern: Pattern, fractal: Fractal): number {
  if (pattern === 'fractal') {
    return { mandelbrot: 14, julia: 10, burningShip: 10, newton: 8 }[fractal];
  }
  return { flow: 4, dunes: 4, cells: 3, formula: 5 }[pattern];
}

/** A value for every point of the plane, or NaN where there is none. */
type Field = (x: number, y: number) => number;

/** Units across the shorter side of the picture before any zoom. */
const SPANS: Record<Pattern, number> = {
  fractal: 3,
  flow: 3,
  dunes: 4,
  cells: 7,
  formula: 20,
};

const ESCAPE = 256;
/** Evens out the colors, which would otherwise crowd towards the edge. */
const spread = (steps: number) => Math.sqrt(Math.max(steps, 0)) * 0.35;

function escapeTime(
  kind: Exclude<Fractal, 'newton'>,
  limit: number,
  julia: PatternSettings['julia'],
): Field {
  const folded = kind === 'burningShip';
  return (px, py) => {
    let x = kind === 'julia' ? px : 0;
    let y = kind === 'julia' ? py : 0;
    const cx = kind === 'julia' ? julia.x : px;
    const cy = kind === 'julia' ? julia.y : py;
    if (kind === 'mandelbrot') {
      // The two largest bodies, which would otherwise take every step to rule out.
      const q = (px - 0.25) ** 2 + py * py;
      if (q * (q + px - 0.25) <= 0.25 * py * py || (px + 1) ** 2 + py * py <= 0.0625) return NaN;
    }
    for (let step = 0; step < limit; step++) {
      const xx = x * x;
      const yy = y * y;
      if (xx + yy > ESCAPE) return spread(step + 1 - Math.log2(Math.log2(xx + yy) / 2));
      const xy = 2 * x * y;
      y = (folded ? Math.abs(xy) : xy) + cy;
      x = xx - yy + cx;
    }
    return NaN;
  };
}

/** Which root of z³ = 1 each point is drawn to, and how soon it gets there. */
function newton(limit: number): Field {
  return (px, py) => {
    let x = px;
    let y = py;
    for (let step = 0; step < limit; step++) {
      const xx = x * x - y * y;
      const xy = 2 * x * y;
      const size = 3 * (xx * xx + xy * xy);
      if (size < 1e-18) return NaN;
      const nextX = (2 * x) / 3 + xx / size;
      const nextY = (2 * y) / 3 - xy / size;
      const moved = (nextX - x) ** 2 + (nextY - y) ** 2;
      x = nextX;
      y = nextY;
      if (moved > 1e-6) continue;
      const root = x > 0 ? 0 : y > 0 ? 1 : 2;
      const eased = step - Math.log2(Math.max(Math.log(moved) / Math.log(1e-6), 1));
      return root / 3 + eased * 0.03;
    }
    return NaN;
  };
}

/** Noise bent by noise, which folds it like marble. */
function flow(warp: number, seed: number): Field {
  const bend = warp * 4;
  return (x, y) => {
    const u = layeredNoise(x, y, seed);
    const v = layeredNoise(x + 5.2, y + 1.3, seed + 7);
    return layeredNoise(x + u * bend, y + v * bend, seed + 13) * 2;
  };
}

/** Long ridges, bent by the wind. */
function dunes(warp: number, seed: number): Field {
  return (x, y) => {
    const gust = layeredNoise(x * 0.7, y * 0.35, seed) - 0.5;
    const ripple = layeredNoise(x * 0.35 + 9, y * 1.4, seed + 5) - 0.5;
    return y * 0.55 + gust * warp * 3.2 + ripple * 0.35;
  };
}

/** Every point belongs to the nearest seed, each with a color of its own that fades outwards. */
function cells(warp: number, seed: number): Field {
  return (x, y) => {
    let nearest = Infinity;
    let color = 0;
    for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
      for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
        const cx = i + 0.5 + (hash(i, j, seed) - 0.5) * warp;
        const cy = j + 0.5 + (hash(i, j, seed + 1) - 0.5) * warp;
        const away = (x - cx) ** 2 + (y - cy) ** 2;
        if (away >= nearest) continue;
        nearest = away;
        color = hash(i, j, seed + 2);
      }
    }
    return color + Math.sqrt(nearest) * 0.3;
  };
}

function fieldOf(pattern: Pattern, settings: PatternSettings, seed: number): Field {
  const { fractal, julia, depth, view, warp, k } = settings;
  if (pattern === 'flow') return flow(warp, seed);
  if (pattern === 'dunes') return dunes(warp, seed);
  if (pattern === 'cells') return cells(warp, seed);
  if (pattern === 'fractal') {
    if (fractal === 'newton') return newton(20 + depth * 8);
    return escapeTime(fractal, Math.round(depth * 60 + Math.max(view.zoom, 0) * 30), julia);
  }
  const { formula } = readFormula(settings.formula);
  if (!formula) return () => NaN;
  const scope = { x: 0, y: 0, r: 0, a: 0, k };
  return (x, y) => {
    scope.x = x;
    scope.y = y;
    scope.r = Math.hypot(x, y);
    scope.a = Math.atan2(y, x);
    return formula(scope);
  };
}

const RAMP_STEPS = 2048;

/** The colors as one endless loop, ready to be looked up. */
export function buildRamp(colors: readonly Rgb[], smoothness: number): Rgb[] {
  return Array.from({ length: RAMP_STEPS }, (_, step) => {
    const at = (step / RAMP_STEPS) * colors.length;
    const from = colors[Math.floor(at)] ?? [0, 0, 0];
    const to = colors[(Math.floor(at) + 1) % colors.length] ?? from;
    const blend = at - Math.floor(at) - (1 - smoothness);
    const t = blend <= 0 ? 0 : smooth(blend / smoothness);
    return [
      Math.round(mix(from[0], to[0], t)),
      Math.round(mix(from[1], to[1], t)),
      Math.round(mix(from[2], to[2], t)),
    ];
  });
}

const luminance = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b;

/** From a position in the picture, 0 to 1 each way, to a position on the plane. */
export function toPlane(pattern: Pattern, view: View, aspect: number, u: number, v: number) {
  const span = SPANS[pattern] / 2 ** view.zoom;
  const x = (u - 0.5) * span * Math.max(aspect, 1);
  // Up is positive, as on paper.
  const y = (0.5 - v) * span * Math.max(1 / aspect, 1);
  const angle = (view.turn * Math.PI) / 180;
  return {
    x: view.x + x * Math.cos(angle) - y * Math.sin(angle),
    y: view.y + x * Math.sin(angle) + y * Math.cos(angle),
  };
}

/** The color at any position in the picture, 0 to 1 each way. */
export type Painter = (u: number, v: number) => Rgb;

export function patternPainter(
  pattern: Pattern,
  settings: PatternSettings,
  colors: readonly string[],
  aspect: number,
  seed: number,
): Painter {
  const { view, shading } = settings;
  const field = fieldOf(pattern, settings, seed);
  const palette = colors.map(parseColor);
  const ramp = buildRamp(palette, shading.smoothness);
  const darkest = [...palette].sort((a, b) => luminance(a) - luminance(b))[0] ?? [0, 0, 0];
  const nowhere: Rgb = [darkest[0] * 0.3, darkest[1] * 0.3, darkest[2] * 0.3];
  return (u, v) => {
    const { x, y } = toPlane(pattern, view, aspect, u, v);
    const value = field(x, y) * shading.cycles + shading.shift;
    if (!Number.isFinite(value)) return nowhere;
    const at = Math.floor((value - Math.floor(value)) * RAMP_STEPS);
    return ramp[clamp(at, 0, RAMP_STEPS - 1)] ?? nowhere;
  };
}

/** How long to work before letting the page respond. */
const SLICE = 14;

/** Paints every pixel, a slice at a time. Null if it was told to stop. */
export async function paintPixels(
  painter: Painter,
  width: number,
  height: number,
  isStale: () => boolean,
): Promise<Uint8ClampedArray<ArrayBuffer> | null> {
  const pixels = new Uint8ClampedArray(width * height * 4);
  let sliceStart = performance.now();
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const [r, g, b] = painter((column + 0.5) / width, (row + 0.5) / height);
      const at = (row * width + column) * 4;
      pixels[at] = r;
      pixels[at + 1] = g;
      pixels[at + 2] = b;
      pixels[at + 3] = 255;
    }
    if (performance.now() - sliceStart < SLICE) continue;
    await new Promise((resolve) => setTimeout(resolve));
    if (isStale()) return null;
    sliceStart = performance.now();
  }
  return pixels;
}
