import { describe, expect, it } from 'vitest';
import {
  anvilHeight,
  AROUND,
  EYE,
  facing,
  HAND,
  HIGHEST,
  lookedAt,
  standAt,
  START,
  within,
} from '@/vulcan/engine/view';
import { APART, castle, PLANS, STUFFS } from '@/vulcan/engine/castles';

const { ring: RING, lowest } = AROUND;

/** How far under the middle of the picture the anvil is seen, as an angle. */
function under(height: number, middle: number): number {
  const eye = height + EYE.up;
  const anvil = Math.atan2(eye - anvilHeight(height, middle, RING), EYE.back);
  return anvil - Math.atan2(eye - lookedAt(middle), RING + EYE.back);
}

describe('the anvil', () => {
  it.each([3, 5, 9])('never rises over what is aimed at, %d m up', (middle) => {
    const first = under(middle + START, middle);
    for (let height = middle + START; height <= HIGHEST; height += 0.5) {
      expect(under(height, middle)).toBeCloseTo(first);
    }
  });

  it('stands right below the hand from the start on down', () => {
    for (const height of [lowest, 5, 5 + START]) {
      expect(anvilHeight(height, 5, RING)).toBeCloseTo(height - HAND);
    }
  });

  it('stands on its column above the ground from any height', () => {
    for (const middle of [2, 5, 9]) {
      for (let height = lowest; height <= HIGHEST; height += 0.5) {
        expect(anvilHeight(height, middle, RING)).toBeGreaterThan(1);
      }
    }
  });
});

describe('in a duel', () => {
  it.each([0, 1])(
    'player %d throws from their own half, no further aside than 22.5 degrees',
    (player) => {
      const own = player === 0 ? -1 : 1;
      const post = facing(player);
      const target = [0, 0, -own * APART] as const;
      for (const [asked, given] of [
        [0, 0],
        [20, 20],
        [90, 22.5],
        [-400, -22.5],
      ] as const) {
        const view = within(post, { yaw: post.yaw + asked, height: 8 });
        expect(view.yaw - post.yaw).toBe(given);
        expect(standAt(target, view)[2] * own).toBeGreaterThan(5);
      }
    },
  );

  it('looks out over any castle of one’s own', () => {
    const { lowest: height } = facing(0);
    const castles = STUFFS.flatMap((stuff) =>
      Array.from({ length: PLANS }, (_, plan) => castle(plan, stuff)),
    );
    const top = Math.max(...castles.flat().map(({ at, size }) => at[1] + size[1] / 2));
    expect(height + EYE.up).toBeGreaterThan(top);
  });
});
