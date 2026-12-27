import {
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  SphereGeometry,
} from 'three';
import type { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { between, seeded, type Random } from '@colosseum/core/random';
import type { ItemId } from '@/erebus/game/items';
import { alongTunnel, type Walkable } from '@/erebus/game/paths';
import type { Terrain } from '@/erebus/game/terrain';

/*
 * The cave is a grid of square areas. Each holds rooms joined by tunnels, some of which lead to a
 * gate on every open side. Only the gate reaches the border, so an area can change on its own.
 */

export const AREA = 18;
const STEPS = 64;
/** How far a gate's straight mouth reaches to either side of the border. */
const MOUTH = 2.4;
/** Where floor and roof meet at the foot of a wall, above the floor. */
const WALL_FOOT = 0.9;
const WALL_SPAN = 0.9;
const ROUGHNESS = 0.4;
const FLOOR_BUMP = 0.035;
const ROOF_BUMP = 0.07;
/** Rock left between any room and the border, or the wall between two areas would have holes. */
const MARGIN = 0.5;
const HEADROOM = 2.35;
const GATE_CEILING = [2.5, 3.9] as const;
const TUNNEL_WIDTH = [1.45, 1.95] as const;
const CLOSED_CHANCE = 0.5;

export const SIDES = ['east', 'west', 'south', 'north'] as const;
export type Side = (typeof SIDES)[number];
const OUTWARD: Record<Side, readonly [number, number]> = {
  east: [1, 0],
  west: [-1, 0],
  south: [0, 1],
  north: [0, -1],
};

export interface Spot {
  x: number;
  z: number;
}
export interface Disc extends Spot {
  radius: number;
}
export interface Room extends Disc {
  height: number;
  /** Overlapping hollows that keep it from being round. */
  lobes: Disc[];
}
/** A straight stretch of tunnel. A bend is where two of them meet. */
export interface Tunnel {
  from: Spot;
  to: Spot;
  width: number;
  fromHeight: number;
  toHeight: number;
}
/** What an area holds, whatever its gates do. An item lies in the first room. */
export interface Layout {
  rooms: [Room, ...Room[]];
  tunnels: Tunnel[];
  seed: number;
  item: ItemId | null;
}
export interface Gate {
  open: boolean;
  /** Along the border, from its middle. */
  offset: number;
  width: number;
  height: number;
}
export type Gates = ReadonlyMap<string, Gate>;

export const areaKey = (i: number, j: number) => `${i},${j}`;
export const areaAt = ({ x, z }: Spot): [number, number] => [
  Math.round(x / AREA),
  Math.round(z / AREA),
];
/** `x` gates join an area to the next one east, `z` gates to the next one south. */
export function gateKey(i: number, j: number, side: Side): string {
  if (side === 'east') return `x:${i}:${j}`;
  if (side === 'west') return `x:${i - 1}:${j}`;
  return side === 'south' ? `z:${i}:${j}` : `z:${i}:${j - 1}`;
}
export function neighbour(i: number, j: number, side: Side): [number, number] {
  return [i + OUTWARD[side][0], j + OUTWARD[side][1]];
}

/** The gates that meet a border at either of its ends. */
function touching(key: string): string[] {
  const [axis, a, b] = key.split(':');
  const [i, j] = [Number(a), Number(b)];
  const corners =
    axis === 'x' ? [[i, j - 1] as const, [i, j] as const] : [[i - 1, j] as const, [i, j] as const];
  return corners
    .flatMap(([p, q]) => [`x:${p}:${q}`, `x:${p}:${q + 1}`, `z:${p}:${q}`, `z:${p + 1}:${q}`])
    .filter((other) => other !== key);
}

/**
 * A gate may close only if no closed gate touches it. Cutting any area off would take a line of
 * closed gates end to end, so everything can always be reached.
 */
export function rollGate(key: string, gates: Gates, random: Random): Gate {
  const mayClose = touching(key).every((other) => gates.get(other)?.open !== false);
  return {
    open: !(random() < CLOSED_CHANCE && mayClose),
    offset: between(random, -5, 5),
    width: between(random, ...TUNNEL_WIDTH),
    height: between(random, ...GATE_CEILING),
  };
}

interface Kind {
  /** How likely it is near the top, and near the bottom. */
  odds: readonly [number, number];
  rooms: readonly [number, number];
  radius: readonly [number, number];
  ceiling: readonly [number, number];
  /** Chance of a second way round between two rooms. */
  loops: number;
}
const KINDS: readonly [Kind, ...Kind[]] = [
  // A single great cavern.
  { odds: [4, 1.5], rooms: [1, 1], radius: [4.6, 6.8], ceiling: [4.5, 9.5], loops: 0 },
  // A few rooms, each its own size.
  { odds: [3, 3], rooms: [2, 4], radius: [2, 3.8], ceiling: [2.6, 6.5], loops: 0.4 },
  // A warren of low, narrow ways.
  { odds: [1, 4], rooms: [4, 7], radius: [1.5, 2.2], ceiling: [HEADROOM, 3.2], loops: 0.8 },
  // Barely a room at all: tunnels that cross.
  { odds: [1.5, 2], rooms: [1, 2], radius: [1.6, 2.3], ceiling: [2.6, 4.5], loops: 0 },
  // Tall, narrow shafts.
  { odds: [1, 2], rooms: [2, 3], radius: [1.8, 2.6], ceiling: [6, 11], loops: 0.3 },
];

/** Keeps something this wide away from the area's border. */
function within(i: number, j: number, { x, z }: Spot, radius: number): Spot {
  const reach = AREA / 2 - MARGIN - radius;
  const clamp = (value: number, middle: number) =>
    Math.min(Math.max(value, middle - reach), middle + reach);
  return { x: clamp(x, i * AREA), z: clamp(z, j * AREA) };
}

/** Two stretches of tunnel, with a bend somewhere between them. */
function bend(i: number, j: number, tunnel: Tunnel, random: Random): Tunnel[] {
  const { from, to, width } = tunnel;
  const along = between(random, 0.3, 0.7);
  const aside = between(random, -0.45, 0.45);
  const middle = within(
    i,
    j,
    {
      x: from.x + (to.x - from.x) * along - (to.z - from.z) * aside,
      z: from.z + (to.z - from.z) * along + (to.x - from.x) * aside,
    },
    width,
  );
  const height = Math.max(HEADROOM, Math.min(tunnel.fromHeight, tunnel.toHeight, 3.9));
  return [
    { from, to: middle, width, fromHeight: tunnel.fromHeight, toHeight: height },
    { from: middle, to, width, fromHeight: height, toHeight: tunnel.toHeight },
  ];
}

/** `sunk` runs from 0 at the top to 1 at the bottom: the deeper, the tighter. */
export function rollLayout(
  i: number,
  j: number,
  item: ItemId | null,
  sunk: number,
  random: Random,
): Layout {
  const odds = KINDS.map((kind) => kind.odds[0] + (kind.odds[1] - kind.odds[0]) * sunk);
  let draw = random() * odds.reduce((sum, each) => sum + each, 0);
  const kind = KINDS.find((_, index) => (draw -= odds[index] ?? 0) < 0) ?? KINDS[0];

  const roll = (first: boolean): Room => {
    const radius = Math.max(between(random, ...kind.radius), first && item ? 3 : 0);
    const spot = { x: i * AREA + between(random, -7, 7), z: j * AREA + between(random, -7, 7) };
    const middle = within(i, j, spot, radius);
    const lobes = Array.from({ length: 2 + Math.floor(random() * 3) }, () => {
      const angle = random() * Math.PI * 2;
      const size = radius * between(random, 0.5, 0.95);
      const away = radius * between(random, 0.3, 0.8);
      const at = { x: middle.x + Math.cos(angle) * away, z: middle.z + Math.sin(angle) * away };
      return { ...within(i, j, at, size), radius: size };
    });
    return { ...middle, radius, height: between(random, ...kind.ceiling), lobes };
  };
  const rooms: Layout['rooms'] = [roll(true)];
  const count = kind.rooms[0] + Math.floor(random() * (kind.rooms[1] - kind.rooms[0] + 1));
  const tunnels: Tunnel[] = [];
  const join = (a: Room, b: Room) => {
    const width = between(random, ...TUNNEL_WIDTH);
    const tunnel = { from: a, to: b, width, fromHeight: a.height, toHeight: b.height };
    tunnels.push(...bend(i, j, tunnel, random));
  };
  for (let attempt = 0; rooms.length < count && attempt < 40; attempt++) {
    const room = roll(false);
    const apart = (other: Room) => Math.hypot(other.x - room.x, other.z - room.z);
    if (rooms.some((other) => apart(other) < (other.radius + room.radius) * 0.9)) continue;
    const [nearest, second] = [...rooms].sort((a, b) => apart(a) - apart(b));
    rooms.push(room);
    if (nearest) join(room, nearest);
    if (second && random() < kind.loops) join(room, second);
  }
  return { rooms, tunnels, seed: Math.floor(random() * 2 ** 31), item };
}

/** The ends of a gate's mouth: inside this area, and inside the next. */
export function gateMouth(i: number, j: number, side: Side, { offset }: Gate): [Spot, Spot] {
  const [dx, dz] = OUTWARD[side];
  const at = {
    x: i * AREA + (dx * AREA) / 2 + Math.abs(dz) * offset,
    z: j * AREA + (dz * AREA) / 2 + Math.abs(dx) * offset,
  };
  return [
    { x: at.x - dx * MOUTH, z: at.z - dz * MOUTH },
    { x: at.x + dx * MOUTH, z: at.z + dz * MOUTH },
  ];
}

/** Every tunnel in an area, with those that its open gates lead into. */
export function tunnelsOf(i: number, j: number, layout: Layout, gates: Gates): Tunnel[] {
  const gated = SIDES.flatMap((side, index) => {
    const gate = gates.get(gateKey(i, j, side));
    if (!gate?.open) return [];
    const [inner, outer] = gateMouth(i, j, side, gate);
    const { width, height } = gate;
    const away = (room: Room) => Math.hypot(room.x - inner.x, room.z - inner.z) - room.radius;
    const room = layout.rooms.reduce((a, b) => (away(b) < away(a) ? b : a));
    const inward = { from: room, to: inner, width, fromHeight: room.height, toHeight: height };
    return [
      { from: inner, to: outer, width, fromHeight: height, toHeight: height },
      ...bend(i, j, inward, seeded(layout.seed + index)),
    ];
  });
  return [...layout.tunnels, ...gated];
}

interface Column {
  floor: number;
  roof: number;
  open: boolean;
}

function shapeAt(
  spot: Spot,
  { rooms, tunnels, obstacles: pillars }: Walkable,
  { noise, height: groundAt }: Terrain,
): Column {
  const { x, z } = spot;
  let room = -Infinity;
  let height = 0;
  let weighted = 0;
  let weights = 0;
  const hollow = (depth: number, roof: number) => {
    if (depth > room) {
      room = depth;
      height = roof;
    }
    if (depth <= 0) return;
    weighted += roof * depth ** 2;
    weights += depth ** 2;
  };
  for (const { lobes, ...middle } of rooms) {
    for (const disc of [middle, ...lobes]) {
      hollow(disc.radius - Math.hypot(x - disc.x, z - disc.z), middle.height);
    }
  }
  for (const tunnel of tunnels) {
    const { at, along } = alongTunnel(spot, tunnel);
    const roof = tunnel.fromHeight + (tunnel.toHeight - tunnel.fromHeight) * along;
    hollow(tunnel.width - Math.hypot(x - at.x, z - at.z), roof);
  }
  if (weights > 0) height = weighted / weights;

  room +=
    (noise.noise(x * 0.35, z * 0.35) * 0.65 + noise.noise(x * 1.1, z * 1.1) * 0.35) * ROUGHNESS;
  for (const pillar of pillars) {
    room = Math.min(room, Math.hypot(x - pillar.x, z - pillar.z) - pillar.radius);
  }

  const ground = groundAt(x, z);
  const foot = ground + WALL_FOOT;
  if (room <= 0) return { floor: foot, roof: foot, open: false };
  const lift = 1 - (1 - Math.min(room / WALL_SPAN, 1)) ** 2;
  const bump = noise.noise(x * 1.2 + 50, z * 1.2);
  // Hangs lower only where the roof is high enough for nobody to lose headroom.
  const spare = Math.max(height - 2.6, 0) * 0.45;
  const hanging = Math.max(noise.noise(x * 0.6, z * 0.6 + 90), 0) ** 2 * spare;
  return {
    floor: ground + WALL_FOOT * (1 - lift) + bump * FLOOR_BUMP,
    roof: foot + (height - WALL_FOOT - hanging + bump * ROOF_BUMP) * lift,
    open: true,
  };
}

/** Floor and roof as two sheets that meet along every wall, which is what seals the cave. */
function sheets(i: number, j: number, shape: (spot: Spot) => Column): BufferGeometry[] {
  const row = STEPS + 1;
  const columns = Array.from({ length: row * row }, (_, index) => {
    const x = (i - 0.5 + (index % row) / STEPS) * AREA;
    const z = (j - 0.5 + Math.floor(index / row) / STEPS) * AREA;
    return { x, z, ...shape({ x, z }) };
  });
  const index: number[] = [];
  for (let v = 0; v < STEPS; v++) {
    for (let u = 0; u < STEPS; u++) {
      const a = v * row + u;
      const corners = [a, a + 1, a + row, a + row + 1] as const;
      for (const triangle of [
        [corners[0], corners[2], corners[1]],
        [corners[1], corners[2], corners[3]],
      ]) {
        if (triangle.some((corner) => columns[corner]?.open)) index.push(...triangle);
      }
    }
  }
  return (['floor', 'roof'] as const).map((sheet) => {
    const positions = new Float32Array(columns.flatMap((c) => [c.x, c[sheet], c.z]));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setIndex(index);
    return geometry;
  });
}

function bare(geometry: BufferGeometry): BufferGeometry {
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  return mergeVertices(geometry);
}

function boulder(radius: number, noise: SimplexNoise, random: Random): BufferGeometry {
  const geometry = bare(new IcosahedronGeometry(radius, 2));
  const offset = random() * 100;
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const bulge = 1 + noise.noise3d(x / radius + offset, y / radius, z / radius) * 0.28;
    position.setXYZ(i, x * bulge, y * bulge * 0.8, z * bulge);
  }
  return geometry.rotateY(random() * Math.PI * 2);
}

