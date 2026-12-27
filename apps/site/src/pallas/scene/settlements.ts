import type { BufferGeometry } from 'three';
import { boardOf, edgesAt, tileOf, type Board } from '@/pallas/engine/board';
import { cornerKey, cornerPlace, edgePlace, SIDES, wrap } from '@/pallas/engine/hex';
import { roadsFrom } from '@/pallas/engine/peace';
import type { Game } from '@/pallas/engine/state';
import type { Land } from '@/pallas/engine/tiles';
import { join, part, prism, SHAPES } from '@/pallas/scene/shapes';

/*
 * Towns and cities stand where three tiles meet, on one paved hexagon with a flat side toward each
 * tile and each road. It is whole when all three tiles are there, and is cut off along the shore
 * where one is missing. Each tile is a slot, made with the middle of the tile along +z.
 */

const { box, cone, tube, ball } = SHAPES;
const OWN = '#ffffff';
const [WOOD, STONE, DARK, WALL] = ['#7a5230', '#e6dfce', '#2b2118', '#b9b09a'];
const [PAVING, STREET, WORN] = ['#bfb290', '#d3c8aa', '#c3b795'];
const SIXTH = Math.PI / 3;
const SLOTS = [0, 1, 2] as const;
/** From the corner to the flat sides. */
export const WALLS = { town: 0.27, city: 0.28 };
/** How high the paving lies: over all fields, with walls that reach down into a quarry. */
export const FLOOR = 0.056;
const BASE = -0.14;
/** What is left free along the shore, and more of it for a road to pass. */
const SHORE = { bare: 0.03, road: 0.067 };
/** How far from its corner a settlement clears the woods. */
export const CLEARED = 0.42;

type Spot = readonly [x: number, z: number];
type Lands = readonly [Land, Land];
export interface Looks {
  /** Around y, for the first slot to face its tile. */
  turn: number;
  /** The two lands that border on the corner there, or null where there is no land. */
  slots: readonly (Lands | null)[];
  /** Whether a road of its owner arrives between each slot and the next. */
  roads: readonly boolean[];
}

/** What is left of an outline on the near side of a line that lies `far` out toward `angle`. */
function cut(outline: readonly Spot[], angle: number, far: number): Spot[] {
  const over = ([x, z]: Spot) => x * Math.sin(angle) + z * Math.cos(angle) - far;
  return outline.flatMap((spot, index) => {
    const next = outline[(index + 1) % outline.length] ?? spot;
    const [a, b] = [over(spot), over(next)];
    const kept: Spot[] = a <= 0 ? [spot] : [];
    if (a < 0 !== b < 0 && a !== b) {
      const share = a / (a - b);
      kept.push([spot[0] + (next[0] - spot[0]) * share, spot[1] + (next[1] - spot[1]) * share]);
    }
    return kept;
  });
}
/** The paving of one slot. Between two of them there is no seam. */
function floor(wide: number, free: Shores): BufferGeometry {
  const far = wide / Math.cos(SIXTH / 2);
  const hexagon = SIDES.map((side): Spot => {
    const angle = (side + 0.5) * SIXTH;
    return [Math.sin(angle) * far, Math.cos(angle) * far];
  });
  const outline = cut(cut(hexagon, 2.5 * SIXTH, -free.right), -2.5 * SIXTH, -free.left);
  return part(prism(outline, FLOOR - BASE), PAVING, { at: [0, BASE, 0] });
}
/** How much is free on both sides of a slot, seen from the corner. */
interface Shores {
  left: number;
  right: number;
}

