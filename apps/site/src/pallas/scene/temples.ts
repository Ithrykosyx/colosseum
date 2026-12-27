import { Color, CylinderGeometry, type BufferGeometry } from 'three';
import { wrap } from '@/pallas/engine/hex';
import type { God, Land } from '@/pallas/engine/tiles';
import { part, RUIN, SHAPES, type Root } from '@/pallas/scene/shapes';

/*
 * The temples of the twelve gods. All are built alike, wide and with a level roof that carries the
 * number of the tile. The colors, what stands on the roof and what lies before the steps are their
 * god's own. In a war the roof comes down first, and then column by column.
 */

const { box, cone, tube, disc, ball, rock } = SHAPES;
/** Seen from above, what is high seems further back, so it and its number stand a little forward. */
export const TEMPLE_OUT = 0.14;
const HALF = { x: 0.45, z: 0.36 };
/** How high the number lies. */
export const TEMPLE_TOP = 0.56;
/** Whether something this wide would stand in a temple, from the middle of its tile. */
export const inTemple = (x: number, z: number, wide: number) =>
  Math.abs(x) < HALF.x + wide && Math.abs(z - TEMPLE_OUT) < HALF.z + wide;

/** For each side of the tile, and never at the steps, which are for a priest. */
const BESIDE_TEMPLE: readonly { x: number; z: number }[] = [
  { x: 0.68, z: 0.14 },
  { x: 0.62, z: 0.42 },
  { x: -0.62, z: 0.42 },
  { x: -0.68, z: 0.14 },
  { x: -0.62, z: -0.42 },
  { x: 0.62, z: -0.42 },
];
/** Of the sides that share its land, the one that lies straight to the left or right, if any. */
function mostBeside(lands: readonly Land[], side: number): number {
  const isJoined = (other: number) =>
    [1, -1].some((step) => {
      for (let at = side; lands[at] === lands[side]; at = wrap(at + step)) {
        if (at === other) return true;
        if (wrap(at + step) === side) return false;
      }
      return false;
    });
  return [0, 3].find(isJoined) ?? side;
}
/** Where a hoplite stands who holds that side of the tile. */
export const besideTemple = (lands: readonly Land[], side: number) =>
  BESIDE_TEMPLE[mostBeside(lands, side)] ?? PRIEST_POST;
/** At the foot of the steps. */
export const PRIEST_POST = { x: 0, z: 0.7 };
/** Beside the steps, from the middle of the temple. */
const COURT = { x: 0.35, z: 0.43 };
const KEPT_CLEAR = [
  { ...PRIEST_POST, reach: 0.12 },
  ...[-1, 1].map((side) => ({ x: side * COURT.x, z: COURT.z + TEMPLE_OUT, reach: 0.11 })),
];
/** Whether something this wide can grow there, out of the way of the temple and its people. */
export const isClear = (lands: readonly Land[], x: number, z: number, wide: number) =>
  !inTemple(x, z, wide) &&
  [...KEPT_CLEAR, ...lands.map((_, side) => ({ ...besideTemple(lands, side), reach: 0.08 }))].every(
    (spot) => Math.hypot(x - spot.x, z - spot.z) > spot.reach + wide,
  );

/** Square, and level on top. */
const TOP = 0.76;
const hip = new CylinderGeometry(TOP * Math.SQRT1_2, Math.SQRT1_2, 1, 4)
  .rotateY(Math.PI / 4)
  .translate(0, 0.5, 0);
/** A triangle that stands upright. */
const gable = new CylinderGeometry(1, 1, 1, 3)
  .rotateX(-Math.PI / 2)
  .translate(0, 0.5, 0)
  .scale(1 / Math.sqrt(3), 2 / 3, 1);

const [MARBLE, SHADE, GOLD, LEAF, DARK] = ['#fbf5e6', '#cfc7b4', '#e9b949', '#4f7d3f', '#3a3432'];
const falling = (order: number): Root => [0, 0.07, 0, RUIN - order];
const ROOF = falling(0);

