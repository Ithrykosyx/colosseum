import type { Vec } from '@/vulcan/engine/blocks';
import type { Goal } from '@/vulcan/engine/match';
import type { Weapon } from '@/vulcan/engine/weapons';

/** Where a thrower stands: somewhere on a ring around what they throw at, and at some height. */
export interface View {
  /** Degrees around it, with 0 to the south. */
  yaw: number;
  /** Over the ground, of what is thrown. */
  height: number;
  /** How far from the middle of what they throw at. */
  ring: number;
}

/** Where a thrower may stand. */
export interface Post {
  ring: number;
  /** Where they begin, in degrees around it, and how far they may go from there to either side. */
  yaw: number;
  swing: number;
  lowest: number;
}

/** Anywhere around a tower. */
export const AROUND: Post = { ring: 17, yaw: 24, swing: Infinity, lowest: 2.5 };
/**
 * In a duel one throws head-on, from before one's own castle and high enough to look out over it.
 * The first player is to the north.
 */
export const facing = (player: number): Post => ({
  ring: 25,
  yaw: player === 0 ? 180 : 0,
  swing: 22.5,
  lowest: 6.5,
});

export const postOf = (goal: Goal, player: number): Post =>
  goal === 'duel' ? facing(player) : AROUND;

export const HIGHEST = 15;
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
export function anvilHeight(height: number, middle: number, ring: number): number {
  const pitch = (from: number) => Math.atan2(from + EYE.up - lookedAt(middle), ring + EYE.back);
  const below = Math.atan2(EYE.up + HAND, EYE.back) - pitch(middle + START);
  const most = height + EYE.up - EYE.back * Math.tan(pitch(height) + below);
  return Math.min(height - HAND, most);
}

/** The height one looks toward, a little under the middle. */
export const lookedAt = (middle: number) => middle - 0.6;

/** The view closest to this one that a post allows. */
export function within(
  { ring, yaw: ahead, swing, lowest }: Post,
  { yaw, height }: Pick<View, 'yaw' | 'height'>,
  weapon: Weapon = 'hammer',
): View {
  const { min, max } = weapon === 'moon' ? MOON_HEIGHTS : { min: lowest, max: HIGHEST };
  return {
    yaw: Math.min(ahead + swing, Math.max(ahead - swing, yaw)),
    height: Math.min(max, Math.max(min, height)),
    ring,
  };
}

export function standAt([x, , z]: Vec, { yaw, height, ring }: View): Vec {
  const angle = (yaw * Math.PI) / 180;
  return [x + Math.sin(angle) * ring, height, z + Math.cos(angle) * ring];
}
