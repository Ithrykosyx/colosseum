import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import type { Random } from '@colosseum/core/random';

/** Metres in the unit that everything here is measured in. */
export const FATHOM = 1.8288;
/** From the ground to the middle of someone standing on it. */
export const STANDING = 0.95;

/** Depths in fathoms: where everyone begins, and the two ways out. */
export const START_DEPTH = 20;
export const ASPHODEL = 0;
export const TARTARUS = 40;

/** Each stratum of the underworld, by the depth at which it ends. */
const STRATA = [
  ['asphodel', 6],
  ['lethe', 14],
  ['erebus', 26],
  ['cocytus', 34],
  ['bronze', Infinity],
] as const;
export type Stratum = (typeof STRATA)[number][0];

/** Metres climbed for each metre walked, before the land bends. */
const TILT = 0.11;
const WARP = { reach: 30, scale: 105 } as const;
const RISE = { height: 0.9, scale: 26 } as const;

export interface Terrain {
  noise: SimplexNoise;
  /** Height of the ground. It is 0 where everyone begins. */
  height: (x: number, z: number) => number;
  /** Height without the warp and the rises: which way leads up in the end, past any hollow. */
  climb: (x: number, z: number) => number;
}

/**
 * Ground that climbs one way and sinks the other, so both ways out can always be reached. The warp
 * and the rises hide which way that is: nobody gets there by walking in a straight line.
 */
export function rollTerrain(random: Random): Terrain {
  const noise = new SimplexNoise({ random });
  const uphill = random() * Math.PI * 2;
  const [dx, dz] = [Math.cos(uphill), Math.sin(uphill)];
  const climb = (x: number, z: number) => (x * dx + z * dz) * TILT;
  return {
    noise,
    climb,
    height(x, z) {
      const warp = noise.noise(x / WARP.scale, z / WARP.scale) * WARP.reach;
      const rise = noise.noise(x / RISE.scale, z / RISE.scale) * RISE.height;
      return climb(x, z) + warp * TILT + rise;
    },
  };
}

/** Fathoms below the surface, for the middle of someone standing. */
export const depthOf = (y: number) => START_DEPTH - (y - STANDING) / FATHOM;

export function stratumAt(depth: number): Stratum {
  return STRATA.find(([, end]) => depth < end)?.[0] ?? 'bronze';
}
