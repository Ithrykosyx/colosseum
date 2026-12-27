import type { BufferGeometry } from 'three';
import type { Walled } from '@/pallas/engine/tiles';
import { join, part, SHAPES } from '@/pallas/scene/shapes';

/*
 * What stands in the quarries and forests themselves. Miners live in a quarry from the start, and
 * in a war whoever holds a quarry or a forest fortifies it a little more on each of their turns.
 * All of it faces +z, where the gate is, and the back is kept free of walls for the keep.
 */

const { box, cone, tube, rock } = SHAPES;
const OWN = '#ffffff';
const FLAT = Math.PI / 2;
const STONE = { light: '#f1f2f4', plain: '#c6cbd3', dark: '#9ea5b0' };
const WOOD = { light: '#d3a873', plain: '#ad7c4b', dark: '#7a5330', cut: '#f0d6a8' };
const [DARK, IRON, CANVAS] = ['#1e1812', '#4a4d54', '#f3e6c6'];
const [PLANKS, EARTH] = ['#8d4f2c', '#9c7648'];

/** From the middle of a stronghold to its walls. */
export const REACH = 0.3;
/** How deep walls are set, because the ground is not level. */
const FOOTING = 0.13;
/** Walls stand on eight sides, and the first of them has the gate in it. */
const SIDES = 8;
const TURN = (Math.PI * 2) / SIDES;
const LENGTH = 2 * REACH * Math.tan(TURN / 2);
const WALLS = Array.from({ length: SIDES - 1 }, (_, index) => (index + 1) * TURN);
const CORNERS = Array.from({ length: SIDES }, (_, index) => (index + 0.5) * TURN);

const at = (angle: number, far: number, y = 0): [number, number, number] => [
  Math.sin(angle) * far,
  y,
  Math.cos(angle) * far,
];
/** So far along a wall from its middle. */
const along = (angle: number, far: number, aside: number, y = 0): [number, number, number] => [
  Math.sin(angle) * far + Math.cos(angle) * aside,
  y,
  Math.cos(angle) * far - Math.sin(angle) * aside,
];
const steps = (count: number) =>
  Array.from({ length: count }, (_, index) => (index + 0.5) / count - 0.5);

const banner = (angle: number, far: number, y: number) => {
  const [x, , z] = at(angle, far);
  return [
    part(tube, WOOD.dark, { at: [x, y, z], size: [0.012, 0.16, 0.012] }),
    part(box, OWN, {
      at: [x + 0.045, y + 0.085, z],
      size: [0.09, 0.06, 0.008],
      tint: 1,
      sway: 0.3,
    }),
  ];
};

/**
 * Plank roofs, canvas and a wheel over the shaft. It is nobody's, and has nobody's color. In a
 * war its yard is cleared, for soldiers to stand in.
 */
