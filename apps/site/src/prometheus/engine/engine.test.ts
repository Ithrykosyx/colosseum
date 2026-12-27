import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Point } from '@/prometheus/engine/delaunay';
import { buildMesh, type Facet, type Geometry } from '@/prometheus/engine/mesh';
import { paint, type Flag, type Look } from '@/prometheus/engine/paint';
import { DEFAULT_SETTINGS } from '@/prometheus/settings';

const { geometry, look } = DEFAULT_SETTINGS;
const equal = (...colors: string[]) => colors.map((color) => ({ color, percent: 25 }));
const FOUR: Flag = {
  name: 'four',
  direction: 'horizontal',
  stripes: equal('#921c12', '#ffffff', '#636363', '#000000'),
};
const THREE: Flag = {
  name: 'three',
  direction: 'diag-up',
  stripes: [
    { color: '#d60270', percent: 40 },
    { color: '#9b4f96', percent: 20 },
    { color: '#0038a8', percent: 40 },
  ],
};

function fingerprint(g: Partial<Geometry>, l: Partial<Look>, first: Flag, second: Flag | null) {
  const full = { ...geometry, ...g };
  const text = paint(buildMesh(full), { ...look, ...l }, full.seed, first, second)
    .map(
      ({ color, outline }) =>
        color + outline.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '),
    )
    .join('\n');
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

/** Fingerprints of the original Facet Flags engine, so a seed keeps giving the image it always did. */
describe('the same seed and settings give the same image', () => {
  const only = (shape: string) => ({ tri: shape === 'tri', pent: shape === 'pent', hept: false });
  it.each<[string, Partial<Geometry>, Partial<Look>, Flag, Flag | null, string]>([
    ['two flags', {}, {}, FOUR, THREE, '8ad4862371538c57'],
    ['one flag', { seed: 9 }, {}, FOUR, null, '426a2a0ebc9ffc0c'],
    [
      'triangles split top to bottom',
      { shapes: only('tri') },
      { axis: 'y' },
      { ...THREE, direction: 'vertical' },
      { ...THREE, direction: 'diag-down' },
      '96667078c80f6959',
    ],
    [
      'overlapping pentagons',
      { shapes: only('pent'), seed: 77 },
      {},
      { ...THREE, direction: 'diag-down' },
      null,
      '61b6d8a5da02c8cd',
    ],
  ])('%s', (_, g, l, first, second, expected) => {
    expect(fingerprint(g, l, first, second)).toBe(expected);
  });
});

function covers({ outline }: Facet, { x, y }: Point): boolean {
  const turns = outline.map((from, i) => {
    const to = outline[(i + 1) % outline.length] ?? from;
    return (to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x);
  });
  return turns.every((turn) => turn >= -1) || turns.every((turn) => turn <= 1);
}

describe('buildMesh', () => {
  it.each([
    [6000, 256],
    [256, 6000],
    [1080, 1080],
  ])('leaves no part of a %i by %i image bare', (width, height) => {
    const shapes = { tri: true, pent: false, hept: false };
    const { facets } = buildMesh({ ...geometry, width, height, detail: 10, shapes });
    for (let i = 0; i <= 200; i++) {
      const point = { x: (width * i) / 200, y: (height * (i % 7)) / 6 };
      expect(
        facets.some((facet) => covers(facet, point)),
        JSON.stringify(point),
      ).toBe(true);
    }
  });

  it('draws only the shapes that are switched on', () => {
    const { facets } = buildMesh({ ...geometry, shapes: { tri: false, pent: true, hept: false } });
    expect(new Set(facets.map(({ outline }) => outline.length))).toEqual(new Set([5]));
  });
});
