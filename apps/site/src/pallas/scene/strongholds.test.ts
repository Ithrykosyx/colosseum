import { expect, it } from 'vitest';
import { MOST_WORKS } from '@/pallas/engine/state';
import { mine, STRONGHOLDS } from '@/pallas/scene/strongholds';

function sizeOf(make: () => { getAttribute: (name: 'position') => unknown }) {
  const position = make().getAttribute('position') as {
    count: number;
    getX: (index: number) => number;
    getY: (index: number) => number;
    getZ: (index: number) => number;
  };
  const points = Array.from({ length: position.count }, (_, index) => ({
    far: Math.hypot(position.getX(index), position.getZ(index)),
    tall: position.getY(index),
  }));
  return {
    far: Math.max(...points.map(({ far }) => far)),
    tall: Math.max(...points.map(({ tall }) => tall)),
  };
}

it.each(['quarry', 'forest'] as const)(
  'has a taller stronghold in a %s for each turn that works on it',
  (land) => {
    const stages = STRONGHOLDS[land].map(sizeOf);
    expect(stages).toHaveLength(MOST_WORKS);
    const tall = stages.map((stage) => stage.tall);
    expect(tall).toEqual([...tall].sort((a, b) => a - b));
    // None leaves the land that it stands on.
    for (const { far } of stages) expect(far).toBeLessThan(0.48);
  },
);

it('leaves room for the number of a tile beside a mining town', () => {
  expect(sizeOf(() => mine(false)).far).toBeLessThan(0.26);
});
