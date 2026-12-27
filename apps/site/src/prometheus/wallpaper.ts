import type { Mesh } from '@/prometheus/engine/mesh';
import { draw, paint, shade, type Flag, type PaintedFacet } from '@/prometheus/engine/paint';
import { paintPixels, patternPainter, type Painter } from '@/prometheus/engine/pattern';
import type { Picture } from '@/prometheus/engine/picture';
import { colorsOf } from '@/prometheus/flags';
import type { Settings } from '@/prometheus/settings';

export type Wallpaper =
  { mesh: Mesh; facets: PaintedFacet[] } | { painter: Painter; width: number; height: number };

/** A pattern of one color would be blank, so it is given the dark to stand out from. */
const DARK = '#101018';

/** Enough pixels to judge a pattern by, few enough to keep up with a slider. */
export const PREVIEW_PIXELS = 700_000;

/** Decides everything about an image, short of drawing it. `mesh` is null when nothing is cut. */
export function compose(
  { style, look, geometry, pattern }: Settings,
  mesh: Mesh | null,
  first: Flag | Picture,
  second: Flag | Picture | null,
): Wallpaper {
  const { width, height, seed } = geometry;
  if (style === 'facets') {
    return mesh
      ? { mesh, facets: paint(mesh, look, seed, first, second) }
      : { mesh: { width, height, facets: [] }, facets: [] };
  }
  const colors = [first, ...(second ? [second] : [])].flatMap(colorsOf);
  if (new Set(colors).size < 2) colors.push(DARK);
  const painter = patternPainter(style, pattern, colors, width / height, seed);
  if (!mesh) return { painter, width, height };
  const facets = shade(mesh, look, ({ center }) => painter(center.x / width, center.y / height));
  return { mesh, facets };
}

function resize(canvas: HTMLCanvasElement, width: number, height: number): void {
  // Assigning a size clears the canvas, so only do it when the size changes.
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

/**
 * Draws onto a canvas, at no more than `limit` pixels where that saves time. A rough version comes
 * first when there is a limit. Resolves to false if it was stopped, or could not be drawn.
 */
export async function render(
  canvas: HTMLCanvasElement,
  wallpaper: Wallpaper,
  limit: number,
  isStale: () => boolean,
): Promise<boolean> {
  const context = canvas.getContext('2d');
  if (!context) return false;
  if ('mesh' in wallpaper) {
    resize(canvas, wallpaper.mesh.width, wallpaper.mesh.height);
    draw(context, wallpaper.mesh, wallpaper.facets);
    return true;
  }
  const { painter, width, height } = wallpaper;
  const scale = Math.min(1, Math.sqrt(limit / (width * height)));
  for (const quality of limit === Infinity ? [1] : [scale / 5, scale]) {
    const [columns, rows] = [Math.round(width * quality), Math.round(height * quality)];
    const pixels = await paintPixels(painter, columns, rows, isStale);
    if (!pixels) return false;
    resize(canvas, columns, rows);
    context.putImageData(new ImageData(pixels, columns, rows), 0, 0);
  }
  return true;
}