/** For a door to face the street on one side or the other. */
const FACING = [-2.5 * SIXTH, 2.5 * SIXTH] as const;
const house = ([x, z]: Spot, turn: number, size: number, floors = 1) => {
  const tall = 0.1 * size * (1 + (floors - 1) * 0.6);
  return [
    part(box, STONE, { at: [x, 0, z], turn: [0, turn, 0], size: [0.12 * size, tall, 0.12 * size] }),
    part(box, DARK, {
      at: [x + Math.sin(turn) * 0.06 * size, 0, z + Math.cos(turn) * 0.06 * size],
      turn: [0, turn, 0],
      size: [0.03 * size, 0.055 * size, 0.006],
    }),
    part(cone, OWN, {
      at: [x, tall, z],
      turn: [0, turn + SIXTH / 2, 0],
      size: [0.2 * size, 0.1 * size, 0.2 * size],
      tint: 1,
    }),
  ];
};
const tower = ([x, z]: Spot, tall: number, size = 1) => [
  part(tube, STONE, { at: [x, 0, z], size: [0.08 * size, tall, 0.08 * size] }),
  part(cone, OWN, { at: [x, tall, z], size: [0.11 * size, 0.09, 0.11 * size], tint: 1 }),
];

/** One larger house and one smaller, which grow with every few roads that are added. */
function homes(stage: number): BufferGeometry[] {
  const size = Math.min(0.82 + stage * 0.05, 0.92);
  return [
    ...house([-0.065, 0.189], FACING[0], size, stage > 1 ? 2 : 1),
    ...house([0.084, 0.178], FACING[1], size * 0.7, stage > 2 ? 2 : 1),
  ];
}

/** What a city lives on, around the origin and with its front along +z. */
const QUARTERS: Record<Land, (rise: number) => BufferGeometry[]> = {
  /** A hall of logs under a steep roof, and more logs behind it. */
  forest: (rise) => [
    part(box, WOOD, { size: [0.1, 0.075 * rise, 0.075] }),
    ...[-1, 1].map((side) =>
      part(box, OWN, {
        at: [0, 0.075 * rise + 0.014, side * 0.024],
        turn: [side * 0.85, 0, 0],
        size: [0.115, 0.012, 0.075],
        tint: 1,
      }),
    ),
    ...[-0.067, -0.043].map((z) =>
      part(tube, '#a27a4c', {
        at: [0.045, 0.012, z],
        turn: [0, 0, Math.PI / 2],
        size: [0.024, 0.09, 0.024],
      }),
    ),
  ],
  /** A square tower with battlements, and a block that was cut for the next. */
  quarry: (rise) => [
    part(box, '#a2a8b1', { size: [0.085, 0.15 * rise, 0.085] }),
    part(box, OWN, { at: [0, 0.15 * rise, 0], size: [0.1, 0.022, 0.1], tint: 1 }),
    ...[-0.036, 0.036].flatMap((x) =>
      [-0.036, 0.036].map((z) =>
        part(box, '#a2a8b1', {
          at: [x, 0.15 * rise + 0.022, z],
          size: [0.026, 0.028, 0.026],
        }),
      ),
    ),
    part(box, '#d4d7dc', { at: [0.015, 0, -0.065], turn: [0, 0.3, 0], size: [0.045, 0.03, 0.03] }),
  ],
  /** A round barn, and bales of wool. */
  pasture: (rise) => [
    part(tube, STONE, { size: [0.095, 0.07 * rise, 0.095] }),
    part(cone, OWN, { at: [0, 0.07 * rise, 0], size: [0.125, 0.075, 0.125], tint: 1 }),
    ...[-0.025, 0.02].map((x) =>
      part(ball, '#fbf7ea', { at: [x, 0.02, -0.068], size: [0.045, 0.045, 0.04] }),
    ),
  ],
  /** A tall granary with a domed roof, and sheaves of corn. */
  farm: (rise) => [
    part(tube, '#dcb765', { size: [0.08, 0.13 * rise, 0.08] }),
    part(tube, '#a9803a', { at: [0, 0.06 * rise, 0], size: [0.085, 0.01, 0.085] }),
    part(ball, OWN, { at: [0, 0.13 * rise, 0], size: [0.096, 0.09, 0.096], tint: 1 }),
    ...[-0.03, 0.015].map((x) =>
      part(cone, '#e3b84c', { at: [x, 0, -0.066], size: [0.035, 0.055, 0.035] }),
    ),
  ],
};
const quarter = (land: Land, plot: 0 | 1, rise: number) =>
  QUARTERS[land](rise).map((each) =>
    each.rotateY(FACING[plot]).translate(plot === 0 ? -0.089 : 0.089, 0, 0.1935),
  );
