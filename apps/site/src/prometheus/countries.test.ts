import countries from 'flag-icons/country.json';
import { describe, expect, it } from 'vitest';
import { COUNTRY_CODES, countryNames } from '@/prometheus/countries';
import { buildMesh } from '@/prometheus/engine/mesh';
import { paint, type Fit } from '@/prometheus/engine/paint';
import { mainColors, type Picture } from '@/prometheus/engine/picture';
import { DEFAULT_SETTINGS } from '@/prometheus/settings';

/** Left half red, right half blue, except for a thin green line at the bottom. */
const TWO_HALVES: Picture = (() => {
  const [width, height] = [40, 30];
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const color =
      i >= width * (height - 1) ? [0, 255, 0] : i % width < 20 ? [255, 0, 0] : [0, 0, 255];
    pixels.set([...color, 255], i * 4);
  }
  return { width, height, pixels };
})();

describe('countries', () => {
  it('has a flag for every country there is, and no other', () => {
    const known = new Set(countries.map(({ code }) => code));
    expect(countries.filter(({ iso, code }) => iso && !COUNTRY_CODES.includes(code))).toEqual([]);
    expect(COUNTRY_CODES.filter((code) => !known.has(code))).toEqual([]);
    expect(new Set(COUNTRY_CODES).size).toBe(COUNTRY_CODES.length);
  });

  it('names them in the language of the page', () => {
    const names = countryNames('sv', () => 'Skottland');
    expect(names.get('de')).toBe('Tyskland');
    expect(names.get('gb-sct')).toBe('Skottland');
  });
});

describe('a flag that is a picture', () => {
  it('lends its main colors, and ignores slivers', () => {
    const colors = mainColors(TWO_HALVES);
    expect(new Set(colors)).toEqual(new Set(['#ff0000', '#0000ff', '#00ff00']));
    const sliver = { ...TWO_HALVES, pixels: TWO_HALVES.pixels.slice() };
    sliver.pixels.set([255, 255, 0, 255], 0);
    // The two halves are as large as each other, so either may come first.
    expect(new Set(mainColors(sliver))).toEqual(new Set(colors));
  });

  it.each<[Fit, string, string]>([
    ['stretch', 'red', 'red'],
    ['turn', 'red', 'blue'],
  ])('is laid out by %s', (fit, top, bottom) => {
    const { geometry, look } = DEFAULT_SETTINGS;
    const plain = { ...look, fit, contrast: 0, colorVariation: 0, edgeMixing: 0, waviness: 0 };
    const facets = paint(buildMesh(geometry), plain, 1, TWO_HALVES, null);
    const colorNear = (u: number, v: number) => {
      const [x, y] = [u * geometry.width, v * geometry.height];
      const nearest = facets.toSorted((a, b) => {
        const away = ({ outline }: (typeof facets)[number]) =>
          Math.min(...outline.map((p) => Math.hypot(p.x - x, p.y - y)));
        return away(a) - away(b);
      })[0]?.color;
      return nearest === 'rgb(255,0,0)' ? 'red' : nearest === 'rgb(0,0,255)' ? 'blue' : nearest;
    };
    expect(colorNear(0.15, 0.15)).toBe(top);
    expect(colorNear(0.15, 0.8)).toBe(bottom);
  });
});