type Parts = BufferGeometry[];
interface Style {
  roof: string;
  trim: string;
  columns?: string;
  /** On each corner of the roof. `side` is -1 on the left and 1 on the right. */
  crown: (side: number) => Parts;
  /** On both sides of the steps. */
  court: () => Parts;
}

const bowl = (color: string, fire: string) => [
  part(tube, color, { size: [0.03, 0.1, 0.03] }),
  part(tube, color, { at: [0, 0.09, 0], size: [0.085, 0.025, 0.085] }),
  part(cone, fire, { at: [0, 0.11, 0], size: [0.06, 0.08, 0.06] }),
];
const jar = (color: string, band: string) => [
  part(ball, color, { at: [0, 0.06, 0], size: [0.09, 0.12, 0.09] }),
  part(tube, band, { at: [0, 0.055, 0], size: [0.094, 0.014, 0.094] }),
  part(tube, color, { at: [0, 0.105, 0], size: [0.05, 0.03, 0.05] }),
];
const bush = (bloom: string) => [
  part(ball, LEAF, { at: [0, 0.04, 0], size: [0.12, 0.1, 0.12] }),
  ...[0, 2, 4].map((turn) =>
    part(ball, bloom, {
      at: [Math.sin(turn) * 0.035, 0.085, Math.cos(turn) * 0.035],
      size: 0.036,
    }),
  ),
];
const shield = (color: string) => [
  part(tube, color, {
    at: [0, 0.055, 0],
    turn: [1.25, 0, 0],
    size: [0.12, 0.016, 0.12],
  }),
  part(ball, GOLD, { at: [0, 0.061, 0.018], size: 0.04 }),
];

