import { Color, PlaneGeometry, type BufferGeometry } from 'three';
import { join, part, SHAPES } from '@/pallas/scene/shapes';

/*
 * What is put on the land. All of it faces +z, and is white where it takes the color of whoever
 * it belongs to.
 */

const { box, cone, tube, ball, rock } = SHAPES;
const OWN = '#ffffff';
const [BRONZE, SKIN, WOOD, STONE, DARK] = ['#c08a3e', '#c98f66', '#7a5230', '#e6dfce', '#2b2118'];
const FLAT = Math.PI / 2;
/** Brighter than white, because waves are only seen in the low light of a war. */
const [WATER, FOAM] = [new Color(0.35, 0.85, 1.25), new Color(1.9, 2.7, 3.2)];

const hoplite = () => [
  ...[-0.025, 0.025].map((x) => part(box, SKIN, { at: [x, 0, 0], size: [0.03, 0.1, 0.035] })),
  part(cone, OWN, { at: [0, 0.07, 0], size: [0.14, 0.2, 0.13], tint: 1 }),
  part(box, BRONZE, { at: [0, 0.14, 0], size: [0.09, 0.07, 0.07] }),
  part(ball, SKIN, { at: [0, 0.245, 0.005], size: 0.075 }),
  part(ball, BRONZE, { at: [0, 0.258, -0.004], size: [0.09, 0.085, 0.095] }),
  part(box, OWN, { at: [0, 0.29, -0.015], size: [0.018, 0.05, 0.12], tint: 1 }),
  part(tube, OWN, {
    at: [-0.055, 0.15, 0.06],
    turn: [FLAT, 0, 0],
    size: [0.14, 0.02, 0.14],
    tint: 1,
  }),
  part(tube, BRONZE, { at: [-0.055, 0.15, 0.08], turn: [FLAT, 0, 0], size: [0.05, 0.012, 0.05] }),
];
const spear = (tilt: number) => [
  part(tube, WOOD, { at: [0.075, 0.02, 0.02], turn: [tilt, 0, 0], size: [0.012, 0.42, 0.012] }),
  part(cone, STONE, {
    at: [0.075, 0.02 + 0.42 * Math.cos(tilt), 0.02 + 0.42 * Math.sin(tilt)],
    turn: [tilt, 0, 0],
    size: [0.03, 0.06, 0.03],
  }),
];

const legs = (color: string, x: number, z: number, tall: number) =>
  [-1, 1].flatMap((side) =>
    [-1, 1].map((end) =>
      part(box, color, { at: [side * x, 0, end * z], size: [0.025, tall, 0.025] }),
    ),
  );

/** A ridge of water, lower and further back toward its ends. */
function swell(depth: number): BufferGeometry {
  const shape = new PlaneGeometry(1, 2, 14, 6).rotateX(-FLAT);
  const position = shape.getAttribute('position');
  for (let index = 0; index < position.count; index++) {
    const [x, across] = [position.getX(index), position.getZ(index)];
    const share = 1 - (2 * x) ** 2;
    position.setY(index, share * (1 - across ** 2));
    position.setZ(index, (across * depth * Math.sqrt(share)) / 2 - x * x * 0.5);
  }
  return shape;
}

