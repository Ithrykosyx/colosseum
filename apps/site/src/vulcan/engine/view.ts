import type { Vec } from '@/vulcan/engine/blocks';
import type { Weapon } from '@/vulcan/engine/weapons';

/** Where a thrower stands: somewhere on a ring around what they throw at, and at some height. */
export interface View {
  /** Degrees around it, with 0 to the south. */
  yaw: number;
  /** Over the ground, of what is thrown. */
  height: number;
}

export const RING = 17;
export const HEIGHTS = { min: 2.5, max: 15 };
/** The moon only comes down from the sky. */
export const MOON_HEIGHTS = { min: 15, max: 25 };

/** How far behind the anvil and above it one looks from. */
export const EYE = { back: 6.5, up: 2.6 };
/** How far below what is thrown the anvil stands. */
export const HAND = 0.6;
/** Where one begins, over the middle of what stands there. */
export const START = 2.5;

/**
 * How high the anvil stands. It rises with the thrower only as far as it did at the start: from
 * then on it keeps its place in the picture, so that it never covers what is aimed at.
 */
export function anvilHeight(height: number, middle: number): number {
  const pitch = (from: number) => Math.atan2(from + EYE.up - lookedAt(middle), RING + EYE.back);
  const below = Math.atan2(EYE.up + HAND, EYE.back) - pitch(middle + START);
  const most = height + EYE.up - EYE.back * Math.tan(pitch(height) + below);
  return Math.min(height - HAND, most);
}

/** The height one looks toward, a little under the middle. */
export const lookedAt = (middle: number) => middle - 0.6;

export function clampHeight(height: number, weapon: Weapon = 'hammer'): number {
  const { min, max } = weapon === 'moon' ? MOON_HEIGHTS : HEIGHTS;
  return Math.min(max, Math.max(min, height));
}

export function standAt([x, , z]: Vec, { yaw, height }: View): Vec {
  const angle = (yaw * Math.PI) / 180;
  return [x + Math.sin(angle) * RING, height, z + Math.cos(angle) * RING];
}
