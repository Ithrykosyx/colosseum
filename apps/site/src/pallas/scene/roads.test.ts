import { expect, it } from 'vitest';
import { cornerKey, edgeKey, neighbour, SIDES, type Hex } from '@/pallas/engine/hex';
import type { Tile } from '@/pallas/engine/tiles';
import { joint, jointsOf, REACH } from '@/pallas/scene/roads';

const HERE = { q: 0, r: 0 };
/** The three edges that meet at the first corner of a tile. */
const CORNER = cornerKey(HERE, 0);
const [one, two, three] = [
  edgeKey(HERE, 5),
  edgeKey(HERE, 0),
  edgeKey(neighbour(HERE, 0), 4),
] as const;
const tile = (hex: Hex): Tile => ({
  ...hex,
  lands: SIDES.map(() => 'farm' as const),
  temple: null,
  number: 5,
});
const whole = [HERE, neighbour(HERE, 0), neighbour(HERE, 5)].map(tile);
const at = (roads: Record<string, number>, towns = {}, tiles = whole) =>
  jointsOf({ roads, towns, tiles }).filter(({ corner }) => corner === CORNER);

it('joins roads of one player where two or three of them meet', () => {
  expect(at({ [one]: 0 })).toEqual([]);
  for (const pair of [
    [one, two],
    [two, three],
    [three, one],
  ] as const) {
    expect(at({ [pair[0]]: 0, [pair[1]]: 0 })).toMatchObject([{ player: 0, arms: 2 }]);
  }
  expect(at({ [one]: 0, [two]: 0, [three]: 0 })).toMatchObject([{ player: 0, arms: 3 }]);
});

it('turns the bend toward the two roads that it joins', () => {
  const turns = [
    [one, two],
    [two, three],
    [three, one],
  ].map(([a = '', b = '']) => Math.round(((at({ [a]: 0, [b]: 0 })[0]?.turn ?? 0) * 180) / Math.PI));
  expect(new Set(turns.map((turn) => (turn + 360) % 360)).size).toBe(3);
});

it('does not join roads of different players, or through the town of a rival', () => {
  expect(at({ [one]: 0, [two]: 1 })).toEqual([]);
  expect(at({ [one]: 0, [two]: 0, [three]: 1 })).toMatchObject([{ player: 0, arms: 2 }]);
  const rival = { [CORNER]: { player: 1, city: false } };
  expect(at({ [one]: 0, [two]: 0 }, rival)).toEqual([]);
});

it('ends roads at the town of their owner, and leads only those along the shore past it', () => {
  const own = { [CORNER]: { player: 0, city: false } };
  expect(at({ [one]: 0, [two]: 0, [three]: 0 }, own)).toEqual([]);
  expect(at({ [one]: 0, [two]: 0 }, own, whole.slice(0, 1))).toMatchObject([{ arms: 2 }]);
  expect(at({ [one]: 0, [two]: 0 }, own, whole.slice(0, 2))).toMatchObject([{ arms: 1 }]);
});

it.each([1, 2, 3] as const)('reaches the ends of all %i roads, and no further', (arms) => {
  const position = joint(arms).getAttribute('position');
  const along = Array.from({ length: arms }, (_, arm) => {
    const angle = (arm * 2 * Math.PI) / 3;
    return Math.max(
      ...Array.from(
        { length: position.count },
        (_, index) =>
          position.getX(index) * Math.cos(angle) + position.getZ(index) * Math.sin(angle),
      ),
    );
  });
  for (const far of along) expect(far).toBeCloseTo(REACH);
});
