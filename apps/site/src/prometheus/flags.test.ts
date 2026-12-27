import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteCookie, readCookie } from '@colosseum/core/cookies';
import type { Flag } from '@/prometheus/engine/paint';
import {
  deleteOwnFlag,
  flagGradient,
  flagSchema,
  packStripes,
  saveOwnFlag,
  toLibrary,
  unpackStripes,
} from '@/prometheus/flags';
import { fileName } from '@/prometheus/settings';

const flag = (name: string, color = '#d60270'): Flag => ({
  name,
  direction: 'vertical',
  stripes: [
    { color, percent: 33.33 },
    { color: '#0038a8', percent: 0 },
  ],
});

afterEach(() => {
  vi.restoreAllMocks();
  deleteCookie('prometheus.flags', { shared: false });
});

describe('a set of colors to be saved', () => {
  it('is tidied', () => {
    const pasted = {
      ...flag(' Mine '),
      id: 'x',
      stripes: [{ color: '#ABCDEF', percent: 1.23456 }],
    };
    expect(flagSchema.parse(pasted)).toEqual({
      name: 'Mine',
      direction: 'vertical',
      stripes: [{ color: '#abcdef', percent: 1.23 }],
    });
  });

  it.each([
    ['no name', { name: ' ' }],
    ['half an emoji', { name: '\ud83d' }],
    ['an unknown direction', { direction: 'sideways' }],
    ['no stripes', { stripes: [] }],
    ['a color that could carry CSS', { stripes: [{ color: 'red;}', percent: 1 }] }],
    ['a negative width', { stripes: [{ color: '#000000', percent: -1 }] }],
    ['no visible stripe', { stripes: [{ color: '#000000', percent: 0.001 }] }],
    ['too many stripes', { stripes: Array(17).fill({ color: '#000000', percent: 1 }) }],
  ])('is refused with %s', (_, patch) => {
    expect(flagSchema.safeParse({ ...flag('Mine'), ...patch }).success).toBe(false);
  });
});

describe('saved flags', () => {
  it('survive packing', () => {
    const { stripes } = flag('Mine');
    expect(unpackStripes(packStripes(stripes))).toEqual(stripes);
  });

  it('keep names in other alphabets apart, and replace a flag of the same name', () => {
    saveOwnFlag(flag('空'));
    saveOwnFlag(flag('海'));
    saveOwnFlag(flag('空', '#123456'));
    const saved = readCookie('prometheus.flags');
    expect(saved?.match(/"name"/g)).toHaveLength(2);
    expect(saved).toContain('123456');
    deleteOwnFlag('海');
    expect(readCookie('prometheus.flags')).not.toContain('海');
  });

  it('are left as they were when the browser refuses another', () => {
    saveOwnFlag(flag('First'));
    const before = readCookie('prometheus.flags');
    vi.spyOn(document, 'cookie', 'set').mockImplementation(() => undefined);
    expect(saveOwnFlag(flag('Second'))).toBe(false);
    expect(readCookie('prometheus.flags')).toBe(before);
  });

  it('never replace a built-in flag of the same name', () => {
    const library = toLibrary(
      [flag('rainbow')],
      (id) => id,
      new Map([['rainbow', 'Rainbow']]),
      'en',
    );
    expect(library.get('rainbow')).toMatchObject({ stripes: { length: 6 } });
    expect(library.get('own:rainbow')).toEqual(flag('rainbow'));
    expect(library.get('country:rainbow')).toEqual({ name: 'Rainbow', country: 'rainbow' });
  });
});

it('lists one’s own first, and the rest together in the order of the language', () => {
  const countries = new Map([
    ['ax', 'Åland'],
    ['zm', 'Zambia'],
  ]);
  const names = [...toLibrary([flag('Zebra')], (id) => id, countries, 'sv').values()].map(
    ({ name }) => name,
  );
  expect(names[0]).toBe('Zebra');
  // Å comes after Z in Swedish.
  expect(names.slice(-2)).toEqual(['Zambia', 'Åland']);
  expect(names.indexOf('rainbow')).toBeLessThan(names.indexOf('Zambia'));
});

it('shows relative widths in a swatch', () => {
  const stripes = [
    { color: '#111111', percent: 1 },
    { color: '#222222', percent: 3 },
  ];
  expect(flagGradient({ name: '', direction: 'vertical', stripes })).toBe(
    'linear-gradient(to right, #111111 0.00% 25.00%, #222222 25.00% 100.00%)',
  );
});

it('names files safely in any language', () => {
  expect(fileName(['Gay men (MLM)', 'グレー'], 'facets', 7, 'png')).toBe(
    'gay-men-mlm-グレー-facets-7.png',
  );
  expect(fileName(['../!'], 'flow', 7, 'jpeg')).toBe('flow-7.jpg');
});
