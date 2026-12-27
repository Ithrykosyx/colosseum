import { expect, it } from 'vitest';
import { coinsFor } from '@/vulcan/scene/debris';

it('pays more coins for more gold, but fewer and fewer more', () => {
  expect(coinsFor(1)).toBe(7);
  for (const [less, more] of [
    [1, 2],
    [5, 10],
    [10, 50],
  ] as const) {
    expect(coinsFor(more)).toBeGreaterThan(coinsFor(less));
    expect(coinsFor(more) / more).toBeLessThan(coinsFor(less) / less);
  }
  expect(coinsFor(50)).toBeLessThan(80);
});
