import { expect, it } from 'vitest';
import { DISCS, numberFor, pays, waysToRoll } from '@/pallas/engine/tiles';

const ROLLS = Array.from({ length: 11 }, (_, index) => index + 2);

it('adds four to the dice for a closed region, and starts over past eleven', () => {
  expect(ROLLS.map((rolled) => numberFor(1, rolled))).toEqual([6, 7, 8, 9, 10, 11, 2, 3, 4, 5, 6]);
});

it.each([
  [3, 2, 11],
  [4, 3, 11],
  [6, 3, 11],
  [7, 4, 10],
  [9, 4, 10],
  [10, 5, 9],
  [30, 5, 9],
])('keeps the number of %i tiles between %i and %i', (tiles, from, to) => {
  const numbers = ROLLS.map((rolled) => numberFor(tiles, rolled));
  expect([Math.min(...numbers), Math.max(...numbers)]).toEqual([from, to]);
});

it('makes no number rarer than two rolls out of 36', () => {
  expect(Math.min(...ROLLS.map(waysToRoll))).toBe(2);
});

it('gives two and twelve together as many tiles as any other number', () => {
  const count = (number: number) => DISCS.filter((each) => pays(each, number)).length;
  expect(new Set([2, 3, 4, 5, 6, 8, 9, 10, 11, 12].map(count)).size).toBe(1);
});
