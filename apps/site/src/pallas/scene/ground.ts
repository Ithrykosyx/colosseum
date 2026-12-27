import { BufferGeometry, Color, Float32BufferAttribute, type BufferAttribute } from 'three';
import { between, seeded, type Random } from '@colosseum/core/random';
import { centreOf, hexAt, hexKey, wrap, type Hex } from '@/pallas/engine/hex';
import { isLake, type Land, type Tile } from '@/pallas/engine/tiles';
import { join, part, RUIN, SHAPES, TREE, withAttributes, type Root } from '@/pallas/scene/shapes';

/*
 * The land of a tile, 1 from its middle to its corners. x and z are x and y on the board, and y is
 * up. Each side is a sixth of it, with straight edges from the middle to its corners.
 */

/** Down to below the sea. */
const BASE = -0.5;
/** Where the soil ends, on the side of a tile. */
const LIP = -0.07;
/** A little less than whole, so that every tile is seen to be one. */
const EDGE = 0.975;
/** Level ground in the middle, for a number or a temple to stand on. */
const MIDDLE = 0.27;
/** How far in from a border the ground is as high or as deep as it gets. */
const SLOPE = 0.2;
/** Triangles along each side of a sixth. */
const FINE = 7;
const SIXTH = Math.PI / 3;
const EARTH = '#6d5236';
const CLIFF: Record<Land, string> = {
  forest: '#4a3b26',
  quarry: '#6f757e',
  pasture: '#7d6a3e',
  farm: '#8a6a35',
};

export type LandColors = Record<Land, string>;

/** How each land rises and falls, away from its borders. Quarries are dug down into. */
const SHAPE: Record<Land, (x: number, z: number) => number> = {
  forest: (x, z) => 0.022 * (1 + Math.sin(x * 5 + z * 3)),
  quarry: (x, z) => -0.1 - 0.02 * Math.sin(x * 9 - z * 7),
  pasture: () => 0,
  farm: (x, z) => 0.026 * (1 + Math.sin(x * 6.5 + z * 2.5)),
};

/** How high the ground is, from the middle of a tile. All lands meet at the same height. */
function reliefAt(lands: readonly Land[], x: number, z: number): number {
  const angle = Math.atan2(z, x);
  const side = wrap(Math.round(angle / SIXTH));
  const land = lands[side];
  if (!land) return 0;
  const far = Math.hypot(x, z);
  const off = angle - Math.round(angle / SIXTH) * SIXTH;
  const borders = [far - MIDDLE, (Math.sqrt(3) / 2) * EDGE - far * Math.cos(off)];
  if (lands[wrap(side + 1)] !== land) borders.push(far * Math.sin(SIXTH / 2 - off));
  if (lands[wrap(side - 1)] !== land) borders.push(far * Math.sin(SIXTH / 2 + off));
  const inward = Math.min(Math.max(Math.min(...borders) / SLOPE, 0), 1);
  return SHAPE[land](x, z) * inward * inward * (3 - 2 * inward);
}

/** How high the ground is at a point of the board, or null on water. */
export function heightAt(
  tiles: readonly Tile[],
  at: ReadonlyMap<string, number>,
  x: number,
  z: number,
): number | null {
  const { hex } = hexAt({ x, y: z });
  const tile = tiles[at.get(hexKey(hex)) ?? -1];
  if (!tile || isLake(tile)) return null;
  const middle = centreOf(hex);
  return reliefAt(tile.lands, x - middle.x, z - middle.y);
}

/** Collects triangles, and which side of the tile each is on. */
class Surface {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly tints: number[] = [];

