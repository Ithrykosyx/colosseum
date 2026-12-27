import { describe, expect, it, vi } from 'vitest';
import { fitQuality } from '@/prometheus/encode';
import { CUTS, FINISHES, presetOf } from '@/prometheus/presets';
import { DEFAULT_SETTINGS, DEVICE_IDS, DEVICES, SIDE, sizeOf } from '@/prometheus/settings';

describe('presetOf', () => {
  it('names the settings that match, whatever else they hold', () => {
    expect(presetOf(CUTS, DEFAULT_SETTINGS.geometry)).toBe('gem');
    expect(presetOf(FINISHES, { ...DEFAULT_SETTINGS.look, ...FINISHES.silk })).toBe('silk');
  });

  it('calls anything else custom, however small the difference', () => {
    expect(presetOf(CUTS, { ...CUTS.gem, detail: 6 })).toBeNull();
    expect(presetOf(CUTS, { ...CUTS.gem, shapes: { ...CUTS.gem.shapes, tri: false } })).toBeNull();
  });
});

it('offers only sizes that can be made, turned the way each device is held', () => {
  for (const device of DEVICE_IDS) {
    for (const { width, height } of DEVICES[device].map(sizeOf)) {
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(SIDE.min);
      expect(Math.max(width, height)).toBeLessThanOrEqual(SIDE.max);
      if (device === 'phone') expect(height).toBeGreaterThan(width);
      if (device === 'desktop') expect(width).toBeGreaterThan(height);
      if (device === 'profile') expect(width).toBe(height);
    }
  }
});

describe('fitQuality', () => {
  /** A picture that weighs 1000 bytes at full quality, and less in proportion. */
  const encode = (quality: number) =>
    Promise.resolve(new Blob([new Uint8Array(Math.round(quality * 1000))]));

  it('comes close to the limit without going over it', async () => {
    const blob = await fitQuality(encode, 700);
    expect(blob?.size).toBeLessThanOrEqual(700);
    expect(blob?.size).toBeGreaterThan(670);
  });

  it('gives up when even the worst quality is too large, after one try', async () => {
    const attempt = vi.fn(encode);
    expect(await fitQuality(attempt, 100)).toBeNull();
    expect(attempt).toHaveBeenCalledOnce();
  });
});
