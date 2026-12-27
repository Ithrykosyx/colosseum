// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { loadPhysics } from '@/vulcan/engine/arena';
import type { Block } from '@/vulcan/engine/blocks';
import { APART, castle, duel, EAGLES, PLANS, STUFFS } from '@/vulcan/engine/castles';
import { forge, HARDNESSES, holds } from '@/vulcan/engine/chaos';
import { lesson, LEVEL_IDS, LEVELS, sanctuary, stack, treasury } from '@/vulcan/engine/levels';

const count = (blocks: readonly Block[], kind: Block['kind']) =>
  blocks.filter((each) => each.kind === kind).length;

beforeAll(loadPhysics);

describe('castles', () => {
  const plans = Array.from({ length: PLANS }, (_, plan) => plan);

  it.each(STUFFS)('of %s all stand by themselves, with every eagle', (stuff) => {
    for (const plan of plans) {
      const blocks = castle(plan, stuff);
      expect(count(blocks, 'eagle')).toBe(EAGLES);
      expect(holds(blocks), `plan ${plan}`).toBe(true);
    }
  });

  it('are mostly made of what they are said to be', () => {
    for (const plan of plans) {
      expect(count(castle(plan, 'timber'), 'timber')).toBeGreaterThan(
        count(castle(plan, 'timber'), 'marble'),
      );
      expect(count(castle(plan, 'marble'), 'marble')).toBeGreaterThan(
        count(castle(plan, 'marble'), 'timber'),
      );
    }
  });

  it('are ten different ones', () => {
    expect(new Set(plans.map((plan) => JSON.stringify(castle(plan, 'timber')))).size).toBe(PLANS);
  });

  it('are the same for both sides of a duel, facing each other', () => {
    const blocks = duel(4, 'marble');
    const [one, two] = [0, 1].map((side) => blocks.filter((each) => each.side === side));
    expect(two).toHaveLength(one?.length ?? 0);
    one?.forEach(({ kind, size, at: [x, y, z] }, index) => {
      expect(two?.[index]).toMatchObject({ kind, size });
      const [farX = 0, farY, farZ = 0] = two?.[index]?.at ?? [];
      expect(farX).toBeCloseTo(-x);
      expect(farY).toBe(y);
      expect(farZ).toBeCloseTo(-z);
    });
    expect(APART).toBeGreaterThan(10);
  });
});

describe('levels', () => {
  it.each(LEVELS.map((level) => [level.id, level] as const))('%s stands', (_, level) => {
    const blocks = level.blocks();
    expect(count(blocks, 'gold')).toBeGreaterThan(0);
    expect(holds(blocks)).toBe(true);
    const [gold, silver, bronze] = level.medals;
    expect(gold).toBeLessThan(silver);
    expect(silver).toBeLessThan(bronze);
  });

  it('come in the order they are opened', () => {
    expect(LEVELS.map(({ id }) => id)).toEqual(LEVEL_IDS);
  });

  it('for the lesson and the contests stand too', () => {
    for (const blocks of [lesson(), treasury(), sanctuary(), stack()]) {
      expect(holds(blocks)).toBe(true);
    }
  });
});

describe('chaos', () => {
  it.each(HARDNESSES)('of %s always stands and has gold to bring down', (hardness) => {
    for (const seed of [1, 2, 3, 4]) {
      const { blocks, medals, powers } = forge(seed, hardness);
      expect(holds(blocks), `seed ${seed}`).toBe(true);
      expect(count(blocks, 'gold')).toBeGreaterThan(0);
      expect(medals[0]).toBeLessThan(medals[1]);
      expect(medals[1]).toBeLessThanOrEqual(medals[2]);
      expect(new Set(powers).size).toBe(powers.length);
    }
  });

  it('is the same for the same seed and another for another', () => {
    expect(forge(7, 'flame')).toEqual(forge(7, 'flame'));
    expect(forge(7, 'flame').blocks).not.toEqual(forge(8, 'flame').blocks);
  });

  it('builds more the harder it gets', () => {
    const size = (hardness: (typeof HARDNESSES)[number]) =>
      [1, 2, 3, 4].reduce((sum, seed) => sum + forge(seed, hardness).blocks.length, 0);
    expect(size('flame')).toBeGreaterThan(size('ember'));
    expect(size('inferno')).toBeGreaterThan(size('flame'));
  });
});
