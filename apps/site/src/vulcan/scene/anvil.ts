import { BufferGeometry, Float32BufferAttribute, MathUtils } from 'three';
import type { Vec } from '@/vulcan/engine/blocks';
import { nth } from '@/vulcan/engine/lists';

/** A cut through something: its middle, half its size each way, and how square its corners are. */
interface Cut {
  /** How far along this is. */
  at: number;
  middle: number;
  wide: number;
  high: number;
  square: number;
}

const AROUND = 72;
/** How many meters the picture of the metal covers. */
const PICTURE = 1.6;

/** One skin over all cuts, closed at both ends. `place` says where a point of a cut is. */
function skin(cuts: readonly Cut[], place: (at: number, u: number, v: number) => Vec) {
  const [points, uv, shades, faces] = [[], [], [], []] as [number[], number[], number[], number[]];
  const add = (point: Vec, u: number, v: number) => {
    points.push(...point);
    uv.push(u / PICTURE, v / PICTURE);
    // The face is polished by use, and the rest is as dark as it left the forge.
    const shade = 0.62 + 0.5 * MathUtils.smoothstep(point[1], -0.07, -0.02);
    shades.push(shade, shade, shade);
    return points.length / 3 - 1;
  };
  let run = 0;
  const rings = cuts.map(({ at, middle, wide, high, square }, index) => {
    // Along the surface and not straight ahead, or the picture would be drawn out on a slope.
    const { at: from, wide: was } = nth(cuts, Math.max(0, index - 1));
    run += Math.hypot(at - from, wide - was);
    const far = run;
    let along = 0;
    let last: Vec | null = null;
    return Array.from({ length: AROUND + 1 }, (_, i) => {
      // From below, where the ends of the picture meet out of sight.
      const angle = (i / AROUND) * Math.PI * 2 - Math.PI / 2;
      const bent = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / square);
      const point = place(at, wide * bent(Math.cos(angle)), middle + high * bent(Math.sin(angle)));
      if (last) along += Math.hypot(...point.map((each, axis) => each - nth(last ?? point, axis)));
      last = point;
      return { point, id: add(point, far, along) };
    });
  });
  rings.slice(1).forEach((ring, i) => {
    const before = nth(rings, i);
    for (let j = 0; j < AROUND; j++) {
      const [a, b] = [nth(before, j).id, nth(before, j + 1).id];
      const [c, d] = [nth(ring, j).id, nth(ring, j + 1).id];
      faces.push(a, c, b, b, c, d);
    }
  });
  for (const [index, isEnd] of [
    [0, false],
    [cuts.length - 1, true],
  ] as const) {
    const { at, middle } = nth(cuts, index);
    const center = add(place(at, 0, middle), 0, 0);
    const edge = nth(rings, index).map(({ point: p }) => add(p, p[1], p[2]));
    for (let j = 0; j < AROUND; j++) {
      const [a, b] = [nth(edge, j), nth(edge, j + 1)];
      faces.push(center, ...(isEnd ? [b, a] : [a, b]));
    }
  }
  const made = new BufferGeometry();
  made.setAttribute('position', new Float32BufferAttribute(points, 3));
  made.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  made.setAttribute('color', new Float32BufferAttribute(shades, 3));
  made.setIndex(faces);
  made.computeVertexNormals();
  return made;
}

const cut = (at: number, top: number, bottom: number, wide: number, square: number): Cut => ({
  at,
  middle: (top + bottom) / 2,
  wide,
  high: (top - bottom) / 2,
  square,
});

const HORN = { from: 1.06, to: 2.08 };

/** The heel, the face, the step down from it and the horn, all out of one piece. */
export const anvilBody = () =>
  skin(
    [
      cut(-1.16, -0.02, -0.22, 0.44, 14),
      cut(-1.13, 0, -0.25, 0.48, 14),
      cut(-1.08, 0, -0.27, 0.49, 14),
      cut(-0.86, 0, -0.33, 0.5, 14),
      cut(-0.6, 0, -0.42, 0.5, 14),
      cut(-0.3, 0, -0.48, 0.5, 14),
      cut(0.3, 0, -0.48, 0.5, 14),
      cut(0.76, 0, -0.46, 0.5, 14),
      cut(0.83, 0, -0.455, 0.495, 14),
      cut(0.855, -0.025, -0.45, 0.48, 12),
      cut(0.87, -0.08, -0.45, 0.45, 10),
      cut(0.9, -0.09, -0.45, 0.44, 9),
      cut(1, -0.09, -0.445, 0.425, 6),
      ...Array.from({ length: 21 }, (_, i) => {
        const far = i / 20;
        // Full at first and drawn out to a blunt point, which hardly drops.
        const full = (1 - far ** 1.9) ** 0.8 * 0.95 + 0.05 * Math.sqrt(1 - far ** 6);
        const top = -0.09 - 0.02 * Math.sin(far * Math.PI) - 0.075 * far ** 2;
        return cut(
          HORN.from + (HORN.to - HORN.from) * far,
          top,
          top - 0.35 * full,
          0.41 * full,
          2 + 2.6 * (1 - far) ** 9,
        );
      }),
    ],
    (at, u, v) => [at, v, u],
  );

/** The feet and the waist, which spreads again until it meets the underside of the body. */
export const anvilFoot = () =>
  skin(
    [
      [-1.08, 0.74, 0.53, 10],
      [-1.06, 0.77, 0.56, 10],
      [-0.95, 0.77, 0.56, 10],
      [-0.925, 0.74, 0.54, 9],
      [-0.89, 0.65, 0.49, 7],
      [-0.84, 0.54, 0.43, 6],
      [-0.78, 0.46, 0.385, 5],
      [-0.71, 0.42, 0.36, 5],
      [-0.64, 0.42, 0.36, 5],
      [-0.57, 0.47, 0.385, 5],
      [-0.51, 0.57, 0.42, 6],
      [-0.46, 0.72, 0.455, 7],
      [-0.42, 0.86, 0.47, 8],
    ].map(([at = 0, wide = 0, deep = 0, square = 0]) => ({
      at,
      middle: 0,
      wide,
      high: deep,
      square,
    })),
    (at, u, v) => [u, at, v],
  );
