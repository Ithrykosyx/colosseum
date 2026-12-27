import type { Point } from '@/prometheus/engine/delaunay';
import type { Facet, Mesh } from '@/prometheus/engine/mesh';
import { clamp, layeredNoise, mix, smooth } from '@/prometheus/engine/noise';
import type { Picture } from '@/prometheus/engine/picture';

export const DIRECTIONS = ['horizontal', 'vertical', 'diag-down', 'diag-up'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export interface Stripe {
  /** #rrggbb */
  color: string;
  /** A relative width: 2, 1, 2 and 40, 20, 40 look the same. */
  percent: number;
}
export interface Flag {
  name: string;
  direction: Direction;
  stripes: Stripe[];
}

/** How a flag that is a picture is laid over an image of another shape. */
export const FITS = ['stretch', 'fill', 'turn'] as const;
export type Fit = (typeof FITS)[number];

/** Everything that colors the facets without moving them. The numbers run from 0 to 1 or 2. */
export interface Look {
  axis: 'x' | 'y';
  /** Only matters to pictures: stripes fit any shape. */
  fit: Fit;
  blend: number;
  contrast: number;
  colorVariation: number;
  edgeMixing: number;
  gradient: number;
  waviness: number;
}

export interface PaintedFacet {
  outline: readonly Point[];
  color: string;
}

export type Rgb = readonly [number, number, number];
interface Band {
  rgb: Rgb;
  end: number;
  middle: number;
}
/** Looks up a color from 0 to 1 across and down. */
type Cloth = (x: number, y: number, jitter: number) => Rgb;

const unit = (value: number) => clamp(value, 0, 1);
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

export function parseColor(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function fromStripes({ direction, stripes }: Flag, gradient: number): Cloth {
  const total = stripes.reduce((sum, { percent }) => sum + percent, 0) || 1;
  let start = 0;
  const bands = stripes.map(({ color, percent }) => {
    const width = percent / total;
    const band = { rgb: parseColor(color), end: start + width, middle: start + width / 2 };
    start += width;
    return band;
  });
  return (x, y, jitter) => {
    const at = along(direction, x, y);
    const edge = clamp(at + jitter, 0, 0.999999);
    const hard = (bands.find(({ end }) => edge < end) ?? bands.at(-1))?.rgb ?? [136, 136, 136];
    if (gradient <= 0 || bands.length < 2) return hard;
    return mixRgb(hard, blended(bands, unit(at + jitter * 0.5)) ?? hard, gradient);
  };
}

/** How far across the stripes a point lies, from 0 to 1. */
function along(direction: Direction, x: number, y: number): number {
  if (direction === 'vertical') return x;
  if (direction === 'diag-down') return (x + y) / 2;
  if (direction === 'diag-up') return (x + 1 - y) / 2;
  return y;
}

function blended(bands: readonly Band[], at: number): Rgb | undefined {
  let previous: Band | undefined;
  for (const band of bands) {
    if (at < band.middle) {
      if (!previous) return band.rgb;
      const gap = band.middle - previous.middle;
      if (gap <= 1e-9) return band.rgb;
      return mixRgb(previous.rgb, band.rgb, smooth(unit((at - previous.middle) / gap)));
    }
    previous = band;
  }
  return previous?.rgb;
}

/** `aspect` is the shape of the area to cover, as its width over its height. */
function fromPicture({ width, height, pixels }: Picture, fit: Fit, aspect: number): Cloth {
  const crop = fit === 'fill' ? aspect / (width / height) : 1;
  return (x, y, jitter) => {
    const [across, down] = fit === 'turn' ? [y, 1 - x] : [x, y];
    const u = 0.5 + (across + jitter - 0.5) * Math.min(crop, 1);
    const v = 0.5 + (down + jitter - 0.5) * Math.min(1 / crop, 1);
    const column = Math.floor(clamp(u, 0, 0.999999) * width);
    const at = (Math.floor(clamp(v, 0, 0.999999) * height) * width + column) * 4;
    return [pixels[at] ?? 0, pixels[at + 1] ?? 0, pixels[at + 2] ?? 0];
  };
}

function isVisible({ outline }: Facet, { width, height }: Mesh): boolean {
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  return (
    Math.max(...xs) >= 0 &&
    Math.min(...xs) <= width &&
    Math.max(...ys) >= 0 &&
    Math.min(...ys) <= height
  );
}

/** Colors a mesh from one flag, or from two that meet in the middle. */
export function paint(
  mesh: Mesh,
  look: Look,
  seed: number,
  first: Flag | Picture,
  second: Flag | Picture | null,
): PaintedFacet[] {
  const sideways = look.axis === 'x';
  const halved = second ? (sideways ? 0.5 : 2) : 1;
  const toCloth = (flag: Flag | Picture) =>
    'pixels' in flag
      ? fromPicture(flag, look.fit, (mesh.width / mesh.height) * halved)
      : fromStripes(flag, look.gradient);
  const clothA = toCloth(first);
  const clothB = second && toCloth(second);
  const waves = look.waviness * 0.15;
  const blendWidth = look.blend * 0.8;

  function baseColor({ center, jitter }: Facet): Rgb {
    const ox = center.x / mesh.width;
    const oy = center.y / mesh.height;
    const wave = (dx: number, dy: number, layer: number) =>
      waves > 0 ? (layeredNoise(ox * 2.3 + dx, oy * 2.3 + dy, seed + layer) - 0.5) * 2 * waves : 0;
    const x = ox + wave(5.1, 9.7, 0);
    const y = oy + wave(31.7, 2.9, 101);
    const edge = jitter.edge * look.edgeMixing * 0.12;
    if (!clothB) return clothA(unit(x), unit(y), edge);

    const across = (sideways ? x : y) + jitter.split * (blendWidth * 0.3 + look.edgeMixing * 0.03);
    const towardsB =
      blendWidth > 0.001
        ? smooth(unit((across - (0.5 - blendWidth / 2)) / blendWidth))
        : Number(across >= 0.5);
    const half = (cloth: Cloth, offset: number) =>
      sideways
        ? cloth(unit(x * 2 - offset), unit(y), edge)
        : cloth(unit(x), unit(y * 2 - offset), edge);
    return mixRgb(half(clothA, 0), half(clothB, 1), towardsB);
  }

  return shade(mesh, look, baseColor);
}

/** Gives each facet its color, then lights it. */
export function shade(mesh: Mesh, look: Look, baseColor: (facet: Facet) => Rgb): PaintedFacet[] {
  return mesh.facets
    .filter((facet) => isVisible(facet, mesh))
    .map((facet) => {
      const light = clamp(
        facet.light * 0.27 * look.contrast + facet.jitter.color * look.colorVariation * 0.3,
        -0.85,
        0.85,
      );
      const target = light > 0 ? 255 : 0;
      const channels = baseColor(facet).map((v) => Math.round(mix(v, target, Math.abs(light))));
      return { outline: facet.outline, color: `rgb(${channels.join(',')})` };
    });
}

export function draw(
  context: CanvasRenderingContext2D,
  { width, height }: Mesh,
  facets: readonly PaintedFacet[],
): void {
  context.clearRect(0, 0, width, height);
  context.lineJoin = 'round';
  // A thin outline in the same color hides the seams that anti-aliasing would leave.
  context.lineWidth = Math.max(1, Math.min(width, height) / 900);
  for (const { outline, color } of facets) {
    context.fillStyle = color;
    context.strokeStyle = color;
    context.beginPath();
    for (const { x, y } of outline) context.lineTo(x, y);
    context.closePath();
    context.fill();
    context.stroke();
  }
}
