import { expect, it } from 'vitest';
import { seeded } from '@colosseum/core/random';
import { FACES, gravityAt, SHAKE, throwDice, type Throw } from '@/pallas/scene/dice';

const throws = Array.from({ length: 60 }, (_, index) => {
  const values = [1 + (index % 6), 1 + ((index * 5 + 2) % 6)];
  return { values, thrown: throwDice(values, seeded(index + 1)) };
});
/** What lies on top at the end, or nothing if a die leans on an edge. */
const onTop = ({ frames, faces }: Throw) =>
  frames.at(-1)?.map(({ turn }, index) => {
    const whole = faces[index] && turn.clone().multiply(faces[index]);
    return FACES.find(({ normal }) => whole && normal.clone().applyQuaternion(whole).y > 0.999)
      ?.value;
  });

it('always lands flat, on the numbers that were rolled', () => {
  for (const { values, thrown } of throws) expect(onTop(thrown)).toEqual(values);
});

it('is over soon, and leaves the dice on the table and apart', () => {
  for (const { thrown } of throws) {
    expect(thrown.seconds).toBeLessThan(2.5);
    const [one, other] = thrown.frames.at(-1) ?? [];
    expect(one?.at.y).toBeCloseTo(0.5);
    expect(one && other && one.at.distanceTo(other.at)).toBeGreaterThan(0.95);
  }
});

it('leaves the hand upward, and bounces', () => {
  const bounces = throws.map(({ thrown }) => {
    const each = thrown.faces.map((_, index) => {
      // From the last moment in the hand.
      const heights = thrown.frames.map((dice) => dice[index]?.at.y ?? 0).slice(SHAKE * 60 - 1);
      expect(Math.max(...heights)).toBeGreaterThan((heights[0] ?? Infinity) + 0.1);
      let lowest = Infinity;
      return Math.max(
        ...heights.slice(heights.indexOf(Math.max(...heights))).map((height) => {
          lowest = Math.min(lowest, height);
          return height - lowest;
        }),
      );
    });
    return Math.max(...each);
  });
  // Now and then both land on a flat side, which leaves them nothing to bounce off.
  expect(bounces.filter((bounce) => bounce > 0.1).length).toBeGreaterThan(throws.length * 0.8);
});

it('pulls harder and harder once a throw has gone on for a second and a half', () => {
  expect(gravityAt(0.2)).toBe(gravityAt(1.5));
  const [one, two, three] = [1.6, 1.7, 1.8].map(gravityAt);
  expect((two ?? 0) / (one ?? 1)).toBeGreaterThan(1.2);
  expect((three ?? 0) / (two ?? 1)).toBeCloseTo((two ?? 0) / (one ?? 1));
});
