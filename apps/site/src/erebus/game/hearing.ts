import { Vector3 } from 'three';
import { between, type Random } from '@colosseum/core/random';
import {
  PRESENCE_SURFACE,
  voiced,
  type CastRay,
  type PointBatch,
  type Sound,
} from '@/erebus/game/sensing';

const SHELL_RAYS = 1400;
const CORE_RAYS = 550;
const CORE_REACH = 1.3;
const CORE_BOOST = 1.35;
const INTENSITY_SCALE = 1.3;
/** Partial, or the far edge of the wave (its brightest part) would also be its dimmest. */
const DISTANCE_FALLOFF = 0.55;
const MIN_INTENSITY = 0.02;

export const SOUND_POINT_LIFETIME = 2.6;

/** Uniform over the cap of a sphere around `axis`; a `minCos` of -1 is the whole sphere. */
function directionInCone(axis: Vector3, minCos: number, random: Random): Vector3 {
  const reference = Math.abs(axis.y) > 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const x = reference.cross(axis).normalize();
  const y = new Vector3().crossVectors(axis, x);
  const z = between(random, minCos, 1);
  const ring = Math.sqrt(Math.max(1 - z * z, 0));
  const turn = random() * Math.PI * 2;
  return x
    .multiplyScalar(ring * Math.cos(turn))
    .addScaledVector(y, ring * Math.sin(turn))
    .addScaledVector(axis, z)
    .normalize();
}

/** What a sound reveals: a wave over every surface it reaches, brightest where it first lands. */
export function hear(cast: CastRay, sound: Sound, random: Random): PointBatch {
  const { origin, loudness, radius, byPlayer } = sound;
  const positions: Vector3[] = [];
  const intensities: number[] = [];
  const distances: number[] = [];
  let nearest: { point: Vector3; distance: number } | null = null;

  function burst(rays: number, reach: number, boost: number, axis: Vector3, minCos: number) {
    for (let i = 0; i < rays; i++) {
      const hit = cast(origin, directionInCone(axis, minCos, random), reach);
      if (!hit || hit.surface === PRESENCE_SURFACE) continue;
      const falloff = 1 - DISTANCE_FALLOFF * Math.min(hit.distance / radius, 1);
      const intensity = loudness * falloff * INTENSITY_SCALE * boost;
      if (intensity < MIN_INTENSITY) continue;
      positions.push(hit.point);
      intensities.push(intensity);
      distances.push(hit.distance);
      if (!nearest || hit.distance < nearest.distance) nearest = hit;
    }
  }

  burst(SHELL_RAYS, radius, 1, new Vector3(0, 0, -1), -1);

  // Assigned inside the closure above, which control-flow analysis cannot see.
  const first = nearest as { point: Vector3; distance: number } | null;
  if (first) {
    // Aimed at the nearest surface, so a sound behind a wall still has a distinct centre.
    const spread = Math.min(
      Math.max(Math.atan(CORE_REACH / Math.max(first.distance, 0.05)), 0.15),
      1.9,
    );
    const aim = first.point.clone().sub(origin).normalize();
    burst(
      CORE_RAYS,
      Math.min(first.distance + CORE_REACH, radius),
      CORE_BOOST,
      aim,
      Math.cos(spread),
    );
  }

  // Measured from first contact, so the wave appears at once however far off the sound was.
  const anchor = (nearest as { distance: number } | null)?.distance ?? 0;
  return {
    positions,
    intensities,
    waveDistances: distances.map((distance) => {
      const travelled = Math.max(distance - anchor, 0.001);
      return byPlayer ? travelled : voiced(travelled, sound.voice);
    }),
  };
}