/** Drawn many times over, and those that belong to someone in the color of their owner. */
export const TROOPS = {
  hoplite: () => join([...hoplite(), ...spear(0.12)]),
  rider: () =>
    join([
      ...[-0.05, 0.05].flatMap((x) =>
        [-0.1, 0.1].map((z) => part(box, '#4b3322', { at: [x, 0, z], size: [0.03, 0.14, 0.03] })),
      ),
      part(box, '#6b4a30', { at: [0, 0.12, 0], size: [0.12, 0.1, 0.3] }),
      part(box, '#6b4a30', { at: [0, 0.18, 0.13], turn: [0.6, 0, 0], size: [0.06, 0.16, 0.08] }),
      part(box, '#5a3d27', { at: [0, 0.29, 0.22], turn: [0.4, 0, 0], size: [0.055, 0.06, 0.14] }),
      part(cone, DARK, {
        at: [0, 0.2, -0.15],
        turn: [Math.PI * 0.8, 0, 0],
        size: [0.04, 0.16, 0.04],
        sway: 0.2,
      }),
      ...hoplite().map((each) => each.translate(0, 0.14, -0.02)),
      ...spear(1.25).map((each) => each.translate(0, 0.24, -0.02)),
    ]),
  ship: () =>
    join([
      part(box, WOOD, { size: [0.22, 0.12, 0.8] }),
      part(cone, WOOD, { at: [0, 0.06, 0.38], turn: [FLAT, 0, 0], size: [0.24, 0.26, 0.14] }),
      part(cone, BRONZE, { at: [0, 0.03, 0.55], turn: [FLAT, 0, 0], size: [0.07, 0.18, 0.07] }),
      part(box, WOOD, { at: [0, 0.08, -0.42], turn: [-0.5, 0, 0], size: [0.06, 0.3, 0.05] }),
      part(tube, WOOD, { at: [0, 0.1, 0], size: [0.025, 0.62, 0.025] }),
      part(box, OWN, { at: [0, 0.3, 0.02], size: [0.5, 0.34, 0.02], sway: 0.06, tint: 1 }),
      ...[-0.25, -0.1, 0.05, 0.2].flatMap((z) =>
        [-1, 1].map((side) =>
          part(box, '#a27a4c', {
            at: [side * 0.2, 0.02, z],
            turn: [0, 0, side * 0.4],
            size: [0.22, 0.015, 0.02],
          }),
        ),
      ),
    ]),
  /** Marks who holds a zone, from far off. */
  standard: () =>
    join([
      part(tube, WOOD, { size: [0.02, 0.62, 0.02] }),
      part(ball, BRONZE, { at: [0, 0.64, 0], size: 0.05 }),
      part(box, OWN, { at: [0.12, 0.38, 0], size: [0.22, 0.2, 0.012], tint: 1, sway: 0.22 }),
    ]),
  arrow: () =>
    join([
      part(tube, WOOD, { turn: [FLAT, 0, 0], size: [0.012, 0.2, 0.012] }),
      part(cone, STONE, { at: [0, 0, 0.2], turn: [FLAT, 0, 0], size: [0.03, 0.05, 0.03] }),
    ]),
  boulder: () => part(rock, '#8f959e', { size: 0.2 }),
  /** Too small to be anyone in particular. */
  citizen: () =>
    join([
      part(cone, OWN, { size: [0.055, 0.09, 0.055], tint: 0.75 }),
      part(ball, SKIN, { at: [0, 0.097, 0], size: 0.038 }),
    ]),
  sheep: () =>
    join([
      ...legs('#4a4436', 0.035, 0.05, 0.07),
      part(ball, '#f7f2e4', { at: [0, 0.12, 0], size: [0.14, 0.13, 0.19] }),
      part(ball, '#4a4436', { at: [0, 0.14, 0.11], size: [0.07, 0.075, 0.09] }),
    ]),
  pig: () =>
    join([
      ...legs('#c98a80', 0.03, 0.045, 0.045),
      part(ball, '#e6a79c', { at: [0, 0.08, 0], size: [0.1, 0.09, 0.17] }),
      part(ball, '#e6a79c', { at: [0, 0.085, 0.09], size: 0.07 }),
      part(tube, '#c97f74', {
        at: [0, 0.082, 0.115],
        turn: [FLAT, 0, 0],
        size: [0.03, 0.02, 0.03],
      }),
    ]),
  cow: () =>
    join([
      ...legs('#5b3b26', 0.04, 0.08, 0.09),
      part(ball, '#8a5a38', { at: [0, 0.135, 0], size: [0.145, 0.135, 0.27] }),
      part(ball, '#f0e6d2', { at: [0.03, 0.15, -0.04], size: [0.1, 0.11, 0.12] }),
      part(ball, '#8a5a38', { at: [0, 0.18, 0.115], size: [0.08, 0.09, 0.11] }),
      part(ball, '#8a5a38', { at: [0, 0.195, 0.16], size: [0.075, 0.075, 0.09] }),
      part(ball, '#f0d9c4', { at: [0, 0.18, 0.2], size: [0.055, 0.045, 0.045] }),
      ...[-1, 1].flatMap((side) => [
        part(ball, '#6f472b', {
          at: [side * 0.048, 0.205, 0.135],
          turn: [0, 0, side * -0.4],
          size: [0.05, 0.022, 0.028],
        }),
        part(cone, '#efe4c8', {
          at: [side * 0.022, 0.222, 0.145],
          turn: [0, 0, side * -0.6],
          size: [0.016, 0.04, 0.016],
        }),
      ]),
      part(tube, '#5b3b26', {
        at: [0, 0.07, -0.135],
        turn: [0.12, 0, 0],
        size: [0.012, 0.09, 0.012],
      }),
    ]),
  /** Dug into open land by whoever holds it: a dark ditch behind a bank of earth. */
  trench: () =>
    join([
      part(box, '#2a1d12', { size: [0.44, 0.012, 0.07] }),
      ...[-0.17, -0.06, 0.05, 0.16].map((x, index) =>
        part(ball, index % 2 ? '#7a5c39' : '#6b4f30', {
          at: [x, 0.012, 0.062],
          size: [0.15, 0.065, 0.07],
        }),
      ),
      ...[-0.15, 0, 0.15].map((x) =>
        part(cone, WOOD, { at: [x, 0.01, 0.1], turn: [0.7, 0, 0], size: [0.018, 0.13, 0.018] }),
      ),
    ]),
  wave: () =>
    join([
      part(swell(0.3), WATER, { size: [0.72, 0.07, 1] }),
      part(swell(0.1), FOAM, { at: [0, 0.012, 0.012], size: [0.58, 0.07, 1] }),
    ]),
  /** All that is seen of a shark. */
  fin: () =>
    join([
      part(cone, '#5a6672', { turn: [-0.45, 0, 0], size: [0.035, 0.2, 0.16] }),
      part(cone, '#5a6672', { at: [0, 0, -0.24], turn: [-0.5, 0, 0], size: [0.02, 0.1, 0.07] }),
    ]),
} satisfies Record<string, () => BufferGeometry>;
export type Troop = keyof typeof TROOPS;

/** Put in place one by one. */
export const PIECES = {
  hoplite: () => join([...hoplite(), ...spear(0.12)].map((each) => each.scale(1.5, 1.5, 1.5))),
  priest: () =>
    join([
      part(cone, OWN, { size: [0.24, 0.4, 0.24], tint: 1 }),
      part(ball, SKIN, { at: [0, 0.41, 0], size: 0.12 }),
      part(tube, '#e0b252', { at: [0, 0.45, 0], size: [0.13, 0.025, 0.13] }),
    ]),
} satisfies Record<string, () => BufferGeometry>;
export type Piece = keyof typeof PIECES;

/** The low wall between two zones, from its middle. */
export const rampart = (length: number) =>
  join([
    part(box, '#1d1710', { size: [length, 0.075, 0.05] }),
    part(box, '#5b4a35', { at: [0, 0.075, 0], size: [length, 0.02, 0.03] }),
  ]);