export function mine(isAtWar: boolean): BufferGeometry {
  const house = (x: number, z: number, turn: number) => [
    part(box, WOOD.plain, { at: [x, 0, z], turn: [0, turn, 0], size: [0.13, 0.065, 0.085] }),
    ...[-1, 1].map((side) =>
      part(box, PLANKS, { size: [0.155, 0.014, 0.075] })
        .rotateX(side * 0.75)
        .translate(0, 0.072, side * 0.03)
        .rotateY(turn)
        .translate(x, 0, z),
    ),
    part(box, WOOD.cut, { at: [x, 0.093, z], turn: [0, turn, 0], size: [0.16, 0.012, 0.014] }),
    part(box, DARK, {
      at: [x + Math.sin(turn) * 0.042, 0, z + Math.cos(turn) * 0.042],
      turn: [0, turn, 0],
      size: [0.03, 0.045, 0.006],
    }),
  ];
  const tent = (x: number, z: number, turn: number) =>
    part(cone, CANVAS, { at: [x, 0, z], turn: [0, turn, 0], size: [0.1, 0.085, 0.1] });
  const [shaftX, shaftZ] = [0.12, -0.1];
  return join([
    // Trodden earth, which sets it apart from the bare rock.
    part(tube, EARTH, { at: [0, -0.06, 0], size: [0.44, 0.068, 0.44] }),
    // The way into the rock, held up by beams.
    part(rock, STONE.dark, {
      at: [-0.12, 0.03, -0.12],
      turn: [0.4, 0.6, 0],
      size: [0.22, 0.2, 0.17],
    }),
    part(rock, STONE.plain, {
      at: [-0.19, 0.02, -0.07],
      turn: [0, 1.4, 0.3],
      size: [0.12, 0.13, 0.12],
    }),
    part(box, DARK, { at: [-0.105, 0, -0.04], size: [0.06, 0.075, 0.02] }),
    ...[-0.14, -0.07].map((x) =>
      part(box, WOOD.light, { at: [x, 0, -0.026], size: [0.014, 0.085, 0.016] }),
    ),
    part(box, WOOD.light, { at: [-0.105, 0.08, -0.026], size: [0.1, 0.016, 0.018] }),
    // A wheel on tall legs, over the shaft.
    part(box, DARK, { at: [shaftX, 0, shaftZ], size: [0.07, 0.012, 0.07] }),
    ...[-1, 1].flatMap((side) =>
      [-1, 1].map((end) =>
        part(box, WOOD.dark, {
          at: [shaftX + side * 0.05, 0, shaftZ + end * 0.045],
          turn: [end * -0.17, 0, side * 0.19],
          size: [0.014, 0.25, 0.014],
        }),
      ),
    ),
    part(tube, IRON, {
      at: [shaftX, 0.245, shaftZ - 0.008],
      turn: [FLAT, 0, 0],
      size: [0.1, 0.016, 0.1],
    }),
    part(tube, WOOD.cut, {
      at: [shaftX, 0.245, shaftZ - 0.011],
      turn: [FLAT, 0, 0],
      size: [0.07, 0.022, 0.07],
    }),
    part(box, WOOD.dark, { at: [shaftX, 0.01, shaftZ], size: [0.006, 0.24, 0.006] }),
    ...house(0.0, -0.17, 0.1),
    ...(isAtWar
      ? []
      : [...house(0.14, 0.05, -0.5), tent(0.045, -0.02, 0.4), tent(0.07, 0.17, 0), ...haul()]),
  ]);
}

/** What the miners bring up. */
function haul(): BufferGeometry[] {
  return [
    // Rails, and a cart full of stone.
    ...[-0.125, -0.085].map((x) =>
      part(box, IRON, { at: [x, 0, 0.055], size: [0.007, 0.012, 0.17] }),
    ),
    ...[0, 0.045, 0.09, 0.13].map((z) =>
      part(box, WOOD.dark, { at: [-0.105, 0, z], size: [0.07, 0.007, 0.014] }),
    ),
    part(box, WOOD.plain, { at: [-0.105, 0.018, 0.08], size: [0.056, 0.036, 0.075] }),
    ...[-0.02, 0.015].map((z) =>
      part(rock, STONE.light, { at: [-0.105, 0.062, 0.08 + z], turn: [z, 9 * z, 0], size: 0.045 }),
    ),
    // Blocks that are ready to go.
    ...[
      [-0.03, 0, 0.14],
      [0.0, 0, 0.17],
      [-0.015, 0.032, 0.155],
    ].map(([x = 0, y = 0, z = 0]) =>
      part(box, STONE.light, { at: [x, y, z], turn: [0, x * 3, 0], size: [0.05, 0.032, 0.036] }),
    ),
  ];
}

