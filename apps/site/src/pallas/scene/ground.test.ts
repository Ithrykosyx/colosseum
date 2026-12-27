import { expect, it } from 'vitest';
import type { Tile } from '@/pallas/engine/tiles';
import { heightAt, NUMBER_OUT, tileGeometry, treesOf } from '@/pallas/scene/ground';

const tile: Tile = {
  q: 0,
  r: 0,
  lands: ['quarry', 'quarry', 'pasture', 'farm', 'forest', 'pasture'],
  temple: null,
  number: 5,
};
const at = new Map([['0,0', 0]]);
const height = (degrees: number, far: number) => {
  const angle = (degrees * Math.PI) / 180;
  return heightAt([tile], at, Math.cos(angle) * far, Math.sin(angle) * far) ?? NaN;
};

it('brings all lands to the same height where they meet, and at the edge of a tile', () => {
  // The quarry covers two sides, from -30 to 90 degrees, and every other land one.
  for (const border of [-30, 90, 150, 210, 270]) {
    for (const far of [0.3, 0.55, 0.8]) expect(height(border, far)).toBeCloseTo(0, 3);
  }
  for (const middle of [0, 60, 120, 180, 240, 300]) {
    expect(height(middle, 0.84)).toBeCloseTo(0, 2);
    expect(height(middle, 0.2)).toBeCloseTo(0, 5);
  }
});

it('digs quarries down, and lets nothing else rise by much', () => {
  expect(height(0, 0.6)).toBeLessThan(-0.05);
  expect(height(120, 0.6)).toBeCloseTo(0, 5);
  for (const degrees of [180, 240]) {
    expect(height(degrees, 0.6)).toBeGreaterThanOrEqual(0);
    expect(height(degrees, 0.6)).toBeLessThan(0.06);
  }
});

it('has no ground beyond the land, nor on a lake', () => {
  expect(height(0, 1.2)).toBeNaN();
  expect(heightAt([{ ...tile, lands: [] }], at, 0, 0)).toBeNull();
});

it('keeps the number in front of a temple clear of trees', () => {
  const colors = { forest: '#000', quarry: '#000', pasture: '#000', farm: '#000' };
  const forest: Tile = { ...tile, lands: tile.lands.map(() => 'forest'), temple: 'hera' };
  const trees = treesOf(tileGeometry(forest, colors));
  expect(trees.length).toBeGreaterThan(10);
  for (const { x, z } of trees) expect(Math.hypot(x, z - NUMBER_OUT)).toBeGreaterThan(0.3);
});

it('grows trees only on the side that is forest', () => {
  const colors = { forest: '#000', quarry: '#000', pasture: '#000', farm: '#000' };
  const trees = treesOf(tileGeometry(tile, colors));
  expect(trees.length).toBeGreaterThan(2);
  for (const { x, z } of trees) {
    const degrees = (Math.atan2(z, x) * 180) / Math.PI;
    expect(Math.abs(degrees + 120)).toBeLessThan(30);
  }
});
