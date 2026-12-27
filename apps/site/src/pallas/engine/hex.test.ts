import { expect, it } from 'vitest';
import { centreOf, hexAt, SIDES } from '@/pallas/engine/hex';

it('finds the tile and the side that a point lies on', () => {
  for (const hex of [
    { q: 0, r: 0 },
    { q: 3, r: -5 },
    { q: -4, r: 2 },
    { q: -1, r: -1 },
  ]) {
    const { x, y } = centreOf(hex);
    for (const side of SIDES) {
      const angle = (side * Math.PI) / 3;
      const near = { x: x + Math.cos(angle) * 0.8, y: y + Math.sin(angle) * 0.8 };
      const found = hexAt(near);
      expect(found.side).toBe(side);
      expect([found.hex.q + 0, found.hex.r + 0]).toEqual([hex.q, hex.r]);
    }
  }
});