export interface AreaShape extends Walkable {
  geometry: BufferGeometry;
  /** Which object each vertex belongs to. The first two are the floor and the roof. */
  surfaceOfVertex: Uint8Array;
  /** The top of the plinth an item stands on. */
  plinth: { x: number; y: number; z: number } | null;
}

/** Builds one area. The same layout and gates always give the same shape. */
export function buildArea(
  i: number,
  j: number,
  layout: Layout,
  gates: Gates,
  terrain: Terrain,
): AreaShape {
  const { noise } = terrain;
  const { rooms } = layout;
  const random = seeded(layout.seed);
  const tunnels = tunnelsOf(i, j, layout, gates);
  const taken: Disc[] = [];

  /** Somewhere in a room that leaves every tunnel free to walk through. */
  function place(room: Room, radius: number, attempts = 12): Disc | null {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const angle = random() * Math.PI * 2;
      const away = room.radius * Math.sqrt(random());
      const spot = { x: room.x + Math.cos(angle) * away, z: room.z + Math.sin(angle) * away };
      const apart = (other: Spot) => Math.hypot(other.x - spot.x, other.z - spot.z);
      const free =
        tunnels.every((tunnel) => apart(alongTunnel(spot, tunnel).at) > radius + 0.8) &&
        taken.every((other) => apart(other) > other.radius + radius);
      if (!free) continue;
      taken.push({ ...spot, radius });
      return { ...spot, radius };
    }
    return null;
  }
  /** Scattered over the rooms, more of them where there is more floor. */
  const several = (density: number, size: readonly [number, number]) =>
    rooms.flatMap((room) => {
      const count = Math.floor(random() * density * room.radius ** 2);
      return Array.from({ length: count }, () => place(room, between(random, ...size))).filter(
        (disc) => disc !== null,
      );
    });

  const stand = layout.item ? place(rooms[0], 0.3, 80) : null;
  const wide = rooms.filter(({ radius }) => radius > 3);
  const pillars = wide.flatMap((room) =>
    Array.from({ length: Math.floor((random() * room.radius) / 1.3) }, () =>
      place(room, between(random, 0.3, 0.9)),
    ).filter((disc) => disc !== null),
  );
  const rocks = several(0.45, [0.22, 0.75]);
  const spikes = several(0.35, [0.15, 0.32]);
  // Someone stood these here, or something did.
  const stones = random() < 0.12 ? several(0.5, [0.18, 0.24]) : [];

  const ground = (spot: Spot) => terrain.height(spot.x, spot.z);
  const objects = [
    ...rocks.map((rock) =>
      boulder(rock.radius, noise, random).translate(
        rock.x,
        ground(rock) + rock.radius * 0.35,
        rock.z,
      ),
    ),
    ...spikes.map((spike) => {
      const tall = between(random, 0.5, 1.7);
      return bare(new ConeGeometry(spike.radius, tall, 7, 3)).translate(
        spike.x,
        ground(spike) + tall / 2 - 0.1,
        spike.z,
      );
    }),
    ...stones.map((stone) =>
      bare(new CylinderGeometry(stone.radius * 0.8, stone.radius, 2, 4, 3))
        .rotateY(random() * Math.PI)
        .translate(stone.x, ground(stone) + 0.85, stone.z),
    ),
    ...(stand
      ? [
          bare(new CylinderGeometry(0.2, 0.3, 1, 9, 2)).translate(
            stand.x,
            ground(stand) + 0.4,
            stand.z,
          ),
        ]
      : []),
  ];
  // Now and then, one thing down here is perfectly smooth.
  const sphere = random() < 0.08 ? place(rooms[0], 0.7) : null;
  if (sphere) {
    objects.push(
      bare(new SphereGeometry(0.7, 48, 24)).translate(sphere.x, ground(sphere) + 0.75, sphere.z),
    );
  }

  const parts = [
    ...sheets(i, j, (spot) => shapeAt(spot, { rooms, tunnels, obstacles: pillars }, terrain)),
    ...objects,
  ];
  const geometry = mergeGeometries(parts);
  const surfaceOfVertex = new Uint8Array(geometry.getAttribute('position').count);
  let start = 0;
  parts.forEach((part, surface) => {
    const { count } = part.getAttribute('position');
    surfaceOfVertex.fill(surface, start, start + count);
    start += count;
    part.dispose();
  });
  const plinth = stand && { x: stand.x, y: ground(stand) + 0.9, z: stand.z };
  return { geometry, surfaceOfVertex, plinth, rooms, tunnels, obstacles: taken };
}
