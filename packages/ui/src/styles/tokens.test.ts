import { describe, expect, it } from 'vitest';
import { THEMES, VISION_MODES } from '@colosseum/core/preferenceOptions';
import { palette } from '@colosseum/ui/styles/tokens';

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const combinations = THEMES.flatMap((theme) =>
  VISION_MODES.map((vision) => ({ theme, vision, colors: palette(theme, vision) })),
);

describe.each(combinations)('$theme theme, $vision vision', ({ colors }) => {
  const backgrounds = ['bg', 'surface', 'raised'] as const;

  it.each(['text', 'muted', 'accent', 'success', 'danger'] as const)(
    '%s is readable on every background (WCAG AA)',
    (name) => {
      for (const background of backgrounds) {
        expect(contrast(colors[name], colors[background])).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it('text on accent is readable', () => {
    expect(contrast(colors.onAccent, colors.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it('control edges stand out from every background', () => {
    for (const background of backgrounds) {
      expect(contrast(colors.border, colors[background])).toBeGreaterThanOrEqual(3);
    }
  });
});
