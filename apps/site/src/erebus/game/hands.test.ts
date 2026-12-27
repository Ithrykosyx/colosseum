import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Hands, handShape, type Handprint } from '@/erebus/game/hands';
import { seeded } from '@colosseum/core/random';
import { PRESENCE_SURFACE, type CastRay } from '@/erebus/game/sensing';

const AHEAD = new Quaternion();
const WALL_Z = -0.4;

function wall(surface: number): CastRay {
  return (origin, direction, range) => {
    const along = (WALL_Z - origin.z) / direction.z;
    if (!(along > 0 && along <= range)) return null;
    const point = origin.clone().addScaledVector(direction, along);
    return { point, normal: new Vector3(0, 0, 1), distance: along, surface };
  };
}

/** Prints left over `seconds`, with the player sidestepping at `speed`. */
function feel(cast: CastRay, seconds: number, speed: number): Handprint[] {
  const hands = new Hands(cast, seeded(3));
  const prints: Handprint[] = [];
  for (let now = 0.5; now <= seconds; now += 0.5) {
    const print = hands.tick(0.5, now, new Vector3(speed * now, 1.6, 0), AHEAD);
    if (print) prints.push(print);
  }
  return prints;
}

describe('Hands', () => {
  it('leaves one print when standing still and a trail when walking', () => {
    expect(feel(wall(0), 10, 0)).toHaveLength(1);
    expect(feel(wall(0), 10, 1).length).toBeGreaterThan(10);
  });

  it('presses prints onto the surface, where they last', () => {
    const [print] = feel(wall(0), 1, 0);
    expect(print?.lifetime).toBe(90);
    expect(print?.positions.every((point) => Math.abs(point.z - WALL_Z) < 0.01)).toBe(true);
  });

  it('feels the presence even when standing still, but only briefly', () => {
    const prints = feel(wall(PRESENCE_SURFACE), 10, 0);
    expect(prints.length).toBeGreaterThan(3);
    for (const { lifetime } of prints) {
      expect(lifetime).toBeGreaterThanOrEqual(5);
      expect(lifetime).toBeLessThanOrEqual(10);
    }
  });

  it('keeps only the left hand free for a presence while the scanner is held', () => {
    const scan = (surface: number) => {
      const hands = new Hands(wall(surface), seeded(3));
      return [1, 2, 3, 4, 5, 6].flatMap(
        (now) => hands.tick(0.5, now, new Vector3(0, 1.6, 0), AHEAD, true) ?? [],
      );
    };
    expect(scan(0)).toHaveLength(0);
    const prints = scan(PRESENCE_SURFACE);
    expect(prints.length).toBeGreaterThan(2);
    // The left hand reaches to the left of whoever it belongs to.
    for (const { positions } of prints) {
      expect(positions.reduce((sum, { x }) => sum + x, 0)).toBeLessThan(0);
    }
  });

  it('leaves a print on what brushes past, unless rock leaves no room for it', () => {
    const eye = new Vector3(0, 1.6, 0);
    const print = new Hands(() => null, seeded(3)).brush(eye, AHEAD);
    expect(print?.positions.length).toBeGreaterThan(100);
    for (const { x } of print?.positions ?? []) expect(x).toBeLessThan(0);
    const buried: CastRay = (origin, direction) => ({
      point: origin.clone().addScaledVector(direction, 0.4),
      normal: direction.clone().negate(),
      distance: 0.4,
      surface: 0,
    });
    expect(new Hands(buried, seeded(3)).brush(eye, AHEAD)).toBeNull();
  });

  it('leaves nothing when nothing is within reach', () => {
    expect(feel(() => null, 5, 1)).toHaveLength(0);
  });
});

describe('handShape', () => {
  it('puts the thumb on the inner side of each hand', () => {
    const reach = (side: 'left' | 'right') => {
      const xs = handShape(side, seeded(1)).map((point) => point.x);
      return { min: Math.min(...xs), max: Math.max(...xs) };
    };
    expect(-reach('right').min).toBeGreaterThan(reach('right').max);
    expect(reach('left').max).toBeGreaterThan(-reach('left').min);
  });
});
