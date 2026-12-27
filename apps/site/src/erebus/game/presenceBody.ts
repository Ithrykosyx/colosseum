import { Matrix4, Quaternion, Ray, Vector3 } from 'three';
import { ConvexHull, type Face } from 'three/addons/math/ConvexHull.js';

/**
 * The presence as seen by a ray: a jointed human figure in its own space, facing -Z, with its
 * origin mid-body. It is only ever perceived as a hole, so this outline is its whole appearance.
 */

type Part =
  | { kind: 'bone'; start: Vector3; end: Vector3; radius: number }
  | { kind: 'hull'; hull: ConvexHull; centre: Vector3; rotation: Quaternion };

const HIP = { x: 0.104, y: -0.02 };
const SHOULDER = { x: 0.192, y: 0.455 };
const THIGH = 0.44;
const SHIN = 0.46;
const UPPER_ARM = 0.27;
const FOREARM = 0.25;
const HAND = 0.095;
const BOUNDING_RADIUS = 1.15;

/** Three rectangles, `h` above, level with and below the centre, wrapped in one convex shape. */
function hull(h: number, top: [number, number], mid: [number, number], bottom: [number, number]) {
  const corners = (
    [
      [h, top],
      [0, mid],
      [-h, bottom],
    ] as const
  ).flatMap(([y, [w, d]]) =>
    [
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d],
    ].map(([x = 0, z = 0]) => new Vector3(x, y, z)),
  );
  return new ConvexHull().setFromPoints(corners);
}

const CHEST = hull(0.14, [0.204, 0.178], [0.189, 0.172], [0.145, 0.149]);
const WAIST = hull(0.1, [0.13, 0.139], [0.124, 0.132], [0.139, 0.142]);
const PELVIS = hull(0.1, [0.147, 0.152], [0.154, 0.157], [0.156, 0.158]);
const PALM = hull(0.045, [0.037, 0.017], [0.038, 0.018], [0.03, 0.015]);

/** A capsule of a fixed overall length centred between two joints. */
export function bone(a: Vector3, b: Vector3, radius: number, length = a.distanceTo(b)): Part {
  const half = Math.max(length / 2 - radius, 0);
  const centre = a.clone().add(b).multiplyScalar(0.5);
  const along = b.clone().sub(a).normalize().multiplyScalar(half);
  return { kind: 'bone', start: centre.clone().sub(along), end: centre.add(along), radius };
}

export function joint(at: Vector3, radius: number): Part {
  return { kind: 'bone', start: at, end: at, radius };
}

function basisAlong(y: Vector3): { x: Vector3; z: Vector3 } {
  const reference = Math.abs(y.z) > 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 0, -1);
  const x = reference.cross(y).normalize();
  return { x, z: new Vector3().crossVectors(x, y).normalize() };
}

/** Swings down from a joint by `angle`, leaning outward by `splay`. */
function limbDirection(splay: number, angle: number): Vector3 {
  return new Vector3(splay, -Math.cos(angle), Math.sin(angle)).normalize();
}

function leg(side: number, swing: number, gait: number, lift: number): Part[] {
  const thighAngle = 0.46 * Math.sin(swing) * gait;
  // Never negative: a knee that bends backwards gives the whole figure away.
  const kneeBend = 0.05 + Math.max(0, 0.85 * Math.sin(swing + 1.1)) * gait;
  const hip = new Vector3(side * HIP.x, HIP.y + lift, 0);
  const knee = hip.clone().addScaledVector(limbDirection(side * -0.02, thighAngle), THIGH);
  const ankle = knee
    .clone()
    .addScaledVector(limbDirection(side * -0.02, thighAngle - kneeBend), SHIN);
  return [joint(hip, 0.088), bone(hip, knee, 0.076), joint(knee, 0.068), bone(knee, ankle, 0.056)];
}

function arm(side: number, swing: number, gait: number, lift: number): Part[] {
  const upperAngle = -0.34 * Math.sin(swing) * gait;
  const elbowBend = 0.22 + Math.max(0, 0.3 * Math.sin(swing + Math.PI / 2)) * gait;
  const yoke = new Vector3(0, 0.5 + lift, 0);
  const shoulder = new Vector3(side * SHOULDER.x, SHOULDER.y + lift, 0);
  const elbow = shoulder.clone().addScaledVector(limbDirection(side * 0.11, upperAngle), UPPER_ARM);
  const down = limbDirection(side * 0.044, upperAngle + elbowBend);
  const wrist = elbow.clone().addScaledVector(down, FOREARM);

  const { x, z } = basisAlong(down);
  const tip = wrist.clone().addScaledVector(down, HAND);
  const fingers = [-1.5, -0.5, 0.5, 1.5].map((offset) => {
    const base = tip.clone().addScaledVector(x, offset * 0.023);
    // A slight curl; dead-straight fingers read as a rake.
    return bone(
      base,
      base.clone().addScaledVector(down, 0.052).addScaledVector(z, 0.014),
      0.0125,
      0.052,
    );
  });
  const thumbBase = wrist
    .clone()
    .addScaledVector(down, 0.022)
    .addScaledVector(x, side * -0.03);
  const thumbDirection = down
    .clone()
    .multiplyScalar(0.6)
    .addScaledVector(z, 0.55)
    .addScaledVector(x, side * -0.35)
    .normalize();

  return [
    bone(yoke, shoulder, 0.068, 0.2),
    joint(shoulder, 0.062),
    bone(shoulder, elbow, 0.053),
    joint(elbow, 0.054),
    bone(elbow, wrist, 0.044),
    joint(wrist, 0.042),
    {
      kind: 'hull',
      hull: PALM,
      centre: wrist.clone().addScaledVector(down, HAND * 0.45),
      rotation: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, down, z)),
    },
    ...fingers,
    bone(thumbBase, thumbBase.clone().addScaledVector(thumbDirection, 0.05), 0.0155),
  ];
}

