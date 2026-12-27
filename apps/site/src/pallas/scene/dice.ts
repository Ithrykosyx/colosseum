import { Quaternion, Vector3 } from 'three';

/*
 * Two dice that are shaken, thrown, and come to rest as real ones would, and a coin that is flipped.
 * The rules have already rolled, so the throw is worked out first, and then the faces are put on so
 * that the right one is up. One unit is the edge of a die or the width of the coin, y is up, and z
 * points toward the viewer.
 */

export interface Pose {
  at: Vector3;
  turn: Quaternion;
}
export interface Throw {
  /** A pose for each die, or for the coin, `FRAMES` times a second. */
  frames: Pose[][];
  /** How the faces of each are turned, for what was rolled to end up on top. */
  faces: Quaternion[];
  seconds: number;
}

export const FRAMES = 60;
const STEPS = 4;
export const SHAKE = 0.45;
/** Past this many seconds gravity grows, again and again by the same factor, so no throw drags on. */
const PATIENCE = 1.5;
const LONGEST = 2.3;
const GRAVITY = 42;
const HASTE = 5;
/** Any more, and they would sink into the table between two steps. */
const HEAVIEST = 12;
const BOUNCE = 0.38;
const GRIP = 0.4;
/** Corners this close to the table are on it. */
const NEAR = 0.06;
const UP = new Vector3(0, 1, 0);
const CORNERS = [-0.5, 0.5].flatMap((x) =>
  [-0.5, 0.5].flatMap((y) => [-0.5, 0.5].map((z) => new Vector3(x, y, z))),
);
/** Where each number is on a die. Opposite faces add up to seven. */
export const FACES: readonly { value: number; normal: Vector3 }[] = [
  { value: 1, normal: new Vector3(0, 1, 0) },
  { value: 2, normal: new Vector3(0, 0, 1) },
  { value: 3, normal: new Vector3(1, 0, 0) },
  { value: 4, normal: new Vector3(-1, 0, 0) },
  { value: 5, normal: new Vector3(0, 0, -1) },
  { value: 6, normal: new Vector3(0, -1, 0) },
];

/** A thing that can be thrown. Everything has a mass of one. */
interface Shape {
  /** What can touch the table: as many corners around the top as around the bottom. */
  corners: readonly Vector3[];
  /** The directions that can end up on top. */
  tops: readonly Vector3[];
  /** Resistance to being spun. */
  inertia: number;
  /** How high its middle is when it lies flat. */
  half: number;
  /** How far from the middle the walls are that keep it in sight. */
  tray: { x: number; z: number };
}
const DIE: Shape = {
  corners: CORNERS,
  tops: FACES.map(({ normal }) => normal),
  inertia: 1 / 6,
  half: 0.5,
  tray: { x: 4.4, z: 3.6 },
};
/** How thick a coin is. */
export const THICK = 0.08;
const COIN: Shape = {
  corners: [-THICK / 2, THICK / 2].flatMap((y) =>
    Array.from({ length: 16 }, (_, index) => {
      const angle = (index / 8) * Math.PI;
      return new Vector3(Math.cos(angle) / 2, y, Math.sin(angle) / 2);
    }),
  ),
  tops: [UP, UP.clone().negate()],
  inertia: 1 / 16,
  half: THICK / 2,
  tray: { x: 1.3, z: 0.9 },
};
/** A coin falls slower than dice do, to be in the air for about a second. */
const TOSS = { gravity: 23, up: 11.5, patience: 1.6, longest: 2.8 };

/** How strongly things fall after so many seconds. */
export const gravityAt = (seconds: number) =>
  GRAVITY * Math.min(Math.exp(HASTE * Math.max(0, seconds - PATIENCE)), HEAVIEST);

interface Body extends Pose {
  shape: Shape;
  speed: Vector3;
  spin: Vector3;
}