  triangle(corners: readonly (readonly [number, number, number])[], color: string, tint: number) {
    const { r, g, b } = new Color(color);
    for (const corner of corners) {
      this.positions.push(...corner);
      this.colors.push(r, g, b);
      this.tints.push(tint);
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.computeVertexNormals();
    return withAttributes(
      geometry,
      this.colors,
      this.tints.map(() => 0),
      this.tints,
    );
  }
}

function terrain(lands: readonly Land[], colors: LandColors): BufferGeometry {
  const surface = new Surface();
  const corner = (index: number) => {
    const angle = (index - 0.5) * SIXTH;
    return [Math.cos(angle) * EDGE, Math.sin(angle) * EDGE] as const;
  };
  lands.forEach((land, side) => {
    const [[ax, az], [bx, bz]] = [corner(side), corner(side + 1)];
    /** So many steps toward each of the two corners. */
    const at = (a: number, b: number) => {
      const [x, z] = [(ax * a + bx * b) / FINE, (az * a + bz * b) / FINE];
      return [x, reliefAt(lands, x, z), z] as const;
    };
    // Seen from above, the corners are counted clockwise.
    for (let a = 0; a < FINE; a++) {
      for (let b = 0; a + b < FINE; b++) {
        surface.triangle([at(a, b), at(a, b + 1), at(a + 1, b)], colors[land], 0.72);
        if (a + b < FINE - 1) {
          surface.triangle([at(a + 1, b), at(a, b + 1), at(a + 1, b + 1)], colors[land], 0.72);
        }
      }
    }
    const wall = (low: number, high: number, color: string, tint: number) => {
      const [c, d] = [[bx, low, bz] as const, [ax, high, az] as const];
      surface.triangle([c, [ax, low, az], d], color, tint);
      surface.triangle([c, d, [bx, high, bz]], color, tint);
    };
    wall(LIP, 0, CLIFF[land], 0.5);
    wall(BASE, LIP, EARTH, 0);
  });
  return surface.build();
}

const { box, cone, tube, rock } = SHAPES;

/** How far in front of a temple the number of its tile lies. */
export const NUMBER_OUT = 0.44;

/** What grows and lies on one side of a tile. Its number is kept free. */
function growth(
  lands: readonly Land[],
  side: number,
  year: number,
  random: Random,
  hasTemple: boolean,
): BufferGeometry[] {
  const land = lands[side];
  const spot = (out: number, across: number) => {
    const middle = side * SIXTH;
    return [
      Math.cos(middle) * out - Math.sin(middle) * across,
      Math.sin(middle) * out + Math.cos(middle) * across,
    ] as const;
  };
  const ground = (x: number, z: number) => reliefAt(lands, x, z) - 0.004;
  const jitter = (much: number) => between(random, -much, much);
  /** The middle is free anyway, but in front of a temple it is not. */
  const isFree = (x: number, z: number, wide: number) =>
    !hasTemple || Math.hypot(x, z - NUMBER_OUT) > 0.2 + wide;
  if (land === 'forest') {
    // Around a clearing, where a hoplite or a house may come to stand.
    return [
      [0.71, -0.23],
      [0.71, 0.23],
      [0.43, -0.14],
      [0.43, 0.14],
    ].flatMap(([out = 0, across = 0]) => {
      const [x, z] = spot(out + jitter(0.03), across + jitter(0.04));
      if (!isFree(x, z, 0.12)) return [];
      const y = ground(x, z);
      const tall = between(random, 0.3, 0.46);
      const green = random() < 0.5 ? '#3f7a4a' : '#558f52';
      const root: Root = [x, y, z, TREE];
      return [
        // The stump, which is seen once the tree is gone.
        part(tube, '#8a6440', { at: [x, y, z], size: [0.05, 0.035, 0.05] }),
        part(tube, '#4a3420', { at: [x, y, z], size: [0.04, tall * 0.4, 0.04], root }),
        part(cone, green, {
          at: [x, y + tall * 0.25, z],
          size: [0.24, tall * 0.6, 0.24],
          sway: 0.05,
          root,
        }),
        part(cone, '#6aa562', {
          at: [x, y + tall * 0.58, z],
          turn: [0, 0.5, 0],
          size: [0.17, tall * 0.5, 0.17],
          sway: 0.09,
          root,
        }),
      ];
    });
  }
  if (land === 'quarry') {
    // One cut block or one loose rock, and the rest is bare floor.
    const [x, z] = spot(
      0.66 + jitter(0.06),
      (random() < 0.5 ? -1 : 1) * between(random, 0.14, 0.2),
    );
    const size = between(random, 0.12, 0.18);
    if (!isFree(x, z, size / 2)) return [];
    const y = ground(x, z);
    return random() < 0.5
      ? [
          part(box, '#d4d7dc', {
            at: [x, y, z],
            turn: [0, jitter(1), 0],
            size: [size, size * 0.6, size * 0.75],
          }),
        ]
      : [
          part(rock, '#a2a8b1', {
            at: [x, y + size * 0.3, z],
            turn: [jitter(1), jitter(3), 0],
            size: [size, size * 1.1, size],
          }),
        ];
  }
  if (land === 'pasture') {
    return Array.from({ length: 4 }).flatMap(() => {
      const [x, z] = spot(between(random, 0.45, 0.8), jitter(0.22));
      if (!isFree(x, z, 0.04)) return [];
      return part(cone, '#7f9f45', {
        at: [x, ground(x, z), z],
        size: [0.07, 0.1, 0.07],
        sway: 0.2,
      });
    });
  }
  return Array.from({ length: 12 }).flatMap((_, index) => {
    const [x, z] = spot(
      0.5 + Math.floor(index / 4) * 0.13,
      ((index % 4) - 1.5) * 0.14 + jitter(0.02),
    );
    if (!isFree(x, z, 0.04)) return [];
    const y = ground(x, z);
    return part(cone, index % 3 ? '#d9ad3e' : '#c2922c', {
      at: [x, y, z],
      size: [0.07, between(random, 0.15, 0.21), 0.07],
      sway: 0.24,
      // Whoever cuts it walks across the field.
      root: [x, y, z, 1 + ((year + (x + z + 2) * 0.03) % 1)],
    });
  });
}

const TEMPLE = '#fbf5e6';
/** Around the middle of its tile. In a war its roof comes down first, and then column by column. */
const temple = () => {
  const falling = (order: number, y: number): Root => [0, y, 0, RUIN - order];
  return [
    part(box, '#cfc7b4', { size: [0.5, 0.06, 0.38] }),
    part(box, TEMPLE, { at: [0, 0.06, 0], size: [0.44, 0.04, 0.32] }),
    ...[-0.17, 0, 0.17].flatMap((x, column) =>
      [-0.12, 0.12].map((z, row) =>
        part(tube, TEMPLE, {
          at: [x, 0.1, z],
          size: [0.055, 0.24, 0.055],
          root: falling(((column * 2 + row * 3) % 6) / 8, 0.1),
        }),
      ),
    ),
    part(box, '#e9dfc8', { at: [0, 0.34, 0], size: [0.46, 0.05, 0.34], root: falling(0, 0.1) }),
    part(cone, '#b5563b', {
      at: [0, 0.39, 0],
      turn: [0, SIXTH / 2, 0],
      size: [0.58, 0.16, 0.42],
      root: falling(0, 0.1),
    }),
  ];
};

/** The whole of a tile. The same tile always grows the same way. */
export function tileGeometry(
  { lands, temple: god, q, r }: Hex & Pick<Tile, 'lands' | 'temple'>,
  colors: LandColors,
): BufferGeometry {
  const random = seeded(q * 7919 + r * 104729 + 17);
  const year = random();
  const geometry = join([
    terrain(lands, colors),
    ...lands.flatMap((_, side) => growth(lands, side, year, random, god !== null)),
    ...(god ? temple() : []),
  ]);
  const { count } = geometry.getAttribute('position');
  geometry.setAttribute('own', new Float32BufferAttribute(new Float32Array(count * 3), 3));
  return geometry;
}

/** Which side of the tile each triangle belongs to, by its middle. */
export function sidesOf(geometry: BufferGeometry): Uint8Array {
  const position = geometry.getAttribute('position');
  return Uint8Array.from({ length: position.count / 3 }, (_, triangle) => {
    const [x, z] = [0, 1, 2].reduce<[number, number]>(
      ([sx, sz], corner) => [
        sx + position.getX(triangle * 3 + corner),
        sz + position.getZ(triangle * 3 + corner),
      ],
      [0, 0],
    );
    return wrap(Math.round(Math.atan2(z, x) / SIXTH));
  });
}

/** Gives one side of a tile a color of its own, which shows as far as the war has begun. */
export function paint(
  geometry: BufferGeometry,
  sides: Uint8Array,
  side: number,
  color: Color,
): void {
  const own = geometry.getAttribute('own') as BufferAttribute;
  sides.forEach((each, triangle) => {
    if (each !== side) return;
    for (const corner of [0, 1, 2]) own.setXYZ(triangle * 3 + corner, color.r, color.g, color.b);
  });
  own.needsUpdate = true;
}

/** Where each of its trees stands, from the middle of the tile. */
export function treesOf(geometry: BufferGeometry): { x: number; z: number }[] {
  const root = geometry.getAttribute('root');
  const trees = new Map<string, { x: number; z: number }>();
  for (let index = 0; index < root.count; index++) {
    if (root.getW(index) !== TREE) continue;
    const [x, z] = [root.getX(index), root.getZ(index)];
    trees.set(`${x} ${z}`, { x, z });
  }
  return [...trees.values()];
}
