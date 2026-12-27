import type { Vector3 } from 'three';

/** Marks a ray that struck the presence rather than the room. */
export const PRESENCE_SURFACE = -1;
/** Marks a ray that struck something that can be picked up. */
export const ITEM_SURFACE = -2;

export interface Hit {
  point: Vector3;
  /** Faces back toward the ray. */
  normal: Vector3;
  distance: number;
  /** Which object was struck, so that touch can be limited per object. */
  surface: number;
}

/** Finds the nearest thing along a normalized direction. */
export type CastRay = (origin: Vector3, direction: Vector3, range: number) => Hit | null;

/** Points produced by one use of a sense. */
export interface PointBatch {
  positions: Vector3[];
  intensities: number[];
  /**
   * Sound: how far the wave travels to the point. Negative marks a point to be told apart by color:
   * a sound the player did not make (see `voiced`), or an item found by the scanner. What else the
   * scanner finds carries its tint: a whole number for each, and between two for a mix.
   */
  waveDistances?: number[];
}

export interface Sound {
  origin: Vector3;
  /** 0 to 1. */
  loudness: number;
  /** How far it carries, in metres. */
  radius: number;
  byPlayer: boolean;
  /** Which presence made it, if one did. */
  voice?: number;
}

/** Further than any sound carries, so one number can hold both a distance and a voice. */
export const VOICE_STRIDE = 1000;
/** The wave distance for a sound that was not the player's. */
export const voiced = (distance: number, voice = 0) => -(distance + voice * VOICE_STRIDE);
