import { describe, expect, it } from 'vitest';
import { hexToHsv, hsvToHex, readColor } from '@colosseum/core/color';

describe('readColor', () => {
  it.each([
    ['#E0B252', '#e0b252'],
    ['e0b252', '#e0b252'],
    ['#abc', '#aabbcc'],
    ['rgb(224, 178, 82)', '#e0b252'],
    ['rgb(224 178 82 / 50%)', '#e0b252'],
    ['224, 178, 82', '#e0b252'],
    ['rgb(100%, 0%, 50%)', '#ff0080'],
    ['rgb(300, -5, 0)', '#ff0000'],
    ['hsl(120, 100%, 25%)', '#008000'],
    ['hsl(-240deg 100% 25%)', '#008000'],
    ['HSLA(0 0% 100% / 1)', '#ffffff'],
  ])('reads %s', (text, hex) => {
    expect(readColor(text)).toBe(hex);
  });

  it.each([
    '',
    '#12345',
    'red',
    'rgb(1, 2)',
    'rgb(1, 2, 3, 4, 5)',
    '1 2 3 4',
    'hsl(a, b, c)',
    '1.2.3 4 5',
  ])('refuses %j', (text) => {
    expect(readColor(text)).toBeNull();
  });
});

it('comes back from hue, saturation and value unchanged', () => {
  for (const hex of [
    '#000000',
    '#ffffff',
    '#808080',
    '#ff0000',
    '#00ff00',
    '#0000ff',
    '#e0b252',
    '#921c12',
    '#0b0d17',
  ]) {
    expect(hsvToHex(hexToHsv(hex))).toBe(hex);
  }
  expect(hexToHsv('#0000ff')).toEqual({ h: 240, s: 1, v: 1 });
});
