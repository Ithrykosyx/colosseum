/*
 * Pointy-topped hexagons in axial coordinates. Edge `d` faces the neighbour in DIRECTIONS[d], and
 * corner `c` lies between edges `c - 1` and `c`. Both are numbered clockwise, edge 0 facing east.
 */

export interface Hex {
  q: number;
  r: number;
}

export const DIRECTIONS = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
] as const satisfies readonly Hex[];
export const SIDES = [0, 1, 2, 3, 4, 5] as const;

export const wrap = (side: number) => ((side % 6) + 6) % 6;
export const hexKey = ({ q, r }: Hex) => `${q},${r}`;

export function neighbour({ q, r }: Hex, side: number): Hex {
  const step = DIRECTIONS[wrap(side)] ?? DIRECTIONS[0];
  return { q: q + step.q, r: r + step.r };
}

/** The sum of the hexes that meet at a place names it the same way from each of them. */
const sum = (...hexes: Hex[]) =>
  hexKey({ q: hexes.reduce((a, { q }) => a + q, 0), r: hexes.reduce((a, { r }) => a + r, 0) });
export const edgeKey = (hex: Hex, side: number) => sum(hex, neighbour(hex, side));
export const cornerKey = (hex: Hex, corner: number) =>
  sum(hex, neighbour(hex, corner - 1), neighbour(hex, corner));

/** The middle of a hexagon whose corners are 1 away from it. */
export const centreOf = ({ q, r }: Hex) => ({ x: Math.sqrt(3) * (q + r / 2), y: 1.5 * r });

/** The hexagon a point lies in, and the side it is nearest to. */
export function hexAt({ x, y }: { x: number; y: number }): { hex: Hex; side: number } {
  const [q, r] = [x / Math.sqrt(3) - y / 3, (2 * y) / 3];
  const near = [Math.round(q), Math.round(r)] as const;
  const off = [near[0] - q, near[1] - r] as const;
  // The three coordinates add up to nothing, so the one that rounded worst follows from the others.
  const third = Math.round(-q - r);
  const worst = Math.abs(third + q + r);
  const hex =
    Math.abs(off[0]) > Math.abs(off[1]) && Math.abs(off[0]) > worst
      ? { q: -near[1] - third, r: near[1] }
      : Math.abs(off[1]) > worst
        ? { q: near[0], r: -near[0] - third }
        : { q: near[0], r: near[1] };
  const middle = centreOf(hex);
  return { hex, side: wrap(Math.round(Math.atan2(y - middle.y, x - middle.x) / (Math.PI / 3))) };
}

function placeOf(key: string, share: number) {
  const [q = 0, r = 0] = key.split(',').map(Number);
  return centreOf({ q: q / share, r: r / share });
}
export const edgePlace = (key: string) => placeOf(key, 2);
export const cornerPlace = (key: string) => placeOf(key, 3);