/** A stretch of stone wall, and the teeth on it. */
const stoneWall = (angle: number, tall: number, thick: number, teeth: number) => [
  part(box, STONE.plain, {
    at: at(angle, REACH, -FOOTING),
    turn: [0, angle, 0],
    size: [LENGTH, tall + FOOTING, thick],
  }),
  ...steps(teeth).map((step) =>
    part(box, STONE.light, {
      at: along(angle, REACH + thick * 0.25, step * LENGTH, tall),
      turn: [0, angle, 0],
      size: [LENGTH / teeth / 1.9, 0.032, thick * 0.5],
    }),
  ),
];
const stoneTower = (angle: number, tall: number, wide: number, hasTeeth: boolean) => {
  const [x, , z] = at(angle, REACH / Math.cos(TURN / 2));
  return [
    part(tube, STONE.dark, { at: [x, -FOOTING, z], size: [wide, tall + FOOTING, wide] }),
    part(tube, STONE.light, { at: [x, tall, z], size: [wide * 1.22, 0.026, wide * 1.22] }),
    ...(hasTeeth
      ? Array.from({ length: 5 }, (_, index) => {
          const [dx, , dz] = at((index / 5) * Math.PI * 2, wide * 0.5);
          return part(box, STONE.light, {
            at: [x + dx, tall + 0.026, z + dz],
            turn: [0, (index / 5) * Math.PI * 2, 0],
            size: [wide * 0.3, 0.03, wide * 0.16],
          });
        })
      : []),
  ];
};

const CASTLE: readonly (() => BufferGeometry)[] = [
  // Loose stone, laid as fast as it was carried there.
  () =>
    join([
      ...WALLS.flatMap((angle, wall) =>
        steps(3).map((step, index) => {
          const tall = 0.055 + ((wall * 5 + index * 3) % 4) * 0.011;
          return part(box, [STONE.plain, STONE.dark, STONE.light][(wall + index) % 3] ?? OWN, {
            at: along(angle, REACH, step * LENGTH, -FOOTING),
            turn: [0, angle + (index - 1) * 0.07, 0],
            size: [LENGTH / 2.8, tall + FOOTING, 0.05],
          });
        }),
      ),
      ...[-0.13, 0.13].map((x) =>
        part(rock, STONE.dark, { at: [x, 0.02, REACH], turn: [x, x * 9, 0], size: 0.09 }),
      ),
    ]),
  // Dressed walls at the height of a man, with the scaffolds still up.
  () =>
    join([
      ...WALLS.flatMap((angle) => stoneWall(angle, 0.135, 0.05, 3)),
      ...CORNERS.flatMap((angle, index) =>
        stoneTower(angle, index === 0 || index === SIDES - 1 ? 0.19 : 0.155, 0.085, false),
      ),
      ...[2, 5].flatMap((wall) => {
        const angle = wall * TURN;
        return [
          ...[-0.07, 0.07].map((aside) =>
            part(box, WOOD.light, {
              at: along(angle, REACH + 0.06, aside, -FOOTING),
              size: [0.012, 0.22 + FOOTING, 0.012],
            }),
          ),
          part(box, WOOD.cut, {
            at: along(angle, REACH + 0.05, 0, 0.1),
            turn: [0, angle, 0],
            size: [0.18, 0.01, 0.05],
          }),
        ];
      }),
    ]),
  // Everything a castle has: teeth all around, high towers, a gatehouse and a keep.
  () =>
    join([
      ...WALLS.flatMap((angle) => stoneWall(angle, 0.21, 0.06, 4)),
      ...CORNERS.flatMap((angle, index) => {
        const isGate = index === 0 || index === SIDES - 1;
        return stoneTower(angle, isGate ? 0.31 : index % 2 ? 0.3 : 0.26, 0.105, true);
      }),
      part(box, STONE.dark, { at: [0, 0.16, REACH], size: [LENGTH, 0.09, 0.07] }),
      ...steps(4).map((step) =>
        part(box, STONE.light, {
          at: [step * LENGTH, 0.25, REACH + 0.02],
          size: [0.032, 0.03, 0.03],
        }),
      ),
      // The portcullis is up, for whoever comes home.
      ...steps(4).map((step) =>
        part(box, IRON, { at: [step * 0.13, 0.115, REACH + 0.012], size: [0.01, 0.05, 0.01] }),
      ),
      part(box, STONE.plain, { at: [0, -FOOTING, -0.17], size: [0.17, 0.36 + FOOTING, 0.14] }),
      part(box, STONE.light, { at: [0, 0.36, -0.17], size: [0.195, 0.024, 0.165] }),
      ...[-1, 1].flatMap((side) =>
        [-1, 1].map((end) =>
          part(box, STONE.light, {
            at: [side * 0.08, 0.384, -0.17 + end * 0.065],
            size: [0.036, 0.036, 0.036],
          }),
        ),
      ),
      ...[-0.04, 0.04].map((x) =>
        part(box, DARK, { at: [x, 0.23, -0.098], size: [0.018, 0.05, 0.006] }),
      ),
      ...banner(Math.PI, 0.17, 0.38),
      ...banner(TURN / 2, REACH + 0.02, 0.33),
      ...banner(-TURN / 2, REACH + 0.02, 0.33),
    ]),
];

