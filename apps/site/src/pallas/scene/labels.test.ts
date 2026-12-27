import { expect, it } from 'vitest';
import { overlap, spread, type Label } from '@/pallas/scene/labels';

const label = (id: number, ...places: Label['places'][number][]): Label => ({
  id,
  width: 40,
  height: 20,
  places,
});
/** How much the labels cover each other, once they are where they were put. */
function covered(labels: readonly Label[], chosen: ReadonlyMap<number, number>): number {
  const boxes = labels.map(({ id, places, width, height }) => {
    const place = places[chosen.get(id) ?? -1];
    if (!place) throw new Error(`Nowhere to put ${id}`);
    return { ...place, width, height };
  });
  return boxes.reduce(
    (sum, box, index) =>
      sum + boxes.slice(index + 1).reduce((all, other) => all + overlap(box, other), 0),
    0,
  );
}

it('leaves labels where they are best while nothing is in their way', () => {
  const labels = [label(1, { x: 0, y: 0 }, { x: 0, y: 50 }), label(2, { x: 41, y: 0 })];
  expect([...spread(labels, [], new Map())]).toEqual([
    [1, 0],
    [2, 0],
  ]);
});

it('moves labels apart, and no further than they have to go', () => {
  const labels = [
    label(1, { x: 0, y: 0 }, { x: 0, y: 200 }, { x: 0, y: 30 }),
    label(2, { x: 10, y: 0 }),
    label(3, { x: 20, y: 5 }, { x: 60, y: 5 }),
  ];
  const chosen = spread(labels, [], new Map());
  expect(covered(labels, chosen)).toBe(0);
  expect(chosen.get(1)).toBe(2);
});

it('keeps a label where it went, for as long as nothing comes in its way there', () => {
  const [one, two] = [label(1, { x: 0, y: 0 }, { x: 0, y: 40 }), label(2, { x: 0, y: 200 })];
  expect(spread([one, two], [], new Map([[1, 1]])).get(1)).toBe(1);
  const nearer = label(2, { x: 0, y: 45 });
  expect(spread([one, nearer], [], new Map([[1, 1]])).get(1)).toBe(0);
  // Land that has changed may have no such place any more.
  expect(spread([one, two], [], new Map([[1, 7]])).get(1)).toBe(0);
});

it('stays clear of what cannot move, and leaves its own land only for want of room', () => {
  const town = { x: 0, y: 0, width: 20, height: 20 };
  const roomy = label(1, { x: 0, y: 0 }, { x: 0, y: 60 }, { x: 0, y: 21, isAside: true });
  expect(spread([roomy], [town], new Map()).get(1)).toBe(1);
  const narrow = [
    label(1, { x: 0, y: 0 }, { x: 5, y: 0 }, { x: 0, y: 21, isAside: true }),
    label(2, { x: 0, y: 0 }),
  ];
  expect(covered(narrow, spread(narrow, [], new Map()))).toBe(0);
});
