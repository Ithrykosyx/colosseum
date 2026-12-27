import type { Rgb } from '@/prometheus/engine/paint';

/** A small image to take colors from. */
export interface Picture {
  width: number;
  height: number;
  /** Red, green, blue and alpha for every pixel, row by row. */
  pixels: Uint8ClampedArray;
}

const MAX_COLORS = 6;
const SMALLEST_SHARE = 0.012;
/** Colors closer than this are one color, seen through soft edges. */
const SAME = 60;

const toHex = (rgb: Rgb) =>
  `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;

/** The main colors of a picture, the most common first. */
export function mainColors({ pixels }: Picture): string[] {
  const counts = new Map<number, number>();
  for (let i = 0; i < pixels.length; i += 4) {
    if ((pixels[i + 3] ?? 0) < 128) continue;
    const key = ((pixels[i] ?? 0) << 16) | ((pixels[i + 1] ?? 0) << 8) | (pixels[i + 2] ?? 0);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const found: { rgb: Rgb; count: number }[] = [];
  for (const [key, count] of [...counts].sort((a, b) => b[1] - a[1])) {
    const rgb: Rgb = [(key >> 16) & 255, (key >> 8) & 255, key & 255];
    const same = found.find(
      (each) => Math.hypot(each.rgb[0] - rgb[0], each.rgb[1] - rgb[1], each.rgb[2] - rgb[2]) < SAME,
    );
    if (same) same.count += count;
    else found.push({ rgb, count });
  }
  return found
    .filter(({ count }) => count >= total * SMALLEST_SHARE)
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_COLORS)
    .map(({ rgb }) => toHex(rgb));
}
