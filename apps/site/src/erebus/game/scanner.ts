import { Vector3, type Quaternion } from 'three';
import type { Random } from '@colosseum/core/random';
import {
  ITEM_SURFACE,
  PRESENCE_SURFACE,
  type CastRay,
  type PointBatch,
} from '@/erebus/game/sensing';

export const SCAN = {
  range: 15,
  raysPerPulse: 2000,
  coneHalfAngle: (28 * Math.PI) / 180,
  holdInterval: 0.25,
  clickInterval: 0.1,
  pointLifetime: 20,
  falloffPerMetre: 0.06,
  minIntensity: 0.02,
} as const;

/** One pulse of the LiDAR gun, from the eye along the view. `tint` picks the color it draws in. */
export function scan(
  cast: CastRay,
  origin: Vector3,
  view: Quaternion,
  random: Random,
  tint = 0,
): PointBatch {
  const positions: Vector3[] = [];
  const intensities: number[] = [];
  const marks: number[] = [];
  const direction = new Vector3();

  for (let i = 0; i < SCAN.raysPerPulse; i++) {
    // Even cover without a visible lattice: stratified radius, random angle.
    const angle = Math.sqrt((i + random()) / SCAN.raysPerPulse) * SCAN.coneHalfAngle;
    const turn = random() * Math.PI * 2;
    direction
      .set(Math.sin(angle) * Math.cos(turn), Math.sin(angle) * Math.sin(turn), -Math.cos(angle))
      .applyQuaternion(view)
      .normalize();

    const hit = cast(origin, direction, SCAN.range);
    // The presence swallows the ray. Letting it pass through would draw the wall behind.
    if (!hit || hit.surface === PRESENCE_SURFACE) continue;

    // Weaker with distance and at grazing angles, so corners and curves read from brightness.
    const facing = Math.abs(hit.normal.dot(direction));
    const intensity = (1 - SCAN.falloffPerMetre * hit.distance) * facing;
    positions.push(hit.point);
    intensities.push(Math.max(intensity, SCAN.minIntensity));
    marks.push(hit.surface === ITEM_SURFACE ? -1 : tint);
  }
  return { positions, intensities, waveDistances: marks };
}
