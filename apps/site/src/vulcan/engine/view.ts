import type { Vec } from '@/vulcan/engine/blocks';

/** Where a thrower stands: somewhere on a ring around what they throw at, on a rising column. */
export interface View {
  /** Degrees around it, with 0 to the south. */
  yaw: number;
  /** Of the anvil over the ground. */
  height: number;
}

const RING = 17;
export const HEIGHTS = { min: 2.5, max: 15 };

export const clampHeight = (height: number) => Math.min(HEIGHTS.max, Math.max(HEIGHTS.min, height));

export function standAt([x, , z]: Vec, { yaw, height }: View): Vec {
  const angle = (yaw * Math.PI) / 180;
  return [x + Math.sin(angle) * RING, height, z + Math.cos(angle) * RING];
}