/** Set upright in the ground, and cut to a point. */
const log = ([x, , z]: readonly [number, number, number], tall: number, wide: number) => [
  part(tube, WOOD.plain, { at: [x, -FOOTING, z], size: [wide, tall + FOOTING, wide] }),
  part(cone, WOOD.cut, { at: [x, tall, z], size: [wide, 0.045, wide] }),
];
/** A spike that leans out over whoever comes near. */
const spike = (angle: number, far: number, aside: number, tall: number, lean: number) => {
  const [x, y, z] = along(angle, far, aside, -0.03);
  const shaft = part(cone, WOOD.cut, { size: [0.032, tall, 0.032] });
  return shaft.rotateX(lean).rotateY(angle).translate(x, y, z);
};
/** Whole logs side by side, each cut to a point and none quite as tall as the next. */
const palisade = (tall: number, count: number) =>
  WALLS.flatMap((angle, wall) =>
    steps(count).flatMap((step, index) =>
      log(
        along(angle, REACH, step * LENGTH),
        tall + ((wall * 7 + index * 5) % 3) * 0.012,
        (LENGTH / count) * 1.05,
      ),
    ),
  );
const lookout = (angle: number, far: number, tall: number) => {
  const [x, , z] = at(angle, far);
  return [
    ...[-1, 1].flatMap((side) =>
      [-1, 1].map((end) =>
        part(box, WOOD.dark, {
          at: [x + side * 0.042, -FOOTING, z + end * 0.042],
          size: [0.016, tall + 0.09 + FOOTING, 0.016],
        }),
      ),
    ),
    part(box, WOOD.light, { at: [x, tall, z], size: [0.12, 0.014, 0.12] }),
    ...[-1, 1].flatMap((side) => [
      part(box, WOOD.plain, { at: [x + side * 0.055, tall + 0.014, z], size: [0.01, 0.034, 0.12] }),
      part(box, WOOD.plain, { at: [x, tall + 0.014, z + side * 0.055], size: [0.12, 0.034, 0.01] }),
    ]),
    part(cone, WOOD.dark, {
      at: [x, tall + 0.09, z],
      turn: [0, Math.PI / 6, 0],
      size: [0.18, 0.075, 0.18],
    }),
  ];
};
/** A pit with stakes in it, half covered with branches. */
const pit = (angle: number) => {
  const [x, , z] = at(angle, REACH + 0.1);
  return [
    part(tube, DARK, { at: [x, 0.004, z], size: [0.1, 0.012, 0.1] }),
    ...[0, 2, 4].map((turn) =>
      part(cone, WOOD.cut, {
        at: [x + Math.sin(turn) * 0.022, 0.01, z + Math.cos(turn) * 0.022],
        size: [0.016, 0.06, 0.016],
      }),
    ),
    ...[-0.02, 0.025].map((aside) =>
      part(box, WOOD.dark, {
        at: [x + aside, 0.016, z - 0.02],
        turn: [0, 0.6 + aside * 9, 0],
        size: [0.012, 0.008, 0.11],
      }),
    ),
  ];
};