export function throwDice(values: readonly number[], random: () => number): Throw {
  const between = (low: number, high: number) => low + (high - low) * random();
  const any = (size: number) =>
    new Vector3(between(-size, size), between(-size, size), between(-size, size));
  const hand = values.map((_, index) => new Vector3(index * 1.5 - 0.75, 1.9, 3.1));
  const bodies = hand.map((at): Body => {
    const turn = new Quaternion(between(-1, 1), between(-1, 1), between(-1, 1), between(-1, 1));
    return {
      shape: DIE,
      at: at.clone(),
      turn: turn.normalize(),
      speed: new Vector3(),
      spin: any(14),
    };
  });
  const frames: Pose[][] = [];

  // In the hand: harder and harder, back and forth.
  for (let frame = 0; frame < SHAKE * FRAMES; frame++) {
    const time = frame / FRAMES;
    const force = 0.08 + 0.3 * (time / SHAKE);
    bodies.forEach((body, index) => {
      const beat = time * 46 + index * 2.1;
      body.at.copy(hand[index] ?? body.at);
      body.at.add(
        new Vector3(Math.sin(beat), Math.cos(beat * 1.3), Math.sin(beat * 0.7)).multiplyScalar(
          force,
        ),
      );
      rotate(body, 1 / FRAMES);
    });
    keep(frames, bodies);
  }
  const aim = between(-2.2, 2.2);
  for (const body of bodies) {
    body.speed.set(aim + between(-1, 1), between(4, 6), between(-13, -10));
    body.spin.set(between(-18, -9), between(-6, 6), between(-9, 9));
  }
  letFall(frames, bodies, gravityAt, LONGEST);

  const faces = bodies.map(({ turn }, index) => {
    const face = FACES.find(({ value }) => value === values[index]) ?? FACES[0];
    return turnTo(face?.normal ?? UP, topOf(turn));
  });
  return { frames, faces, seconds: frames.length / FRAMES };
}

/** A coin that is flicked up, turns over in the air, and lands on the side it is told to. */
export function flipCoin(isHeads: boolean, random: () => number): Throw {
  const between = (low: number, high: number) => low + (high - low) * random();
  const coin: Body = {
    shape: COIN,
    at: new Vector3(0, 0.6, 0.4),
    turn: new Quaternion(),
    speed: new Vector3(between(-0.4, 0.4), TOSS.up, between(-0.6, -0.2)),
    spin: new Vector3(-between(26, 34), between(-1.5, 1.5), between(-2, 2)),
  };
  const frames: Pose[][] = [];
  keep(frames, [coin]);
  const pull = (seconds: number) =>
    TOSS.gravity * Math.min(Math.exp(HASTE * Math.max(0, seconds - TOSS.patience)), HEAVIEST);
  letFall(frames, [coin], pull, TOSS.longest);
  const isRight = topOf(coin.turn).y > 0 === isHeads;
  // Turned over from top to bottom, as a coin is.
  const faces = [new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), isRight ? 0 : Math.PI)];
  return { frames, faces, seconds: frames.length / FRAMES };
}

const keep = (frames: Pose[][], bodies: readonly Body[]) =>
  void frames.push(bodies.map(({ at, turn }) => ({ at: at.clone(), turn: turn.clone() })));
/** Which way of its own is up. */
const topOf = (turn: Quaternion) => UP.clone().applyQuaternion(turn.clone().invert()).round();

/** Goes on until everything lies still, or for as long as it may take. */
function letFall(
  frames: Pose[][],
  bodies: Body[],
  gravityAfter: (seconds: number) => number,
  longest: number,
): void {
  const step = 1 / (FRAMES * STEPS);
  let calm = 0;
  while (frames.length < longest * FRAMES && calm < 6) {
    for (let part = 0; part < STEPS; part++) {
      const gravity = gravityAfter(frames.length / FRAMES);
      for (const body of bodies) fall(body, step, gravity);
      collide(bodies);
    }
    keep(frames, bodies);
    calm = bodies.every(isAtRest) ? calm + 1 : 0;
  }
  layFlat(frames, bodies);
}

function rotate(body: Body, seconds: number): void {
  const angle = body.spin.length() * seconds;
  if (angle === 0) return;
  const by = new Quaternion().setFromAxisAngle(body.spin.clone().normalize(), angle);
  body.turn.premultiply(by).normalize();
}

