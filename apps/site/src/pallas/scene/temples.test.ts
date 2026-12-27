import { expect, it } from 'vitest';
import { GODS } from '@/pallas/engine/tiles';
import { join } from '@/pallas/scene/shapes';
import { inTemple, isClear, temple, TEMPLE_OUT, TEMPLE_TOP } from '@/pallas/scene/temples';

/** Half as wide as a tuft of grass. */
const GRASS = 0.035;
const lands = Array.from({ length: 6 }, () => 'pasture' as const);
/** The number of a tile, which lies on the roof. */
const NUMBER = 0.25;

it.each(GODS)('keeps the temple of %s below its number, and off the land around it', (god) => {
  const position = join(temple(god)).getAttribute('position');
  for (let index = 0; index < position.count; index++) {
    const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)];
    if (Math.hypot(x, z - TEMPLE_OUT) < NUMBER) expect(y).toBeLessThanOrEqual(TEMPLE_TOP + 1e-6);
    expect(inTemple(x, z, 0.21)).toBe(true);
  }
});

it('builds no two gods the same temple', () => {
  const looks = GODS.map((god) => Array.from(join(temple(god)).getAttribute('color').array).join());
  expect(new Set(looks).size).toBe(GODS.length);
});

it.each(GODS)('lets nothing grow through what stands on the ground at the temple of %s', (god) => {
  const position = join(temple(god)).getAttribute('position');
  for (let index = 0; index < position.count; index++) {
    // Grass and crops are lower than the roof, whose ornaments reach further out.
    if (position.getY(index) > 0.3) continue;
    expect(isClear(lands, position.getX(index), position.getZ(index), GRASS)).toBe(false);
  }
});
