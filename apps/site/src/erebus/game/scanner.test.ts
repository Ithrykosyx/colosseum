import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { seeded } from '@colosseum/core/random';
import { SCAN, scan } from '@/erebus/game/scanner';
import { ITEM_SURFACE, PRESENCE_SURFACE, type CastRay } from '@/erebus/game/sensing';

const ORIGIN = new Vector3();
const AHEAD = new Quaternion();

/** A flat wall across the view, `distance` metres ahead. */
function wall(distance: number, surface = 0): CastRay {
  return (origin, direction, range) => {
    const along = distance / -direction.z;
    if (along <= 0 || along > range) return null;
    const point = origin.clone().addScaledVector(direction, along);
    return { point, normal: new Vector3(0, 0, 1), distance: along, surface };
  };
}

function brightest(distance: number): number {
  return Math.max(...scan(wall(distance), ORIGIN, AHEAD, seeded(1)).intensities);
}

describe('scan', () => {
  it('returns a point for every ray that lands', () => {
    const { positions, intensities } = scan(wall(3), ORIGIN, AHEAD, seeded(1));
    expect(positions).toHaveLength(SCAN.raysPerPulse);
    expect(intensities).toHaveLength(SCAN.raysPerPulse);
  });

  it('dims by 6% per metre', () => {
    expect(brightest(1)).toBeCloseTo(0.94, 2);
    expect(brightest(10)).toBeCloseTo(0.4, 2);
  });

  it('finds nothing beyond its range', () => {
    expect(scan(wall(SCAN.range + 0.1), ORIGIN, AHEAD, seeded(1)).positions).toHaveLength(0);
  });

  it('marks what can be picked up, and nothing else', () => {
    const marks = (surface: number) =>
      new Set(scan(wall(3, surface), ORIGIN, AHEAD, seeded(1)).waveDistances);
    expect(marks(ITEM_SURFACE)).toEqual(new Set([-1]));
    expect(marks(0)).toEqual(new Set([0]));
  });

  it('draws in the chosen color, except what can be picked up', () => {
    const marks = (surface: number) =>
      new Set(scan(wall(3, surface), ORIGIN, AHEAD, seeded(1), 2.5).waveDistances);
    expect(marks(0)).toEqual(new Set([2.5]));
    expect(marks(ITEM_SURFACE)).toEqual(new Set([-1]));
  });

  it('leaves a hole where the presence is, instead of showing it', () => {
    const presence = wall(2, PRESENCE_SURFACE);
    const cast: CastRay = (origin, direction, range) =>
      direction.x < 0 ? presence(origin, direction, range) : wall(4)(origin, direction, range);
    const { positions } = scan(cast, ORIGIN, AHEAD, seeded(1));
    expect(positions.length).toBeGreaterThan(0);
    expect(positions.length).toBeLessThan(SCAN.raysPerPulse);
    expect(positions.every((point) => point.x >= 0)).toBe(true);
  });
});