/** A keep with battlements, whose flat roof carries the sign of its owner. */
const citadelHeight = (stage: number) => 0.2 + stage * 0.03;
const citadel = (z: number, stage: number) => {
  const tall = citadelHeight(stage);
  return [
    part(box, STONE, { at: [0, 0, z], size: [0.13, tall, 0.13] }),
    part(box, OWN, { at: [0, tall - 0.03, z], size: [0.15, 0.03, 0.15], tint: 1 }),
    ...[-0.06, 0.06].flatMap((x) =>
      [-0.06, 0.06].map((dz) =>
        part(box, STONE, { at: [x, tall, z + dz], size: [0.03, 0.03, 0.03] }),
      ),
    ),
  ];
};
/** From the corner to the keep of a city that is not whole, which has it in its first slot. */
const KEEP = 0.215;
/** Where the sign of a town that is not whole is, for as little of it as possible to be at sea. */
const SQUARE = 0.08;
/** The place for the sign of its owner, from its corner, on top of what stands there. */
export function crownOf({ turn, slots }: Looks, isCity: boolean, stage: number) {
  const present = slots.flatMap((lands, slot) => (lands ? [turn + slot * 2 * SIXTH] : []));
  const isWhole = present.length === slots.length;
  const toward = isCity ? present.slice(0, 1) : present;
  const far = isWhole ? 0 : isCity ? KEEP : SQUARE;
  return {
    x: toward.reduce((sum, angle) => sum + Math.sin(angle), 0) * far,
    z: toward.reduce((sum, angle) => sum + Math.cos(angle), 0) * far,
    up: FLOOR + (isCity ? citadelHeight(stage) + 0.03 : 0.02),
  };
}
/** The wall along one slot, with a gate wherever a road comes in. */
function ring(stage: number, free: Shores, gates: { left: boolean; right: boolean }) {
  const far = WALLS.city - 0.014;
  const half = far * Math.tan(SIXTH / 2);
  const wall = (long: number) => part(box, WALL, { at: [0, 0, far], size: [long, 0.075, 0.024] });
  return [
    wall(half * 2),
    ...([-1, 1] as const).flatMap((side) => {
      const [isGate, shore] = side < 0 ? [gates.left, free.left] : [gates.right, free.right];
      const from = isGate ? 0.1 : shore;
      const turn = side * SIXTH;
      const place = (each: BufferGeometry, along: number) =>
        each.translate(-side * along, 0, 0).rotateY(turn);
      return [
        place(wall(half - from), (half + from) / 2),
        ...(isGate ? tower([0, far], 0.115, 0.8).map((each) => place(each, 0.1)) : []),
        ...tower([0, far], 0.13 + stage * 0.015).map((each) => place(each, half)),
      ];
    }),
  ];
}

/** The last of a road, rising into the settlement, and its street to the middle. Along +z. */
function street(wide: number): BufferGeometry[] {
  const [from, rise] = [0.055, { long: 0.075, turn: 0.42 }];
  const count = 3;
  const step = (wide - from) / count;
  return [
    ...Array.from({ length: count }, (_, index) =>
      part(box, index % 2 ? STREET : WORN, {
        at: [0, FLOOR, from + (index + 0.5) * step],
        size: [0.066, 0.003, step * 0.9],
      }),
    ),
    part(box, STREET, {
      at: [0, 0.027, wide + 0.027],
      turn: [rise.turn, 0, 0],
      size: [0.08, 0.012, rise.long],
    }),
    ...[-0.051, 0.051].map((x) =>
      part(box, OWN, {
        at: [x, 0.027, wide + 0.027],
        turn: [rise.turn, 0, 0],
        size: [0.026, 0.02, rise.long],
        tint: 1,
      }),
    ),
  ];
}

