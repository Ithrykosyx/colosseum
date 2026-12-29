import { describe, expect, it } from 'vitest';
import { compare, fingerprint, flatten } from '@/scripts/i18n';

describe('flatten', () => {
  it('joins nested keys with dots', () => {
    expect(flatten({ a: { b: 'x', c: { d: 'y' } } })).toEqual({ 'a.b': 'x', 'a.c.d': 'y' });
  });
});

describe('compare', () => {
  it('accepts a translation that reorders its placeholders', () => {
    expect(compare({ a: '{x} of {y}' }, { a: '{y} / {x}' })).toEqual([]);
  });

  it('compares what a plural counts, not the words in its branches', () => {
    const source = { a: '{n, plural, one {# try is left} other {# tries are left}}' };
    expect(compare(source, { a: '{n, plural, other {あと#回です}}' })).toEqual([]);
    expect(compare(source, { a: '{m, plural, one {queda #} other {quedan #}}' })).toEqual([
      'placeholders differ: a',
    ]);
  });

  it('accepts fewer branches that repeat a placeholder', () => {
    const source = { a: '{n, plural, one {{who} plays} other {{who} play}}' };
    expect(compare(source, { a: '{n, plural, other {{who}の手番}}' })).toEqual([]);
    expect(compare(source, { a: '{n, plural, other {手番}}' })).toEqual(['placeholders differ: a']);
  });

  it('reports missing, blank, renamed and leftover strings', () => {
    const source = { gone: 'a', blank: 'b', renamed: 'Hi {name}' };
    const translation = { blank: ' ', renamed: 'Hola {nombre}', extra: 'c' };
    expect(compare(source, translation)).toEqual([
      'missing: gone',
      'missing: blank',
      'placeholders differ: renamed',
      'not in en.json: extra',
    ]);
  });
});

describe('fingerprint', () => {
  it('changes only the line of the string that changed', () => {
    const before = fingerprint({ a: 'one', b: 'two' });
    const after = fingerprint({ b: 'three', a: 'one' });
    expect(after[0]).toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
  });
});
