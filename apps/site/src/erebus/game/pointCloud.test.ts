import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PointCloud } from '@/erebus/game/pointCloud';

function batch(...xs: number[]) {
  return { positions: xs.map((x) => new Vector3(x, 0, 0)), intensities: xs.map(() => 1) };
}

function setUp() {
  const cloud = new PointCloud({ capacity: 5, color: [1, 1, 1], size: 9, maxSize: 10 });
  const attribute = cloud.object.geometry.getAttribute('position');
  return {
    cloud,
    xs: () => Array.from({ length: 5 }, (_, slot) => attribute.getX(slot)),
    drawn: () => cloud.object.geometry.drawRange.count,
  };
}

describe('PointCloud', () => {
  it('overwrites the oldest points when it wraps', () => {
    const { cloud, xs, drawn } = setUp();
    cloud.add(batch(1, 2, 3), 10, 0);
    expect(drawn()).toBe(3);
    cloud.add(batch(4, 5, 6, 7), 10, 1);
    expect(xs()).toEqual([6, 7, 3, 4, 5]);
    expect(cloud.ring).toEqual({ head: 2, used: 5 });
  });

  it('keeps only the newest points of a batch larger than itself', () => {
    const { cloud, xs } = setUp();
    cloud.add(batch(1, 2, 3, 4, 5, 6, 7), 10, 0);
    expect(xs()).toEqual([3, 4, 5, 6, 7]);
  });

  it('uploads only the slots it changed', () => {
    const { cloud } = setUp();
    cloud.add(batch(1, 2, 3, 4), 10, 0);
    const details = cloud.object.geometry.getAttribute('details');
    if (!('updateRanges' in details)) throw new Error('details should be a plain attribute');
    details.clearUpdateRanges();
    cloud.add(batch(5, 6), 10, 1);
    expect(details.updateRanges).toEqual([
      { start: 16, count: 4 },
      { start: 0, count: 4 },
    ]);
  });

  it('forgets only the points in places that are gone', () => {
    const { cloud } = setUp();
    cloud.add(batch(1, 2, 3), 10, 0);
    cloud.forget((x) => x === 2);
    const details = cloud.object.geometry.getAttribute('details');
    expect([0, 1, 2].map((slot) => details.getY(slot))).toEqual([10, 0, 10]);
  });

  it('draws nothing once cleared', () => {
    const { cloud, drawn } = setUp();
    cloud.add(batch(1, 2), 10, 0);
    cloud.clear();
    expect(drawn()).toBe(0);
  });
});