const STOCKADE: readonly (() => BufferGeometry)[] = [
  // Crossed stakes on a beam, dragged into a ring.
  () =>
    join(
      WALLS.flatMap((angle) => [
        part(box, WOOD.dark, {
          at: at(angle, REACH, 0.035),
          turn: [0, angle, 0],
          size: [LENGTH * 0.92, 0.022, 0.022],
        }),
        ...steps(5).flatMap((step, index) => [
          spike(
            angle,
            REACH + (index % 2 ? 0.045 : -0.045),
            step * LENGTH * 0.9,
            0.15,
            index % 2 ? -0.8 : 0.8,
          ),
        ]),
      ]),
    ),
  // A palisade, with the first stakes still in front of it.
  () =>
    join([
      ...palisade(0.15, 6),
      ...WALLS.flatMap((angle) => [
        part(box, WOOD.dark, {
          at: at(angle, REACH + 0.022, 0.085),
          turn: [0, angle, 0],
          size: [LENGTH, 0.018, 0.012],
        }),
        ...steps(2).map((step) => spike(angle, REACH + 0.03, step * LENGTH, 0.12, 0.95)),
      ]),
      ...lookout(Math.PI, 0.17, 0.2),
    ]),
  // Taller again, with lookouts, a gate, a hall for its people, and traps for everyone else.
  () =>
    join([
      ...palisade(0.215, 6),
      ...WALLS.flatMap((angle) => [
        ...[0.07, 0.15].map((y) =>
          part(box, WOOD.dark, {
            at: at(angle, REACH + 0.024, y),
            turn: [0, angle, 0],
            size: [LENGTH, 0.018, 0.012],
          }),
        ),
        part(box, WOOD.light, {
          at: at(angle, REACH - 0.045, 0.13),
          turn: [0, angle, 0],
          size: [LENGTH * 0.86, 0.012, 0.055],
        }),
        ...steps(4).map((step) => spike(angle, REACH + 0.03, step * LENGTH, 0.15, 0.9)),
      ]),
      ...[3, 5].flatMap((corner) => lookout((corner - 0.5) * TURN, REACH - 0.02, 0.29)),
      ...[-1, 1].flatMap((side) => log([side * 0.115, 0, REACH], 0.3, 0.05)),
      part(box, WOOD.dark, { at: [0, 0.235, REACH], size: [0.31, 0.026, 0.034] }),
      // A log full of spikes hangs in the gate.
      part(tube, WOOD.plain, {
        at: [-0.075, 0.175, REACH + 0.01],
        turn: [0, 0, -FLAT],
        size: [0.036, 0.15, 0.036],
      }),
      ...[-0.05, 0, 0.05].flatMap((x) =>
        [0, 2.1, 4.2].map((turn) =>
          part(cone, IRON, {
            at: [x, 0.175, REACH + 0.01],
            turn: [turn, 0, 0],
            size: [0.014, 0.046, 0.014],
          }),
        ),
      ),
      ...[-0.06, 0.06].map((x) =>
        part(box, CANVAS, { at: [x, 0.18, REACH + 0.01], size: [0.006, 0.06, 0.006] }),
      ),
      part(box, WOOD.plain, { at: [0, -FOOTING, -0.17], size: [0.21, 0.12 + FOOTING, 0.12] }),
      ...[-1, 1].map((side) =>
        part(box, WOOD.dark, {
          at: [0, 0.105, -0.17 + side * 0.038],
          turn: [side * 0.85, 0, 0],
          size: [0.25, 0.016, 0.115],
        }),
      ),
      part(box, DARK, { at: [0, 0, -0.108], size: [0.045, 0.07, 0.006] }),
      ...pit(TURN * 0.62),
      ...pit(-TURN * 0.62),
      ...banner(Math.PI, 0.17, 0.16),
      ...banner(TURN / 2, REACH + 0.02, 0.27),
      ...banner(-TURN / 2, REACH + 0.02, 0.27),
    ]),
];

/** For each kind of land that is fortified, from the first turn of whoever holds it to the last. */
export const STRONGHOLDS = {
  quarry: CASTLE,
  forest: STOCKADE,
} as const satisfies Record<Walled, readonly (() => BufferGeometry)[]>;
