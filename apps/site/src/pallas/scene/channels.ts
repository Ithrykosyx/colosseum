import { Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { boardOf, tileOf } from '@/pallas/engine/board';
import { centreOf } from '@/pallas/engine/hex';
import type { Tile } from '@/pallas/engine/tiles';
import { channelsOf } from '@/pallas/engine/war';

/** The sea is this far below the land. */
export const SEA_LEVEL = -0.34;
/** How far out ships can be seen before they are around the world. The first is best. */
const REACHES = [1.6, 1.35, 1.85, 2.1, 1.15, 2.35];
/** Room that the letter at the end of a lane needs, to other letters and to other lanes. */
const ROOM = { letter: 1, lane: 0.36 };
/** The lane ends where its letter begins. */
const LETTER = 0.2;
const WIDTH = 0.26;

/** From a coast straight out to sea, along the row of tiles that ends there. */
export interface Way {
  x: number;
  z: number;
  angle: number;
  /** How far it goes, to where it has its letter. */
  reach: number;
}
/** Out to sea from one end of a row, and in from the sea at the other. Either end can be the first. */
export interface Route {
  /** The zones at its two ends. */
  zones: readonly [number, number];
  ways: readonly [Way, Way];
}

export const alongWay = ({ x, z, angle }: Omit<Way, 'reach'>, far: number) => ({
  x: x + Math.cos(angle) * far,
  z: z + Math.sin(angle) * far,
});

const known = new WeakMap<readonly Tile[], readonly Route[]>();
export function routesOf(tiles: readonly Tile[]): readonly Route[] {
  const found = known.get(tiles) ?? layRoutes(tiles);
  known.set(tiles, found);
  return found;
}

function layRoutes(tiles: readonly Tile[]): Route[] {
  const board = boardOf(tiles);
  const wayFrom = (area: number) => {
    const { x, y } = centreOf(tiles[tileOf(area)] ?? { q: 0, r: 0 });
    const angle = ((area % 6) * Math.PI) / 3;
    return { ...alongWay({ x, z: y, angle }, Math.sqrt(3) / 2), angle, reach: REACHES[0] ?? 0 };
  };
  const routes = channelsOf(tiles).map(([a, b]): Route => ({
    zones: [board.province(a).id, board.province(b).id],
    ways: [wayFrom(a), wayFrom(b)],
  }));
  keepApart(routes.flatMap(({ ways }) => ways));
  return routes;
}

/** Lanes can cross, so each ends where nobody can mistake its letter for that of another. */
function keepApart(ways: readonly Way[]): void {
  const roomOf = (way: Way, index: number) =>
    Math.min(
      1,
      ...ways.flatMap((other, at) =>
        at === index
          ? []
          : [
              distance(alongWay(way, way.reach), alongWay(other, other.reach)) / ROOM.letter,
              offLane(way, other) / ROOM.lane,
              offLane(other, way) / ROOM.lane,
            ],
      ),
    );
  for (let sweep = 0; sweep < 3; sweep++) {
    ways.forEach((way, index) => {
      const rooms = REACHES.map((reach) => ({ reach, room: roomOf({ ...way, reach }, index) }));
      way.reach = rooms.reduce((best, each) => (each.room > best.room ? each : best)).reach;
    });
  }
}
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
/** From the letter of one way to the nearest point of another. */
export function offLane(way: Way, other: Way): number {
  const { x, z } = alongWay(way, way.reach);
  const far = (x - other.x) * Math.cos(other.angle) + (z - other.z) * Math.sin(other.angle);
  return distance({ x, z }, alongWay(other, Math.min(Math.max(far, 0), other.reach)));
}

export type Lane = Mesh<PlaneGeometry, ShaderMaterial>;

/** A current on the water, up to its letter. It runs out, or in if `flow` is -1. */
export function laneOf({ x, z, angle, reach }: Way): Lane {
  const length = reach - LETTER;
  const shape = new PlaneGeometry(length, WIDTH).rotateX(-Math.PI / 2).translate(length / 2, 0, 0);
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      color: { value: new Color() },
      strength: { value: 0 },
      flow: { value: 1 },
      time: { value: 0 },
      reach: { value: length },
    },
    vertexShader: `
      uniform float reach;
      varying vec2 at;
      void main() {
        at = vec2(uv.x * reach, uv.y * 2.0 - 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    // Arrowheads that follow each other.
    fragmentShader: `
      uniform vec3 color;
      uniform float strength;
      uniform float flow;
      uniform float time;
      uniform float reach;
      varying vec2 at;
      void main() {
        float side = abs(at.y);
        float along = fract((at.x * flow - time * 0.3 + side * 0.13) / 0.46);
        float mark = smoothstep(0.0, 0.1, along) * smoothstep(0.42, 0.32, along);
        float edge = smoothstep(1.0, 0.75, side);
        float seen = smoothstep(0.05, 0.3, at.x) * smoothstep(reach, reach - 0.12, at.x);
        gl_FragColor = vec4(color, edge * mark * seen * strength);
        #include <colorspace_fragment>
      }`,
  });
  const lane = new Mesh(shape, material);
  lane.position.set(x, SEA_LEVEL + 0.06, z);
  lane.rotation.y = -angle;
  return lane;
}
