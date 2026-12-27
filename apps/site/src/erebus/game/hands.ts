import { Ray, Vector2, Vector3, type Quaternion } from 'three';
import { between, type Random } from '@colosseum/core/random';
import { castAtFigure, posePresence } from '@/erebus/game/presenceBody';
import { PRESENCE_SURFACE, type CastRay, type Hit, type PointBatch } from '@/erebus/game/sensing';

const STAMP_INTERVAL = 0.5;
const REACH = 0.78;
const SHOULDER_OFFSET = 0.26;
const HAND_DROP = 0.38;
/** From the middle of a body to the eyes. */
const EYE_ABOVE_MIDDLE = 0.75;
const PROBE_RAYS = 14;
const DEGREES = Math.PI / 180;
/** Outward from straight ahead: a hand reaches to its own side, never across the body. */
const ARC = [12 * DEGREES, 62 * DEGREES] as const;
const ELEVATION = [-40 * DEGREES, 18 * DEGREES] as const;
/** Any surface this close to the nearest may be chosen, so prints do not pile up on one spot. */
const CANDIDATE_SLACK = 1.25;
const MIN_TRAVEL = 0.3;
const PRINT_LIFETIME = 90;
const PRESENCE_PRINT_LIFETIME = [5, 10] as const;
const PRESENCE_PRINT_COOLDOWN = 1.5;
const POINTS_PER_PRINT = 300;
const PRINT_INTENSITY = 0.055;
const SURFACE_OFFSET = 0.006;
/** Where something that brushes past may be, outward from straight ahead, and how far away. */
const BRUSH_ANGLES = [80, 55, 30, 110].map((angle) => angle * DEGREES);
const BRUSH_DISTANCE = 0.62;
/** Room its body needs, or it would be inside the rock. */
const BRUSH_ROOM = 0.9;
const UP = new Vector3(0, 1, 0);

type Side = 'left' | 'right';

/** Base and tip of each finger of a right hand, in metres. */
const FINGERS = [
  [new Vector2(-0.028, 0.03), new Vector2(-0.033, 0.098)],
  [new Vector2(-0.006, 0.036), new Vector2(-0.006, 0.11)],
  [new Vector2(0.016, 0.034), new Vector2(0.019, 0.1)],
  [new Vector2(0.035, 0.026), new Vector2(0.043, 0.08)],
  [new Vector2(-0.042, -0.018), new Vector2(-0.082, 0.022)],
] as const;

/** Points filling the outline of a hand: a palm and five fingers, thumb inward. */
export function handShape(side: Side, random: Random): Vector2[] {
  const inDisc = (rx: number, ry: number) => {
    const angle = random() * Math.PI * 2;
    const r = Math.sqrt(random());
    return new Vector2(Math.cos(angle) * rx * r, Math.sin(angle) * ry * r);
  };
  const palmCount = Math.floor(POINTS_PER_PRINT * 0.42);
  const perFinger = Math.floor((POINTS_PER_PRINT - palmCount) / FINGERS.length);

  const points = [
    ...Array.from({ length: palmCount }, () => inDisc(0.042, 0.05).add(new Vector2(0, -0.015))),
    ...FINGERS.flatMap(([base, tip]) =>
      Array.from({ length: perFinger }, () =>
        inDisc(0.0085, 0.0085).add(base.clone().lerp(tip, random())),
      ),
    ),
  ];
  if (side === 'left') for (const point of points) point.x = -point.x;
  return points;
}

export function printIntensity(random: Random): number {
  return PRINT_INTENSITY * between(random, 0.75, 1.15);
}

export interface Handprint extends PointBatch {
  lifetime: number;
}

/** Feels for surfaces, one hand at a time. The only sense that registers the presence. */
export class Hands {
  private timer = 0;
  private next: Side = 'right';
  /** Where the player stood when each surface was last printed. */
  private readonly lastPrintFrom = new Map<number, Vector3>();
  private lastPresencePrint = -Infinity;

  constructor(
    private readonly cast: CastRay,
    private readonly random: Random,
  ) {}

  /** With the scanner in the right hand, only the left is free, and it only finds a presence. */
  tick(
    delta: number,
    now: number,
    eye: Vector3,
    view: Quaternion,
    scanning = false,
  ): Handprint | null {
    this.timer += delta;
    if (this.timer < STAMP_INTERVAL) return null;
    this.timer = 0;
    const side = scanning ? 'left' : this.next;
    this.next = side === 'right' ? 'left' : 'right';

    const hit = this.reach(side, now, eye, view, scanning);
    return hit && this.stamp(hit, side, now, eye, view);
  }

