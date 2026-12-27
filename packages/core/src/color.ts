/** Hue in degrees; saturation and value from 0 to 1. */
export interface Hsv {
  h: number;
  s: number;
  v: number;
}

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
/** The brackets are optional for three plain numbers, which are taken as RGB. */
const PARTS = /^(?:(rgb|hsl)a?\s*\(([^()]+)\)|([\d.%\s,]+))$/i;
const NUMBER = /^([+-]?(?:\d+\.?\d*|\.\d+))(%|deg)?$/i;

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

function toHex(channels: readonly number[]): string {
  const digits = channels.map((each) => Math.round(clamp(each, 255)).toString(16).padStart(2, '0'));
  return `#${digits.join('')}`;
}

function fromHsl(hue: number, saturation: number, lightness: number): string {
  const reach = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    return (lightness - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255;
  };
  return toHex([channel(0), channel(8), channel(4)]);
}

/** Reads hex, RGB or HSL as people write them. Always #rrggbb, or null if it is none of these. */
export function readColor(text: string): string | null {
  const trimmed = text.trim();
  const digits = HEX.exec(trimmed)?.[1];
  if (digits)
    return `#${digits.length === 3 ? digits.replace(/./g, '$&$&') : digits}`.toLowerCase();

  const [, kind, inside, bare] = PARTS.exec(trimmed) ?? [];
  const parts = (inside ?? bare ?? '')
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map((part) => NUMBER.exec(part));
  const [a, b, c] = parts;
  // A fourth is how see-through it is, which nothing here can be.
  if (!a || !b || !c || parts.length > (inside ? 4 : 3) || parts.includes(null)) return null;

  if (kind?.toLowerCase() === 'hsl') {
    const hue = ((Number(a[1]) % 360) + 360) % 360;
    return fromHsl(hue, clamp(Number(b[1]), 100) / 100, clamp(Number(c[1]), 100) / 100);
  }
  return toHex([a, b, c].map((each) => (Number(each[1]) * (each[2] === '%' ? 255 : 100)) / 100));
}

/** `hex` must be #rrggbb. */
export function hexToHsv(hex: string): Hsv {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const v = Math.max(r, g, b);
  const range = v - Math.min(r, g, b);
  let h = 0;
  if (range > 0) {
    if (v === r) h = ((g - b) / range) % 6;
    else if (v === g) h = (b - r) / range + 2;
    else h = (r - g) / range + 4;
  }
  return { h: (h * 60 + 360) % 360, s: v === 0 ? 0 : range / v, v };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const channel = (offset: number) => {
    const k = (offset + h / 60) % 6;
    return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return toHex([channel(5), channel(3), channel(1)]);
}
