import type { Block, Shape, Vec } from '@/vulcan/engine/blocks';

export type Turn = readonly [x: number, y: number, z: number, w: number];
type Point = readonly [x: number, y: number];

/** How many flat sides stand in for a round one. With more, a narrow foot rocks from one to the next. */
const SIDES = 8;

export const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const plus = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scaled = ([x, y, z]: Vec, by: number): Vec => [x * by, y * by, z * by];
export const lengthOf = (way: Vec) => Math.hypot(...way);

export const turnOf = (degrees: number): Turn => {
  const half = (degrees * Math.PI) / 360;
  return [0, Math.sin(half), 0, Math.cos(half)];
};

/** Turns a direction, or turns it back. */
export function rotate([x, y, z]: Vec, [a, b, c, w]: Turn, back = false): Vec {
  const [i, j, k] = back ? [-a, -b, -c] : [a, b, c];
  const [tx, ty, tz] = [2 * (j * z - k * y), 2 * (k * x - i * z), 2 * (i * y - j * x)];
  return [x + w * tx + j * tz - k * ty, y + w * ty + k * tx - i * tz, z + w * tz + i * ty - j * tx];
}

/** The half of the space a block takes up along each axis. */
export function reachOf({ size: [w, h, d], turn }: Block): Vec {
  const angle = (turn * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  return [(w * cos + d * sin) / 2, h / 2, (w * sin + d * cos) / 2];
}

/** The middle of where two blocks touch, or null if they do not. */
export function meeting(a: Block, b: Block): Vec | null {
  const [reachA, reachB] = [reachOf(a), reachOf(b)];
  const middle = [0, 0, 0] as [number, number, number];
  let apart = 0;
  for (const axis of [0, 1, 2] as const) {
    const low = Math.max(a.at[axis] - reachA[axis], b.at[axis] - reachB[axis]);
    const high = Math.min(a.at[axis] + reachA[axis], b.at[axis] + reachB[axis]);
    if (high - low < -0.03) return null;
    // Sharing only an edge is not touching.
    if (high - low < 0.06) apart++;
    middle[axis] = (low + high) / 2;
  }
  return apart > 1 ? null : middle;
}

/** One half of an arch, as shares of its size: its foot, and the slope the keystone rests on. */
export const HAUNCH = { foot: 0.4, slope: 0.12, seat: 0.45 };
/** How much narrower a keystone is below than above. */
export const KEY_FOOT = 0.6;

/** The outside of what is made on a potter's wheel, from its foot up, as shares of its size. */
export const TURNED = {
  vase: [
    [0.24, -0.5],
    [0.27, -0.44],
    [0.46, -0.1],
    [0.5, 0.1],
    [0.42, 0.27],
    [0.24, 0.35],
    [0.24, 0.42],
    [0.3, 0.45],
    [0.28, 0.5],
  ],
  brazier: [
    [0.42, -0.5],
    [0.42, -0.42],
    [0.14, -0.3],
    [0.14, -0.1],
    [0.5, 0.18],
    [0.5, 0.3],
  ],
} as const satisfies Partial<Record<Shape, readonly Point[]>>;

/** What a turned shape is made of, cut wherever it narrows inward, with each part's share of it. */
export function turnedParts(shape: keyof typeof TURNED, [w, h, d]: Vec) {
  const parts: Point[][] = [];
  for (const point of TURNED[shape]) {
    const part = parts.at(-1);
    const [before, last] = part?.slice(-2) ?? [];
    if (!part) parts.push([point]);
    else if (
      before &&
      last &&
      (last[0] - before[0]) * (point[1] - last[1]) < (last[1] - before[1]) * (point[0] - last[0])
    ) {
      parts.push([last, point]);
    } else part.push(point);
  }
  const volumes = parts.map((part) =>
    part.slice(1).reduce((sum, [x, y], i) => {
      const [was, from] = part[i] ?? [x, y];
      return sum + (y - from) * (x * x + x * was + was * was);
    }, 0),
  );
  const whole = volumes.reduce((sum, each) => sum + each, 0);
  return parts.map((part, i) => ({
    share: (volumes[i] ?? 0) / whole,
    corners: new Float32Array(
      part.flatMap(([x, y]) =>
        Array.from({ length: SIDES }, (_, side) => {
          const around = (side / SIDES) * Math.PI * 2;
          return [Math.cos(around) * x * w, y * h, Math.sin(around) * x * d];
        }).flat(),
      ),
    ),
  }));
}

/** What is seen of a shape from the front, if it is the same all the way through. */
export function profileOf(shape: Shape, [w, h]: Vec): Point[] | null {
  const [x, y] = [w / 2, h / 2];
  switch (shape) {
    case 'wedge':
      return [
        [-x, -y],
        [x, -y],
        [0, y],
      ];
    case 'haunch':
      return [
        [-x, -y],
        [-x + w * HAUNCH.foot, -y],
        [x, y - h * HAUNCH.seat],
        [x - w * HAUNCH.slope, y],
        [-x, y],
      ];
    case 'key':
      return [
        [-x * KEY_FOOT, -y],
        [x * KEY_FOOT, -y],
        [x, y],
        [-x, y],
      ];
    default:
      return null;
  }
}

/** The corners of what the physics engine takes a shape for, or null for a box or a drum. */
export function cornersOf(shape: Shape, size: Vec): Float32Array | null {
  const [w, h, d] = size;
  if (shape === 'dome') {
    const points: number[] = [];
    for (let ring = 0; ring < 4; ring++) {
      const up = (ring / 4) * (Math.PI / 2);
      for (let i = 0; i < 14; i++) {
        const around = (i / 14) * Math.PI * 2;
        points.push(
          (Math.cos(around) * Math.cos(up) * w) / 2,
          Math.sin(up) * h - h / 2,
          (Math.sin(around) * Math.cos(up) * d) / 2,
        );
      }
    }
    return new Float32Array([...points, 0, h / 2, 0]);
  }
  const profile = profileOf(shape, size);
  return (
    profile &&
    new Float32Array([-d / 2, d / 2].flatMap((z) => profile.flatMap(([x, y]) => [x, y, z])))
  );
}

/** The share of a box of the same size that a shape fills. */
export function shareOf(shape: Shape): number {
  switch (shape) {
    case 'box':
      return 1;
    // What is turned counts as the drum around it, which is what its weight and its blast go by.
    case 'drum':
    case 'vase':
    case 'brazier':
      return Math.PI / 4;
    case 'dome':
      return Math.PI / 6;
    default: {
      const profile = profileOf(shape, [1, 1, 1]) ?? [];
      const twice = profile.reduce((sum, [x, y], i) => {
        const [nextX, nextY] = profile[(i + 1) % profile.length] ?? [0, 0];
        return sum + x * nextY - nextX * y;
      }, 0);
      return Math.abs(twice) / 2;
    }
  }
}
