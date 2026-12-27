import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { hear } from '@/erebus/game/hearing';
import { seeded } from '@colosseum/core/random';
import { PRESENCE_SURFACE, VOICE_STRIDE, type CastRay, type Sound } from '@/erebus/game/sensing';

/** A floor `depth` metres beneath the sound. */
function floor(depth: number, surface = 0): CastRay {
  return (origin, direction, range) => {
    const along = depth / -direction.y;
    if (along <= 0 || along > range) return null;
    const point = origin.clone().addScaledVector(direction, along);
    return { point, normal: new Vector3(0, 1, 0), distance: along, surface };
  };
}

function sound(overrides: Partial<Sound> = {}): Sound {
  return { origin: new Vector3(), loudness: 0.55, radius: 5, byPlayer: true, ...overrides };
}

describe('hear', () => {
  it('marks only sounds the player did not make as alien', () => {
    const mine = hear(floor(0.1), sound(), seeded(1)).waveDistances ?? [];
    const theirs = hear(floor(0.1), sound({ byPlayer: false }), seeded(1)).waveDistances ?? [];
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((distance) => distance > 0)).toBe(true);
    expect(theirs.length).toBeGreaterThan(0);
    expect(theirs.every((distance) => distance < 0)).toBe(true);
  });

  it('keeps the voice of whoever made it apart from the distance', () => {
    const batch = hear(floor(0.1), sound({ byPlayer: false, voice: 3 }), seeded(1));
    const distances = (batch.waveDistances ?? []).map(Math.abs);
    expect(distances.every((each) => Math.floor(each / VOICE_STRIDE) === 3)).toBe(true);
    expect(Math.min(...distances.map((each) => each % VOICE_STRIDE))).toBeLessThan(0.05);
  });

  it('starts the wave at first contact, however far away the source is', () => {
    for (const depth of [0.1, 3]) {
      const distances = hear(floor(depth), sound(), seeded(1)).waveDistances ?? [];
      expect(Math.min(...distances)).toBeLessThan(0.05);
    }
  });

  it('gives a distant sound a dense centre as well as a shell', () => {
    const distances = hear(floor(3), sound(), seeded(1)).waveDistances ?? [];
    const near = distances.filter((distance) => distance < 0.5).length;
    expect(near).toBeGreaterThan(300);
  });

  it('is swallowed by the presence, and silent in empty space', () => {
    expect(hear(floor(1, PRESENCE_SURFACE), sound(), seeded(1)).positions).toHaveLength(0);
    expect(hear(() => null, sound(), seeded(1)).positions).toHaveLength(0);
  });
});
