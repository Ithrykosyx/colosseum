import { describe, expect, it } from 'vitest';
import { VISION_MODES } from '@colosseum/core/preferenceOptions';
import { SCAN_PALETTES, SOUND_PALETTES, TINTS, tintAt, type Rgb } from '@/erebus/game/palette';

const apart = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe.each(VISION_MODES)('the colors of %s', (mode) => {
  const { tints, item } = SCAN_PALETTES[mode];

  it('keep every scanner color apart from the others and from what can be picked up', () => {
    const all = [...tints, item];
    all.forEach((color, index) => {
      for (const other of all.slice(index + 1)) expect(apart(color, other)).toBeGreaterThan(0.1);
    });
  });

  it.runIf(mode !== 'achromatopsia')('keep the scanner away from a presence and the player', () => {
    const { alien, loud } = SOUND_PALETTES[mode];
    for (const tint of tints) {
      for (const taken of [...alien, loud]) expect(apart(tint, taken)).toBeGreaterThan(0.25);
    }
  });
});

it('blends one tint into the next, and the last into the first', () => {
  const palette = SCAN_PALETTES.default;
  expect(tintAt(palette, 1)).toEqual([...palette.tints[1]]);
  const between = tintAt(palette, TINTS - 0.5);
  between.forEach((channel, index) => {
    const ends = [palette.tints[TINTS - 1]?.[index] ?? 0, palette.tints[0][index] ?? 0];
    expect(channel).toBeCloseTo(((ends[0] ?? 0) + (ends[1] ?? 0)) / 2);
  });
});
