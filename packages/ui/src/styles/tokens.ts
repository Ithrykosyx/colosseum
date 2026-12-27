import type { Theme, VisionMode } from '@colosseum/core/preferenceOptions';

interface Palette {
  bg: string;
  surface: string;
  raised: string;
  text: string;
  muted: string;
  /** Edges that identify a control, so they need 3:1 contrast. */
  border: string;
  /** Decorative rules only. */
  line: string;
  accent: string;
  onAccent: string;
  success: string;
  danger: string;
}

type VisionOverride = Partial<Pick<Palette, 'accent' | 'onAccent' | 'success' | 'danger'>>;

const BASE: Record<Theme, Palette> = {
  dark: {
    bg: '#0b0d17',
    surface: '#151929',
    raised: '#1f2438',
    text: '#f4efe4',
    muted: '#b9b3a6',
    border: '#7a819e',
    line: '#2c3350',
    accent: '#e0b252',
    onAccent: '#1a1303',
    success: '#6fcf97',
    danger: '#ff8a80',
  },
  light: {
    bg: '#f3eee3',
    surface: '#fffdf8',
    raised: '#ffffff',
    text: '#1d1a14',
    muted: '#5d5648',
    border: '#7d7462',
    line: '#ddd4c1',
    accent: '#7a5200',
    onAccent: '#ffffff',
    success: '#1b6b3c',
    danger: '#b3261e',
  },
};

/**
 * Red/green confusion moves status onto the blue/orange axis. Blue/yellow confusion keeps red and
 * teal but drops gold. Without color, lightness is all that is left to use.
 */
const RED_GREEN: Record<Theme, VisionOverride> = {
  dark: { success: '#7cc4ff', danger: '#ff9d4d' },
  light: { success: '#00558c', danger: '#9a4300' },
};
const VISION: Record<Exclude<VisionMode, 'default'>, Record<Theme, VisionOverride>> = {
  protanopia: RED_GREEN,
  deuteranopia: RED_GREEN,
  tritanopia: {
    dark: { accent: '#e6dcc6', success: '#4fd6c8', danger: '#ff8078' },
    light: { accent: '#4a4436', success: '#00635a', danger: '#b3261e' },
  },
  achromatopsia: {
    dark: { accent: '#ffffff', onAccent: '#000000', success: '#cfcfcf', danger: '#ffffff' },
    light: { accent: '#1a1a1a', onAccent: '#ffffff', success: '#4d4d4d', danger: '#000000' },
  },
};

export function palette(theme: Theme, vision: VisionMode): Palette {
  return { ...BASE[theme], ...(vision === 'default' ? {} : VISION[vision][theme]) };
}

function declarations(values: Partial<Palette>): string {
  return Object.entries(values)
    .map(([name, value]) => `--${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${value}`)
    .join(';');
}

/** The whole palette as CSS custom properties, switched by the data attributes on <html>. */
export const TOKENS_CSS = [
  ...(['dark', 'light'] as const).map(
    (theme) => `[data-theme='${theme}']{color-scheme:${theme};${declarations(BASE[theme])}}`,
  ),
  ...Object.entries(VISION).flatMap(([vision, themes]) =>
    (['dark', 'light'] as const).map(
      (theme) => `[data-theme='${theme}'][data-vision='${vision}']{${declarations(themes[theme])}}`,
    ),
  ),
].join('\n');