/** All of a town or a city, as far as there is land for it. */
export function settlement(
  { slots, roads }: Pick<Looks, 'slots' | 'roads'>,
  isCity: boolean,
  stage: number,
): BufferGeometry {
  const wide = isCity ? WALLS.city : WALLS.town;
  const isWhole = slots.every(Boolean);
  const raised = (parts: BufferGeometry[]) => parts.map((each) => each.translate(0, FLOOR, 0));
  const parts = SLOTS.flatMap((slot) => {
    const lands = slots[slot];
    if (!lands) return [];
    const [before, after] = [(slot + 2) % 3, (slot + 1) % 3];
    const side = (neighbour: number, road: number) => {
      const isRoad = roads[road] ?? false;
      const isInner = Boolean(slots[neighbour]);
      return {
        isGate: isInner && isRoad,
        free: isInner ? 0 : isRoad ? SHORE.road : SHORE.bare,
      };
    };
    const [left, right] = [side(before, before), side(after, slot)];
    const free = { left: left.free, right: right.free };
    const rise = 0.9 + stage * 0.12;
    const built = isCity
      ? [
          ...ring(stage, free, { left: left.isGate, right: right.isGate }),
          ...quarter(lands[0], 0, rise),
          ...quarter(lands[1], 1, rise),
          ...(stage > 1 && isWhole ? house([0, 0.13], 0, 0.42, stage > 2 ? 2 : 1) : []),
          ...(slot === 0 && !isWhole ? citadel(KEEP, stage) : []),
        ]
      : homes(stage);
    return [
      floor(wide, free),
      ...raised(built),
      ...(right.isGate ? street(wide).map((each) => each.rotateY(SIXTH)) : []),
    ].map((each) => each.rotateY(slot * 2 * SIXTH));
  });
  return join([...parts, ...(isCity && isWhole ? raised(citadel(0, stage)) : [])]);
}

/** The number of roads at which towns and cities look larger. */
const STAGES = [2, 4, 7];
export const stageOf = (roads: number) => STAGES.filter((each) => roads >= each).length;

/** What a settlement has to fit in with, where it stands or would stand. */
export function looksOf(
  board: Board,
  { roads }: Pick<Game, 'roads'>,
  corner: string,
  owner: number,
): Looks {
  const slots: (Lands | null)[] = [null, null, null];
  let turn: number | null = null;
  // The tile that was laid first comes first, whatever is laid beside it later.
  for (const index of new Set(
    board
      .around(corner)
      .map(tileOf)
      .sort((a, b) => a - b),
  )) {
    const tile = board.tiles[index];
    const side = tile && SIDES.find((each) => cornerKey(tile, each) === corner);
    if (!tile || side === undefined) continue;
    const [one, other] = [tile.lands[wrap(side - 1)], tile.lands[side]];
    if (!one || !other) continue;
    const angle = (side - 0.5) * SIXTH;
    const facing = Math.atan2(-Math.cos(angle), -Math.sin(angle));
    turn ??= facing;
    slots[wrap(Math.round((facing - turn) / SIXTH)) / 2] = [one, other];
  }
  const { x, y } = cornerPlace(corner);
  const arriving = edgesAt(corner).filter((edge) => roads[edge] === owner);
  return {
    turn: turn ?? 0,
    slots,
    roads: SLOTS.map((slot) => {
      const angle = (turn ?? 0) + (slot * 2 + 1) * SIXTH;
      return arriving.some((edge) => {
        const place = edgePlace(edge);
        return (place.x - x) * Math.sin(angle) + (place.y - y) * Math.cos(angle) > 0.4;
      });
    }),
  };
}

/** The same for a town in a game, and how large it is by now. */
export function looksIn(game: Game, corner: string, owner: number): Looks & { stage: number } {
  const towns = { ...game.towns, [corner]: { player: owner, city: false } };
  const stage = stageOf(roadsFrom({ ...game, towns }, corner));
  return { ...looksOf(boardOf(game.tiles), game, corner, owner), stage };
}
