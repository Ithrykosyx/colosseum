import { expect, it } from 'vitest';
import { areaOf, boardOf } from '@/pallas/engine/board';
import type { Land, Tile } from '@/pallas/engine/tiles';
import { arrowOf, borderOf } from '@/pallas/scene/orders';

const tile = (q: number, lands: Land[]): Tile => ({ q, r: 0, lands, temple: null, number: 5 });
const all = (land: Land) => Array.from({ length: 6 }, () => land);

it('draws the line around a zone, and not between tiles that both belong to it', () => {
  const board = boardOf([
    ...[0, 1].map((q) => tile(q, all('farm'))),
    ...[2, 3].map((q) => tile(q, all('pasture'))),
  ]);
  // Two hexagons that share a side have ten others.
  expect(borderOf(board, areaOf(0, 0))).toHaveLength(10);
  expect(borderOf(board, areaOf(2, 0))).toHaveLength(10);
});

it('runs through a tile that two zones divide', () => {
  const half: Land[] = ['pasture', 'farm', 'farm', 'farm', 'pasture', 'pasture'];
  const board = boardOf([tile(0, all('farm')), tile(1, half), tile(2, all('pasture'))]);
  const lines = borderOf(board, board.province(areaOf(0, 0)).id);
  // The middle of the second tile, which lies on the border.
  const middle = Math.sqrt(3);
  const inside = lines.filter(([{ x, y }]) => Math.abs(x - middle) < 1e-6 && Math.abs(y) < 1e-6);
  expect(inside).toHaveLength(2);
});

it('points from one sign to the other, and is still an arrow when they almost touch', () => {
  for (const to of [
    { x: 300, y: 0 },
    { x: -40, y: 5 },
    { x: 0, y: 0 },
  ]) {
    const { line, head, beside } = arrowOf({ x: 0, y: 0 }, to);
    expect(`${line}${head}${beside.x}${beside.y}`).not.toMatch(/NaN|Infinity/);
  }
  // Something to read is wider than it is high, so a steep arrow keeps further from it.
  const [steep, level] = [
    arrowOf({ x: 0, y: 0 }, { x: 0, y: 100 }),
    arrowOf({ x: 0, y: 0 }, { x: 100, y: 0 }),
  ];
  expect(Math.abs(steep.beside.x)).toBeGreaterThan(Math.abs(level.beside.y));
  // It bends upward whichever way it goes.
  expect(arrowOf({ x: 0, y: 0 }, { x: 300, y: 0 }).beside.y).toBeLessThan(0);
  expect(arrowOf({ x: 300, y: 0 }, { x: 0, y: 0 }).beside.y).toBeLessThan(0);
});
