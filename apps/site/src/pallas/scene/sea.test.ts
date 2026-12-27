import { expect, it, vi } from 'vitest';
import { hexAt, hexKey } from '@/pallas/engine/hex';
import type { Tile } from '@/pallas/engine/tiles';
import type { Crowd, Pose } from '@/pallas/scene/crowd';
import type { Troop } from '@/pallas/scene/pieces';
import { Sea } from '@/pallas/scene/sea';

const tiles: Tile[] = [0, 1, 2].map((q) => ({
  q,
  r: 0,
  lands: Array.from({ length: 6 }, () => 'farm' as const),
  temple: null,
  number: 5,
}));

it('rolls waves often and shows a shark rarely, and neither ever leaves the water', () => {
  const draw = vi.fn<(troop: Troop, pose: Pose) => void>();
  const sea = new Sea({ draw } as unknown as Crowd, () => 0);
  const land = new Set(tiles.map(hexKey));
  const frames = { wave: 0, fin: 0 };
  // An hour, ten times a second.
  for (let step = 0; step < 36_000; step++) {
    draw.mockClear();
    sea.update(0.1, tiles);
    const seen = new Set<Troop>();
    for (const [troop, { x, z }] of draw.mock.calls) {
      seen.add(troop);
      if (land.has(hexKey(hexAt({ x, y: z }).hex))) throw new Error(`A ${troop} on land`);
    }
    if (seen.has('wave')) frames.wave++;
    if (seen.has('fin')) frames.fin++;
  }
  expect(frames.wave).toBeGreaterThan(18_000);
  expect(frames.fin).toBeGreaterThan(0);
  expect(frames.fin).toBeLessThan(36_000 * 0.15);
});
