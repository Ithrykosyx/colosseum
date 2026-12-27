import { expect, it } from 'vitest';
import { SIDES, wrap } from '@/pallas/engine/hex';
import type { Tile } from '@/pallas/engine/tiles';
import { clearGround, heightAt, tileGeometry, treesOf } from '@/pallas/scene/ground';
import { postOf } from '@/pallas/scene/sites';
import { inTemple } from '@/pallas/scene/temples';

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

it('keeps the woods beside a temple, but out of the temple and off its hoplites', () => {
  const colors = { forest: '#000', quarry: '#000', pasture: '#000', farm: '#000' };
  for (const from of SIDES) {
    // Two neighboring sides, turned each way that they can lie.
    const lands = SIDES.map((side) => (wrap(side - from) < 2 ? 'forest' : 'pasture'));
    const holy: Tile = { ...tile, lands, temple: 'hera' };
    const trees = treesOf(tileGeometry(holy, colors));
    expect(trees.length).toBeGreaterThan(1);
    for (const { x, z } of trees) {
      expect(inTemple(x, z, 0.08)).toBe(false);
      for (const side of SIDES) {
        const post = postOf(holy, side, false);
        expect(Math.hypot(x - post.x, z - post.z)).toBeGreaterThan(0.16);
      }
    }
  }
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

it('clears only the ground it is told to, and puts back what stood there', () => {
  const colors = { forest: '#000', quarry: '#000', pasture: '#000', farm: '#000' };
  const forest: Tile = { ...tile, lands: tile.lands.map(() => 'forest') };
  const geometry = tileGeometry(forest, colors);
  const position = geometry.getAttribute('position');
  const root = geometry.getAttribute('root');
  const before = Array.from(position.array);
  /** How high the trees are, near a spot and away from it. */
  const tallest = (isNear: boolean) => {
    let most = 0;
    for (let index = 0; index < position.count; index++) {
      if (root.getW(index) !== -1) continue;
      if (Math.hypot(root.getX(index) - 0.5, root.getZ(index)) < 0.4 !== isNear) continue;
      most = Math.max(most, position.getY(index) - root.getY(index));
    }
    return most;
  };
  const whole = tallest(true);
  const clearing = { x: 0.5, z: 0, reach: 0.4, share: 0.5 };
  clearGround(geometry, [clearing]);
  expect(tallest(true)).toBeCloseTo(whole / 2, 5);
  clearGround(geometry, [{ ...clearing, share: 1 }]);
  expect(tallest(true)).toBeCloseTo(0, 5);
  expect(tallest(false)).toBeGreaterThan(0.2);
  clearGround(geometry, []);
  expect(Array.from(position.array)).toEqual(before);
});