  /** The left hand meets something going by. Null if there is no room for anything beside them. */
  brush(eye: Vector3, view: Quaternion): Handprint | null {
    const forward = new Vector3(0, 0, -1).applyQuaternion(view).setY(0).normalize();
    const hand = eye.clone().addScaledVector(UP, -HAND_DROP);
    const toward = BRUSH_ANGLES.map((angle) => forward.clone().applyAxisAngle(UP, angle)).find(
      (direction) => !this.cast(hand, direction, BRUSH_ROOM),
    );
    if (!toward) return null;

    const pose = posePresence(this.random() * Math.PI * 2, 1);
    const body = eye
      .clone()
      .addScaledVector(toward, BRUSH_DISTANCE)
      .setY(eye.y - EYE_ABOVE_MIDDLE);
    const facing = Math.atan2(-forward.x, -forward.z);
    const cast: CastRay = (origin, direction, range) => {
      const ray = new Ray(
        origin.clone().sub(body).applyAxisAngle(UP, -facing),
        direction.clone().applyAxisAngle(UP, -facing),
      );
      const hit = castAtFigure(pose, ray, range);
      return (
        hit && {
          point: origin.clone().addScaledVector(direction, hit.distance),
          normal: hit.normal.applyAxisAngle(UP, facing),
          distance: hit.distance,
          surface: PRESENCE_SURFACE,
        }
      );
    };
    const hit = cast(hand, toward, BRUSH_ROOM);
    return hit && this.stamp(hit, 'left', this.lastPresencePrint, eye, view, cast);
  }

  private reach(
    side: Side,
    now: number,
    eye: Vector3,
    view: Quaternion,
    onlyPresence: boolean,
  ): Hit | null {
    // Level with the horizon, or looking up would put prints on the ceiling.
    const forward = new Vector3(0, 0, -1).applyQuaternion(view).setY(0);
    if (forward.lengthSq() < 1e-4) forward.copy(UP).applyQuaternion(view).setY(0);
    forward.normalize();
    const right = new Vector3().crossVectors(forward, UP).normalize();
    const sign = side === 'right' ? 1 : -1;
    const shoulder = eye
      .clone()
      .addScaledVector(right, SHOULDER_OFFSET * sign)
      .addScaledVector(UP, -HAND_DROP);

    const candidates: Hit[] = [];
    for (let i = 0; i < PROBE_RAYS; i++) {
      const azimuth = between(this.random, ...ARC) * sign;
      const elevation = between(this.random, ...ELEVATION);
      const direction = new Vector3()
        .addScaledVector(forward, Math.cos(azimuth) * Math.cos(elevation))
        .addScaledVector(right, Math.sin(azimuth) * Math.cos(elevation))
        .addScaledVector(UP, Math.sin(elevation));
      const hit = this.cast(shoulder, direction, REACH);
      if (!hit || (onlyPresence && hit.surface !== PRESENCE_SURFACE)) continue;
      if (this.isReady(hit.surface, now, eye)) candidates.push(hit);
    }

    const nearest = Math.min(...candidates.map((hit) => hit.distance));
    const close = candidates.filter((hit) => hit.distance <= nearest * CANDIDATE_SLACK);
    return close[Math.floor(this.random() * close.length)] ?? null;
  }

  /** Walls need the player to move on. The presence moves by itself, so it needs time instead. */
  private isReady(surface: number, now: number, eye: Vector3): boolean {
    if (surface === PRESENCE_SURFACE) {
      return now - this.lastPresencePrint >= PRESENCE_PRINT_COOLDOWN;
    }
    const last = this.lastPrintFrom.get(surface);
    return !last || last.distanceTo(eye) >= MIN_TRAVEL;
  }

  private stamp(
    { point, normal, surface }: Hit,
    side: Side,
    now: number,
    eye: Vector3,
    view: Quaternion,
    cast = this.cast,
  ): Handprint | null {
    // Prints stand upright on walls; on floors "up" means away from the player.
    const reference =
      Math.abs(normal.y) > 0.9 ? new Vector3(0, 0, -1).applyQuaternion(view) : UP.clone();
    const upward = reference.addScaledVector(normal, -reference.dot(normal)).normalize();
    // This order matters: the reverse mirrors the print and swaps left and right hands.
    const across = new Vector3().crossVectors(upward, normal).normalize();
    const inward = normal.clone().negate();

    const positions: Vector3[] = [];
    const intensities: number[] = [];
    for (const offset of handShape(side, this.random)) {
      // Pressed onto the uneven surface, not floating in front of it as a flat decal.
      const from = point
        .clone()
        .addScaledVector(across, offset.x)
        .addScaledVector(upward, offset.y)
        .addScaledVector(normal, 0.12);
      const hit = cast(from, inward, 0.24);
      if (!hit) continue;
      positions.push(hit.point.addScaledVector(hit.normal, SURFACE_OFFSET));
      intensities.push(printIntensity(this.random));
    }
    if (positions.length === 0) return null;

    if (surface === PRESENCE_SURFACE) {
      this.lastPresencePrint = now;
      return { positions, intensities, lifetime: between(this.random, ...PRESENCE_PRINT_LIFETIME) };
    }
    this.lastPrintFrom.set(surface, eye.clone());
    return { positions, intensities, lifetime: PRINT_LIFETIME };
  }
}
