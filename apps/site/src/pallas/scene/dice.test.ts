import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { seeded } from '@colosseum/core/random';
import { FACES, flipCoin, gravityAt, SHAKE, throwDice, type Throw } from '@/pallas/scene/dice';

const UP = new Vector3(0, 1, 0);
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

it('lies still at the end, and does not glide on', () => {
  for (const { thrown } of throws) {
    const [before, after] = [thrown.frames.at(-11), thrown.frames.at(-1)];
    before?.forEach(({ at }, index) => {
      const now = after?.[index]?.at ?? at;
      expect(Math.hypot(now.x - at.x, now.z - at.z)).toBeLessThan(0.02);
    });
  }
});

const flips = Array.from({ length: 40 }, (_, index) => {
  const isHeads = index % 2 === 0;
  return { isHeads, flipped: flipCoin(isHeads, seeded(index + 1)) };
});
/** How far the side of a coin that began on top points up, in each frame. */
const upward = ({ frames }: Throw) =>
  frames.map(([coin]) => (coin ? UP.clone().applyQuaternion(coin.turn).y : 0));

it('lands a coin flat, on the side it was told to', () => {
  for (const { isHeads, flipped } of flips) {
    const [faces] = flipped.faces;
    const coin = flipped.frames.at(-1)?.[0];
    const whole = coin && faces && coin.turn.clone().multiply(faces);
    const heads = whole ? UP.clone().applyQuaternion(whole).y : 0;
    expect(isHeads ? heads : -heads).toBeCloseTo(1);
    expect(coin?.at.y).toBeLessThan(0.1);
    expect(flipped.seconds).toBeLessThan(3);
  }
});

it('keeps a coin in the air for about a second, turning over again and again', () => {
  for (const { flipped } of flips) {
    const heights = flipped.frames.map(([coin]) => coin?.at.y ?? 0);
    const landed = heights.findIndex((height, frame) => frame > 20 && height < 0.5);
    expect(landed / 60).toBeGreaterThan(0.9);
    const flight = upward(flipped).slice(0, landed);
    const turns = flight.filter((up, frame) => frame > 0 && up * (flight[frame - 1] ?? up) < 0);
    // Each of them is half a turn.
    expect(turns.length).toBeGreaterThanOrEqual(8);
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
