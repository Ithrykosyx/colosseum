import { describe, expect, it, vi } from 'vitest';
import { seeded } from '@colosseum/core/random';
import {
  buildRamp,
  FRACTALS,
  maxZoom,
  paintPixels,
  patternPainter,
  PATTERNS,
  toPlane,
  type PatternSettings,
} from '@/prometheus/engine/pattern';
import { scenesOf } from '@/prometheus/presets';
import { DEFAULT_SETTINGS, shuffled, type Style } from '@/prometheus/settings';

const { pattern } = DEFAULT_SETTINGS;
const COLORS = ['#ff0000', '#00ff00', '#0000ff'];

/** The painter's colors over a coarse grid, off center so that no symmetry lines up with it. */
function sample(style: Exclude<Style, 'facets'>, patch: Partial<PatternSettings> = {}, seed = 1) {
  const paint = patternPainter(style, { ...pattern, ...patch }, COLORS, 1, seed);
  return Array.from({ length: 400 }, (_, i) =>
    paint(((i % 20) + 0.37) / 20, (Math.floor(i / 20) + 0.71) / 20).join(),
  );
}

describe('toPlane', () => {
  it('fits the shorter side, points up, and turns about the center', () => {
    const view = { x: 1, y: 2, zoom: 0, turn: 0 };
    expect(toPlane('fractal', view, 2, 0.5, 0.5)).toEqual({ x: 1, y: 2 });
    expect(toPlane('fractal', view, 2, 1, 0)).toEqual({ x: 4, y: 3.5 });
    expect(toPlane('fractal', { ...view, zoom: 1 }, 1, 1, 0.5).x).toBeCloseTo(1.75);
    const turned = toPlane('fractal', { ...view, turn: 90 }, 1, 1, 0.5);
    expect(turned.x).toBeCloseTo(1);
    expect(turned.y).toBeCloseTo(3.5);
  });
});

describe('buildRamp', () => {
  it('has flat bands without blending, and closes the loop with it', () => {
    const colors = [[0, 0, 0] as const, [200, 200, 200] as const];
    expect(new Set(buildRamp(colors, 0).map(String)).size).toBe(2);
    const smooth = buildRamp(colors, 1);
    const jumps = smooth.map((color, i) =>
      Math.abs(color[0] - (smooth[(i + 1) % smooth.length]?.[0] ?? 0)),
    );
    expect(Math.max(...jumps)).toBeLessThan(3);
  });
});

describe('patterns', () => {
  it('keeps the inside of the Mandelbrot set apart from its surroundings', () => {
    const paint = patternPainter('fractal', pattern, COLORS, 1, 1);
    const inside = paint(0.5, 0.5).join();
    expect(paint(0.49, 0.52).join()).toBe(inside);
    expect(paint(0.95, 0.05).join()).not.toBe(inside);
  });

  it.each(['flow', 'dunes', 'cells'] as const)('gives %s a new shape for each seed', (style) => {
    expect(sample(style, {}, 5)).toEqual(sample(style, {}, 5));
    expect(sample(style, {}, 5)).not.toEqual(sample(style, {}, 6));
  });

  it('paints something for points where a formula has no value', () => {
    for (const formula of ['1 / 0', 'sqrt(-1)', 'ln(0)', '10^999']) {
      expect(sample('formula', { formula }).every((color) => !color.includes('NaN'))).toBe(true);
    }
  });

  it('still shows something at the closest anyone can zoom', () => {
    for (const style of PATTERNS) {
      for (const fractal of FRACTALS) {
        const [scene] = Object.values(scenesOf(style, fractal)).slice(-1);
        const view = { turn: 0, x: 0, y: 0, ...scene, zoom: maxZoom(style, fractal) };
        expect(new Set(sample(style, { fractal, view })).size).toBeGreaterThan(1);
      }
    }
  });

  it('never starts a scene closer than anyone can zoom', () => {
    for (const style of PATTERNS) {
      for (const fractal of FRACTALS) {
        for (const scene of Object.values(scenesOf(style, fractal))) {
          expect(scene.zoom).toBeLessThanOrEqual(maxZoom(style, fractal));
        }
      }
    }
  });

  it('finds something to look at wherever it shuffles to', () => {
    const random = seeded(3);
    for (const style of PATTERNS) {
      for (const fractal of ['mandelbrot', 'julia', 'burningShip', 'newton'] as const) {
        for (let i = 0; i < 8; i++) {
          const start = { ...DEFAULT_SETTINGS, style, pattern: { ...pattern, fractal } };
          const next = shuffled(start, random);
          expect(new Set(sample(style, next.pattern, next.geometry.seed)).size).toBeGreaterThan(12);
        }
      }
    }
  });
});

describe('paintPixels', () => {
  it('fills every pixel', async () => {
    const pixels = await paintPixels(
      (u) => [u * 255, 1, 2],
      4,
      3,
      () => false,
    );
    expect(pixels).toHaveLength(48);
    expect([...(pixels ?? [])].filter((_, i) => i % 4 === 3)).toEqual(Array(12).fill(255));
  });

  it('stops early once its picture is no longer wanted', async () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 20));
    const paint = vi.fn(() => [0, 0, 0] as const);
    expect(await paintPixels(paint, 1, 50, () => true)).toBeNull();
    expect(paint).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });
});