const STYLES: Record<God, Style> = {
  // Thunderbolts.
  zeus: {
    roof: '#4d5fae',
    trim: GOLD,
    crown: (side) => [
      part(box, GOLD, {
        at: [0, 0.07, 0],
        turn: [0, 0, side * 0.5],
        size: [0.03, 0.09, 0.03],
        root: ROOF,
      }),
      part(box, GOLD, {
        at: [0, 0.06, 0],
        turn: [0, 0, side * -1.1],
        size: [0.026, 0.06, 0.03],
        root: ROOF,
      }),
      part(cone, GOLD, {
        at: [-side * 0.035, 0.085, 0],
        turn: [0, 0, Math.PI + side * 0.4],
        size: [0.035, 0.1, 0.03],
        root: ROOF,
      }),
    ],
    court: () => bowl(GOLD, '#fff2b0'),
  },
  // The fans of her peacocks.
  hera: {
    roof: '#1f8580',
    trim: '#7d5fb8',
    crown: () =>
      [-0.7, -0.35, 0, 0.35, 0.7].flatMap((turn) => [
        part(box, '#3fae97', {
          turn: [0, 0, turn],
          size: [0.018, 0.12, 0.012],
          root: ROOF,
        }),
        part(ball, '#4a63c8', {
          at: [-Math.sin(turn) * 0.12, Math.cos(turn) * 0.12, 0],
          size: 0.036,
          root: ROOF,
        }),
      ]),
    court: () => bush('#f4f0ff'),
  },
  // Tridents, and a pool on both sides.
  poseidon: {
    roof: '#2c79b8',
    trim: '#9fe0e6',
    crown: () => [
      part(tube, GOLD, { size: [0.016, 0.1, 0.016], root: ROOF }),
      part(box, GOLD, { at: [0, 0.09, 0], size: [0.09, 0.014, 0.016], root: ROOF }),
      ...[-0.038, 0, 0.038].map((aside) =>
        part(cone, GOLD, { at: [aside, 0.1, 0], size: [0.022, 0.06, 0.022], root: ROOF }),
      ),
    ],
    court: () => [
      part(tube, MARBLE, { size: [0.15, 0.03, 0.15] }),
      part(tube, '#5cc3dd', { at: [0, 0.026, 0], size: [0.12, 0.01, 0.12] }),
      part(cone, '#d6f5f8', { at: [0, 0.03, 0], size: [0.03, 0.08, 0.03] }),
    ],
  },
  // Sheaves of wheat.
  demeter: {
    roof: '#9a7a2c',
    trim: '#f0cf62',
    crown: () => [
      part(cone, '#f0cf62', { size: [0.07, 0.08, 0.07], root: ROOF }),
      part(cone, '#f0cf62', {
        at: [0, 0.13, 0],
        turn: [Math.PI, 0, 0],
        size: [0.1, 0.1, 0.1],
        root: ROOF,
      }),
      part(tube, '#b5563b', { at: [0, 0.05, 0], size: [0.05, 0.016, 0.05], root: ROOF }),
    ],
    court: () => [
      part(tube, '#a87443', { size: [0.12, 0.05, 0.12] }),
      ...[
        ['#d9534a', -0.025],
        ['#e8b53a', 0.025],
        ['#8fae4a', 0],
      ].map(([color, aside]) =>
        part(ball, String(color), {
          at: [Number(aside), 0.06, aside === 0 ? -0.025 : 0.015],
          size: 0.055,
        }),
      ),
    ],
  },
  // Owls keep watch, and shields lean at the steps.
  athena: {
    roof: '#75854a',
    trim: '#dfe5ee',
    crown: () => [
      part(ball, '#c99c6a', { at: [0, 0.045, 0], size: [0.075, 0.1, 0.065], root: ROOF }),
      part(ball, '#b98652', { at: [0, 0.1, 0], size: [0.075, 0.06, 0.06], root: ROOF }),
      ...[-0.018, 0.018].flatMap((aside) => [
        part(ball, '#fff3c4', { at: [aside, 0.105, 0.026], size: 0.026, root: ROOF }),
        part(cone, '#b98652', {
          at: [aside * 1.4, 0.12, 0],
          size: [0.02, 0.03, 0.02],
          root: ROOF,
        }),
      ]),
    ],
    court: () => shield('#8b98ac'),
  },
  // Suns.
  apollo: {
    roof: '#e39a2d',
    trim: '#fff0b8',
    crown: () => [
      part(ball, '#ffd451', { at: [0, 0.075, 0], size: [0.085, 0.085, 0.04], root: ROOF }),
      ...Array.from({ length: 8 }, (_, ray) =>
        part(cone, '#ffe48a', {
          at: [
            -Math.sin((ray * Math.PI) / 4) * 0.04,
            0.075 + Math.cos((ray * Math.PI) / 4) * 0.04,
            0,
          ],
          turn: [0, 0, (ray * Math.PI) / 4],
          size: [0.022, 0.045, 0.016],
          root: ROOF,
        }),
      ),
    ],
    court: () => [
      part(tube, '#8a6440', { size: [0.025, 0.06, 0.025] }),
      part(ball, '#7ba046', { at: [0, 0.1, 0], size: [0.11, 0.12, 0.11] }),
    ],
  },
  // Crescent moons, and cypresses beside the steps.
  artemis: {
    roof: '#5f7488',
    trim: '#dfeaf5',
    crown: (side) =>
      Array.from({ length: 7 }, (_, step) => {
        const angle = ((step - 3) / 3) * 1.9;
        const thick = 0.034 - Math.abs(step - 3) * 0.007;
        return part(ball, '#f2f7ff', {
          at: [side * Math.cos(angle) * 0.055, 0.07 + Math.sin(angle) * 0.055, 0],
          size: [thick, 0.04, thick],
          root: ROOF,
        });
      }),
    court: () => [
      part(tube, '#5c4128', { size: [0.02, 0.03, 0.02] }),
      part(cone, '#2f6547', { at: [0, 0.02, 0], size: [0.085, 0.2, 0.085] }),
    ],
  },
  // Spears, dark columns and fire.
  ares: {
    roof: '#a02f2a',
    trim: DARK,
    columns: '#6b5f5c',
    crown: (side) =>
      [0.35, -0.35].flatMap((lean) => [
        part(tube, DARK, {
          at: [-lean * 0.03, 0, 0],
          turn: [0, 0, lean * side],
          size: [0.014, 0.12, 0.014],
          root: ROOF,
        }),
        part(cone, '#dde0e5', {
          at: [-lean * 0.03 - Math.sin(lean * side) * 0.115, Math.cos(lean) * 0.115, 0],
          turn: [0, 0, lean * side],
          size: [0.036, 0.055, 0.016],
          root: ROOF,
        }),
      ]),
    court: () => bowl(DARK, '#ff7a2b'),
  },
  // Doves, among roses.
  aphrodite: {
    roof: '#d97c93',
    trim: '#fff0f2',
    crown: (side) => [
      part(ball, '#ffffff', {
        at: [0, 0.045, 0],
        turn: [0, 0, side * 0.3],
        size: [0.1, 0.06, 0.055],
        root: ROOF,
      }),
      part(ball, '#ffffff', { at: [side * 0.038, 0.08, 0], size: 0.045, root: ROOF }),
      part(cone, GOLD, {
        at: [side * 0.055, 0.08, 0],
        turn: [0, 0, side * -1.57],
        size: [0.018, 0.026, 0.018],
        root: ROOF,
      }),
      part(cone, '#f3dfe4', {
        at: [-side * 0.03, 0.05, 0],
        turn: [0, 0, side * 1.2],
        size: [0.05, 0.08, 0.02],
        root: ROOF,
      }),
    ],
    court: () => bush('#e0486b'),
  },
  // The chimneys of his forge, and an anvil.
  hephaestus: {
    roof: '#4d4a4e',
    trim: '#c8743a',
    columns: '#b9aaa0',
    crown: () => [
      part(tube, '#8a5a42', { at: [0, -0.02, 0], size: [0.07, 0.12, 0.07], root: ROOF }),
      part(tube, '#c8743a', { at: [0, 0.09, 0], size: [0.085, 0.018, 0.085], root: ROOF }),
      part(cone, '#ff8a33', { at: [0, 0.1, 0], size: [0.05, 0.06, 0.05], root: ROOF }),
    ],
    court: () => [
      part(box, '#6b4a30', { size: [0.07, 0.04, 0.06] }),
      part(box, '#747a84', { at: [0, 0.04, 0], size: [0.05, 0.03, 0.04] }),
      part(box, '#8d939c', { at: [0, 0.066, 0], size: [0.12, 0.028, 0.055] }),
    ],
  },
  // Wings.
  hermes: {
    roof: '#5f9fb0',
    trim: '#ffffff',
    crown: (side) =>
      [0, 1, 2].map((feather) =>
        part(box, feather % 2 ? '#e4eef2' : '#ffffff', {
          at: [-side * 0.03, 0.02 + feather * 0.022, 0],
          turn: [0, 0, side * (feather * 0.25 - 1.15)],
          size: [0.034, 0.14 - feather * 0.018, 0.014],
          root: ROOF,
        }),
      ),
    court: () => [
      part(rock, '#b5b1a6', { at: [0, 0.02, 0], size: [0.1, 0.06, 0.1] }),
      part(tube, GOLD, { at: [0, 0.03, 0], size: [0.016, 0.15, 0.016] }),
      part(ball, GOLD, { at: [0, 0.185, 0], size: 0.034 }),
      ...[-1, 1].map((side) =>
        part(box, '#ffffff', {
          at: [0, 0.15, 0],
          turn: [0, 0, side * 1.1],
          size: [0.02, 0.07, 0.01],
        }),
      ),
    ],
  },
  // Grapes, and jars of wine.
  dionysus: {
    roof: '#75386a',
    trim: '#8fb04e',
    crown: () => [
      part(ball, LEAF, { at: [0, 0.1, 0], size: [0.1, 0.035, 0.08], root: ROOF }),
      ...[
        [-0.026, 0.075],
        [0.026, 0.075],
        [0, 0.07],
        [-0.014, 0.045],
        [0.014, 0.045],
        [0, 0.018],
      ].map(([aside = 0, high = 0], grape) =>
        part(ball, grape % 2 ? '#a65bb0' : '#8d469b', {
          at: [aside, high, grape === 2 ? 0.025 : 0.006],
          size: 0.042,
          root: ROOF,
        }),
      ),
    ],
    court: () => jar('#b5643f', DARK),
  },
};

