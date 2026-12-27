// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { Arena, loadPhysics, type Happening } from '@/vulcan/engine/arena';
import type { Block } from '@/vulcan/engine/blocks';
import { APART, castle, duel, EAGLES, PLANS, STUFFS } from '@/vulcan/engine/castles';
import { forge, HARDNESSES, holds } from '@/vulcan/engine/chaos';
import {
  CHAPTERS,
  lesson,
  LEVEL_IDS,
  LEVELS,
  newsOf,
  sanctuary,
  stack,
  treasury,
} from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import { featherCount, POWERS } from '@/vulcan/engine/weapons';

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

  it('announce each kind of block where it first turns up, and nowhere else', () => {
    const news = LEVELS.flatMap((_, level) => newsOf(level));
    expect(new Set(news).size).toBe(news.length);
    expect(newsOf(LEVEL_IDS.indexOf('shelf'))).toContain('gorgon');
  });

  it('lend every power somewhere, and in Rome only the moon comes back from Greece', () => {
    const lent = (from: number, to?: number) =>
      new Set(LEVELS.slice(from, to).flatMap(({ powers = [] }) => powers));
    const greece = lent(0, CHAPTERS[0].length);
    const rome = lent(CHAPTERS[0].length);
    expect(new Set([...greece, ...rome]).size).toBe(POWERS.length);
    expect([...greece].filter((power) => rome.has(power))).toEqual(['moon']);
  });

  it('spread more gold over the last level than one flight of feathers can take', () => {
    const { blocks } = nth(LEVELS, LEVELS.length - 1);
    expect(count(blocks(), 'gold')).toBeGreaterThanOrEqual(2 * featherCount(1));
  });

  it('do not let the feathers empty the market before its stalls are open', () => {
    const { blocks } = nth(LEVELS, LEVEL_IDS.indexOf('market'));
    for (const x of [-1.6, 0, 1.6]) {
      const arena = new Arena(blocks());
      arena.throw({ weapon: 'feathers', from: [0, 6, 16], to: [x, 4, 0], heat: 1 });
      const all: Happening[] = [];
      for (let tick = 0; tick < 1000 && !arena.settled; tick++) all.push(...arena.step());
      const taken = all.filter(({ type }) => type === 'scored').length;
      expect(taken).toBeGreaterThan(0);
      expect(taken).toBeLessThanOrEqual(count(blocks(), 'gold') / 2);
    }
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
