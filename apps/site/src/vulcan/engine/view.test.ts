import { describe, expect, it } from 'vitest';
import { anvilHeight, EYE, HAND, HEIGHTS, lookedAt, RING, START } from '@/vulcan/engine/view';

/** How far under the middle of the picture the anvil is seen, as an angle. */
function under(height: number, middle: number): number {
  const eye = height + EYE.up;
  const anvil = Math.atan2(eye - anvilHeight(height, middle), EYE.back);
  return anvil - Math.atan2(eye - lookedAt(middle), RING + EYE.back);
}

describe('the anvil', () => {
  it.each([3, 5, 9])('never rises over what is aimed at, %d m up', (middle) => {
    const first = under(middle + START, middle);
    for (let height = middle + START; height <= HEIGHTS.max; height += 0.5) {
      expect(under(height, middle)).toBeCloseTo(first);
    }
  });

  it('stands right below the hand from the start on down', () => {
    for (const height of [HEIGHTS.min, 5, 5 + START]) {
      expect(anvilHeight(height, 5)).toBeCloseTo(height - HAND);
    }
  });

  it('stands on its column above the ground from any height', () => {
    for (const middle of [2, 5, 9]) {
      for (let height = HEIGHTS.min; height <= HEIGHTS.max; height += 0.5) {
        expect(anvilHeight(height, middle)).toBeGreaterThan(1);
      }
    }
  });
});