function fall(body: Body, step: number, gravity: number): void {
  body.speed.y -= gravity * step;
  body.at.addScaledVector(body.speed, step);
  rotate(body, step);
  const { tray } = body.shape;
  const walls: [Vector3, number][] = [
    [UP, 0],
    [new Vector3(1, 0, 0), -tray.x],
    [new Vector3(-1, 0, 0), -tray.x],
    [new Vector3(0, 0, 1), -tray.z],
    [new Vector3(0, 0, -1), -tray.z],
  ];
  for (const [normal, edge] of walls) {
    let deepest = 0;
    const arms = body.shape.corners.map((corner) => corner.clone().applyQuaternion(body.turn));
    // Which corners touch is settled before any of them pushes back.
    const touching = arms.filter((arm) => arm.dot(normal) + body.at.dot(normal) < edge);
    for (const arm of touching) {
      deepest = Math.max(deepest, edge - arm.dot(normal) - body.at.dot(normal));
      push(body, arm, normal, gravity * step);
    }
    body.at.addScaledVector(normal, deepest * 0.6);
  }
  const { corners } = body.shape;
  const low = corners.filter((corner) => {
    return corner.clone().applyQuaternion(body.turn).y + body.at.y < NEAR;
  });
  if (low.length >= corners.length / 2) scrape(body, GRIP * gravity * step);
}

/** The table holds back whatever lies on a whole face, which its corners alone hardly feel. */
function scrape({ speed, spin }: Body, by: number): void {
  const along = Math.hypot(speed.x, speed.z);
  const left = along > by ? 1 - by / along : 0;
  speed.x *= left;
  speed.z *= left;
  spin.y -= Math.sign(spin.y) * Math.min(Math.abs(spin.y), by * 2);
}

/** One corner against a surface: it bounces, and the surface grips it. */
function push(body: Body, arm: Vector3, normal: Vector3, rest: number): void {
  const speed = body.spin.clone().cross(arm).add(body.speed);
  const into = speed.dot(normal);
  if (into >= 0) return;
  // What only gravity did in this step does not bounce, or nothing would ever lie still.
  const bounce = -into > rest * 6 ? BOUNCE : 0;
  const { inertia } = body.shape;
  const mass = (along: Vector3) => 1 / (1 + arm.clone().cross(along).lengthSq() / inertia);
  const force = -(1 + bounce) * into * mass(normal);
  const slide = speed.addScaledVector(normal, -into);
  const impulse = normal.clone().multiplyScalar(force);
  const sliding = slide.length();
  if (sliding > 1e-6) {
    slide.divideScalar(sliding);
    impulse.addScaledVector(slide, -Math.min(GRIP * force, sliding * mass(slide)));
  }
  body.speed.add(impulse);
  body.spin.add(arm.clone().cross(impulse).divideScalar(inertia));
}

/** The dice knock each other apart, as if they were balls. */
function collide([one, other]: Body[]): void {
  if (!one || !other) return;
  const apart = one.at.clone().sub(other.at);
  const far = apart.length();
  const near = 1.35;
  if (far >= near || far === 0) return;
  apart.divideScalar(far);
  one.at.addScaledVector(apart, (near - far) / 2);
  other.at.addScaledVector(apart, (far - near) / 2);
  const into = one.speed.clone().sub(other.speed).dot(apart);
  if (into >= 0) return;
  one.speed.addScaledVector(apart, -into * 0.75);
  other.speed.addScaledVector(apart, into * 0.75);
}

/** How it would have to turn for the side that is nearly up to be exactly so. */
function levelled({ turn, shape }: Body): Quaternion {
  const up = UP.clone().applyQuaternion(turn.clone().invert());
  const top = shape.tops.reduce((best, each) => (each.dot(up) > best.dot(up) ? each : best));
  const now = top.clone().applyQuaternion(turn);
  return new Quaternion().setFromUnitVectors(now, UP).multiply(turn).normalize();
}
const isAtRest = (body: Body) =>
  body.speed.length() < 0.2 &&
  body.spin.length() < 1.6 &&
  body.at.y < body.shape.half + 0.06 &&
  body.turn.angleTo(levelled(body)) < 0.08;

function layFlat(frames: Pose[][], bodies: Body[]): void {
  const goals = bodies.map(levelled);
  for (let frame = 1; frame <= 4; frame++) {
    bodies.forEach((body, index) => {
      body.turn.slerp(goals[index] ?? body.turn, frame / 4);
      body.at.y += (body.shape.half - body.at.y) * (frame / 4);
    });
    keep(frames, bodies);
  }
}

/** The turn of a whole die that brings one of its faces to where another is. */
function turnTo(from: Vector3, to: Vector3): Quaternion {
  return new Quaternion().setFromUnitVectors(from, to);
}