/** `phase` is the point in the walk cycle, in radians; `gait` fades from standing to walking. */
export function posePresence(phase: number, gait: number): Part[] {
  const lift = 0.022 * gait * Math.cos(phase * 2);
  const upright = new Quaternion();
  const at = (y: number) => new Vector3(0, y, 0);
  return [
    { kind: 'hull', hull: CHEST, centre: at(0.34 + lift), rotation: upright },
    { kind: 'hull', hull: WAIST, centre: at(0.12 + lift * 0.92), rotation: upright },
    { kind: 'hull', hull: PELVIS, centre: at(-0.04 + lift * 0.85), rotation: upright },
    bone(at(0.47 + lift), at(0.575 + lift), 0.058),
    joint(at(0.575 + lift), 0.062),
    bone(at(0.645 + lift), at(0.755 + lift), 0.091, 0.215),
    ...[-1, 1].flatMap((side) => {
      const swing = phase + (side === 1 ? Math.PI : 0);
      return [...leg(side, swing, gait, lift), ...arm(side, swing, gait, lift)];
    }),
  ];
}

/** Distance along a normalized ray to a capsule, or Infinity. */
export function rayToCapsule(ray: Ray, start: Vector3, end: Vector3, radius: number): number {
  const axis = end.clone().sub(start);
  const fromStart = ray.origin.clone().sub(start);
  const axisSq = axis.lengthSq();
  const axisDotRay = axis.dot(ray.direction);
  const axisDotFrom = axis.dot(fromStart);
  const a = axisSq - axisDotRay * axisDotRay;
  const cap = (centre: Vector3) => {
    const from = ray.origin.clone().sub(centre);
    const b = from.dot(ray.direction);
    const discriminant = b * b - from.lengthSq() + radius * radius;
    const distance = -b - Math.sqrt(Math.max(discriminant, 0));
    return discriminant >= 0 && distance >= 0 ? distance : Infinity;
  };

  if (a > 1e-10) {
    const rayDotFrom = ray.direction.dot(fromStart);
    const b = axisSq * rayDotFrom - axisDotFrom * axisDotRay;
    const c = axisSq * fromStart.lengthSq() - axisDotFrom ** 2 - radius * radius * axisSq;
    const discriminant = b * b - a * c;
    if (discriminant < 0) return Infinity;
    const distance = (-b - Math.sqrt(discriminant)) / a;
    const along = axisDotFrom + distance * axisDotRay;
    if (along > 0 && along < axisSq) return distance >= 0 ? distance : Infinity;
  }
  return Math.min(cap(start), cap(end));
}

function rayToHull(ray: Ray, part: Extract<Part, { kind: 'hull' }>) {
  const toLocal = part.rotation.clone().invert();
  const local = new Ray(
    ray.origin.clone().sub(part.centre).applyQuaternion(toLocal),
    ray.direction.clone().applyQuaternion(toLocal),
  );
  const point = new Vector3();
  if (!part.hull.intersectRay(local, point)) return null;
  // The face struck is the one the point lies on, so the one it is furthest out from.
  const height = (face: Face) => face.normal.dot(point) - face.constant;
  const face = part.hull.faces.reduce((best, next) => (height(next) > height(best) ? next : best));
  return {
    distance: point.distanceTo(local.origin),
    normal: face.normal.clone().applyQuaternion(part.rotation),
  };
}

/** Nearest part of a posed figure along a ray given in the figure's own space. */
export function castAtFigure(
  parts: readonly Part[],
  ray: Ray,
  range: number,
): { distance: number; normal: Vector3 } | null {
  let nearest: { distance: number; normal: Vector3 } | null = null;
  for (const part of parts) {
    if (part.kind === 'hull') {
      const hit = rayToHull(ray, part);
      if (hit && hit.distance < (nearest?.distance ?? range)) nearest = hit;
      continue;
    }
    const distance = rayToCapsule(ray, part.start, part.end, part.radius);
    if (distance >= (nearest?.distance ?? range)) continue;
    const point = ray.at(distance, new Vector3());
    const axis = part.end.clone().sub(part.start);
    const along =
      axis.lengthSq() === 0 ? 0 : point.clone().sub(part.start).dot(axis) / axis.lengthSq();
    const onAxis = part.start.clone().addScaledVector(axis, Math.min(Math.max(along, 0), 1));
    nearest = { distance, normal: point.sub(onAxis).normalize() };
  }
  return nearest;
}

/** Cheap rejection before testing forty parts. */
export function mayReachFigure(ray: Ray): boolean {
  return ray.distanceSqToPoint(new Vector3()) < BOUNDING_RADIUS ** 2;
}
