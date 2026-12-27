import { Quaternion, Vector3 } from 'three';

/*
 * Two dice that are shaken, thrown, and come to rest as real ones would. The rules have already
 * rolled, so the throw is worked out first, and then the faces are put on so that the right one is
 * up. One unit is the edge of a die, y is up, and z points toward the viewer.
 */

export interface Pose {
  at: Vector3;
  turn: Quaternion;
}
export interface Throw {
  /** A pose for each die, `FRAMES` times a second. */
  frames: Pose[][];
  /** How each die's faces are turned, for the number that was rolled to end up on top. */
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
const TRAY = { x: 4.4, z: 3.6 };
const BOUNCE = 0.38;
const GRIP = 0.4;
/** Resistance to being spun, for a cube with a mass of one. */
const INERTIA = 1 / 6;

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

/** How strongly things fall after so many seconds. */
export const gravityAt = (seconds: number) =>
  GRAVITY * Math.min(Math.exp(HASTE * Math.max(0, seconds - PATIENCE)), HEAVIEST);

interface Body extends Pose {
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
    return { at: at.clone(), turn: turn.normalize(), speed: new Vector3(), spin: any(14) };
  });
  const frames: Pose[][] = [];
  const keep = () =>
    void frames.push(bodies.map(({ at, turn }) => ({ at: at.clone(), turn: turn.clone() })));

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
    keep();
  }
  const aim = between(-2.2, 2.2);
  for (const body of bodies) {
    body.speed.set(aim + between(-1, 1), between(4, 6), between(-13, -10));
    body.spin.set(between(-18, -9), between(-6, 6), between(-9, 9));
  }
  const step = 1 / (FRAMES * STEPS);
  let calm = 0;
  while (frames.length < LONGEST * FRAMES && calm < 6) {
    for (let part = 0; part < STEPS; part++) {
      const gravity = gravityAt(frames.length / FRAMES);
      for (const body of bodies) fall(body, step, gravity);
      collide(bodies);
    }
    keep();
    calm = bodies.every(isAtRest) ? calm + 1 : 0;
  }
  layFlat(bodies, keep);

  const faces = bodies.map(({ turn }, index) => {
    const top = UP.clone().applyQuaternion(turn.clone().invert()).round();
    const face = FACES.find(({ value }) => value === values[index]) ?? FACES[0];
    return turnTo(face?.normal ?? UP, top);
  });
  return { frames, faces, seconds: frames.length / FRAMES };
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
  const walls: [Vector3, number][] = [
    [UP, 0],
    [new Vector3(1, 0, 0), -TRAY.x],
    [new Vector3(-1, 0, 0), -TRAY.x],
    [new Vector3(0, 0, 1), -TRAY.z],
    [new Vector3(0, 0, -1), -TRAY.z],
  ];
  for (const [normal, edge] of walls) {
    let deepest = 0;
    const arms = CORNERS.map((corner) => corner.clone().applyQuaternion(body.turn));
    // Which corners touch is settled before any of them pushes back.
    const touching = arms.filter((arm) => arm.dot(normal) + body.at.dot(normal) < edge);
    for (const arm of touching) {
      deepest = Math.max(deepest, edge - arm.dot(normal) - body.at.dot(normal));
      push(body, arm, normal, gravity * step);
    }
    body.at.addScaledVector(normal, deepest * 0.6);
  }
}

/** One corner against a surface: it bounces, and the surface grips it. */
function push(body: Body, arm: Vector3, normal: Vector3, rest: number): void {
  const speed = body.spin.clone().cross(arm).add(body.speed);
  const into = speed.dot(normal);
  if (into >= 0) return;
  // What only gravity did in this step does not bounce, or nothing would ever lie still.
  const bounce = -into > rest * 6 ? BOUNCE : 0;
  const mass = (along: Vector3) => 1 / (1 + arm.clone().cross(along).lengthSq() / INERTIA);
  const force = -(1 + bounce) * into * mass(normal);
  const slide = speed.addScaledVector(normal, -into);
  const impulse = normal.clone().multiplyScalar(force);
  const sliding = slide.length();
  if (sliding > 1e-6) {
    slide.divideScalar(sliding);
    impulse.addScaledVector(slide, -Math.min(GRIP * force, sliding * mass(slide)));
  }
  body.speed.add(impulse);
  body.spin.add(arm.clone().cross(impulse).divideScalar(INERTIA));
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

/** How a die would have to turn for the face that is nearly up to be exactly so. */
function levelled(turn: Quaternion): Quaternion {
  const up = UP.clone().applyQuaternion(turn.clone().invert());
  const face = FACES.reduce((best, each) =>
    each.normal.dot(up) > best.normal.dot(up) ? each : best,
  );
  const now = face.normal.clone().applyQuaternion(turn);
  return new Quaternion().setFromUnitVectors(now, UP).multiply(turn).normalize();
}
const isAtRest = ({ at, turn, speed, spin }: Body) =>
  speed.length() < 0.7 && spin.length() < 1.6 && at.y < 0.56 && turn.angleTo(levelled(turn)) < 0.08;

function layFlat(bodies: Body[], keep: () => void): void {
  const goals = bodies.map(({ turn }) => levelled(turn));
  for (let frame = 1; frame <= 4; frame++) {
    bodies.forEach((body, index) => {
      body.turn.slerp(goals[index] ?? body.turn, frame / 4);
      body.at.y += (0.5 - body.at.y) * (frame / 4);
    });
    keep();
  }
}

/** The turn of a whole die that brings one of its faces to where another is. */
function turnTo(from: Vector3, to: Vector3): Quaternion {
  return new Quaternion().setFromUnitVectors(from, to);
}