const COLUMNS = [-0.375, -0.225, -0.075, 0.075, 0.225, 0.375];
const RIBS = [-0.32, -0.26, -0.2, -0.14, 0.14, 0.2, 0.26, 0.32];

/** Made larger than life and leaning back, because it is seen from above. */
const ORNAMENT = { crown: 1.7, court: 1.35, lean: -0.6 };
const placed = (parts: Parts, size: number, lean: number, [x, y, z]: [number, number, number]) =>
  parts.map((each) => each.scale(size, size, size).rotateX(lean).translate(x, y, z));

export function temple(god: God): BufferGeometry[] {
  const { roof, trim, columns = MARBLE, crown, court } = STYLES[god];
  const ribs = `#${new Color(roof).multiplyScalar(0.72).getHexString()}`;
  const column = (x: number, z: number, order: number) => [
    part(tube, columns, { at: [x, 0.07, z], size: [0.055, 0.32, 0.055], root: falling(order) }),
    part(box, trim, { at: [x, 0.37, z], size: [0.075, 0.025, 0.075], root: falling(order) }),
  ];
  return [
    // Its footing reaches down to the floor of a quarry.
    part(box, SHADE, { at: [0, -0.12, 0.01], size: [HALF.x * 2, 0.155, 0.7] }),
    part(box, MARBLE, { at: [0, 0.035, 0], size: [0.85, 0.035, 0.62] }),
    part(box, '#b9a98a', { at: [0, 0.07, -0.05], size: [0.6, 0.32, 0.32], root: falling(0.4) }),
    part(box, DARK, { at: [0, 0.07, 0.112], size: [0.12, 0.24, 0.006], root: falling(0.4) }),
    ...COLUMNS.flatMap((x, index) => [
      ...column(x, 0.255, ((index * 5) % 6) / 8),
      ...column(x, -0.255, ((index * 5 + 3) % 6) / 8),
    ]),
    ...[-0.375, 0.375].flatMap((x, index) => [
      ...column(x, 0.085, (1 + index * 3) / 8),
      ...column(x, -0.085, (4 - index * 2) / 8),
    ]),
    part(box, MARBLE, { at: [0, 0.395, 0], size: [0.86, 0.04, 0.6], root: ROOF }),
    part(box, trim, { at: [0, 0.432, 0], size: [0.9, 0.018, 0.64], root: ROOF }),
    part(hip, roof, { at: [0, 0.45, 0], size: [0.88, 0.09, 0.62], root: ROOF }),
    ...RIBS.map((x) =>
      part(box, ribs, { at: [x, 0.532, 0], size: [0.016, 0.014, 0.47], root: ROOF }),
    ),
    part(gable, MARBLE, { at: [0, 0.43, 0.285], size: [0.56, 0.13, 0.1], root: ROOF }),
    part(gable, trim, { at: [0, 0.446, 0.332], size: [0.38, 0.08, 0.016], root: ROOF }),
    // The number lies on this, and leaves its rim to be seen.
    part(disc, trim, { at: [0, 0.54, 0], size: [0.57, 0.02, 0.57], root: ROOF }),
    ...[-1, 1].flatMap((side) => [
      ...[-0.23, 0.25].flatMap((z) =>
        placed(crown(side), ORNAMENT.crown, ORNAMENT.lean, [side * 0.385, 0.46, z]),
      ),
      ...placed(court(), ORNAMENT.court, 0, [side * COURT.x, 0, COURT.z]),
    ]),
  ].map((each) => each.translate(0, 0, TEMPLE_OUT));
}
