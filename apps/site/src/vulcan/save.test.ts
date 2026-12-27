import { beforeEach, describe, expect, it } from 'vitest';
import { CHAPTERS } from '@/vulcan/engine/levels';
import { honorsStore, isOpen, keepBest, keepMedal, meet, metStore, strangers } from '@/vulcan/save';

beforeEach(() => {
  honorsStore.clear();
  metStore.clear();
});

it('keeps the better medal', () => {
  keepMedal('kindling', 2);
  keepMedal('kindling', 1);
  expect(honorsStore.get().medals.kindling).toBe(2);
  keepMedal('kindling', 3);
  expect(honorsStore.get().medals.kindling).toBe(3);
});

it('keeps the best score of each contest', () => {
  keepBest('spoils', 7);
  keepBest('spoils', 4);
  keepBest('tongs', 2);
  expect(honorsStore.get().best).toEqual({ spoils: 7, tongs: 2 });
});

it('opens a level once the one before it has any medal', () => {
  expect(isOpen(honorsStore.get(), 0)).toBe(true);
  expect(isOpen(honorsStore.get(), 1)).toBe(false);
  keepMedal('kindling', 1);
  expect(isOpen(honorsStore.get(), 1)).toBe(true);
  expect(isOpen(honorsStore.get(), 2)).toBe(false);
});

it('opens Rome from the start, one level at a time', () => {
  const rome = CHAPTERS[0].length;
  expect(isOpen(honorsStore.get(), rome)).toBe(true);
  expect(isOpen(honorsStore.get(), rome + 1)).toBe(false);
});

it('keeps a level open that came in before one with a medal', () => {
  keepMedal('colossus', 1);
  expect(isOpen(honorsStore.get(), CHAPTERS[0].indexOf('underworld'))).toBe(true);
  expect(isOpen(honorsStore.get(), CHAPTERS[0].length + 1)).toBe(false);
});

describe('what has yet to be explained', () => {
  const campaign = { mode: 'campaign', level: 0 } as const;
  const chaos = { mode: 'chaos', hardness: 'ember', people: 1, computers: 0 } as const;

  it('is the hammer at first, and each power the first time it is lent', () => {
    expect(strangers(campaign, [])).toEqual(['hammer']);
    meet(['hammer']);
    expect(strangers(campaign, [])).toEqual([]);
    expect(strangers(campaign, ['quake'])).toEqual(['quake']);
    meet(['quake']);
    expect(strangers(campaign, ['quake', 'abyss'])).toEqual(['abyss']);
    expect(strangers(chaos, ['quake'])).toEqual([]);
  });

  it('is nothing that a level was won with before this was kept', () => {
    keepMedal('vault', 1);
    expect(strangers(campaign, ['bolt', 'moon'])).toEqual(['moon']);
  });

  it('is nothing in the lesson, which teaches it, or in a duel, where it was chosen', () => {
    const person = { bot: false, powers: ['bolt'] } as const;
    const duel = { mode: 'duel', plan: 0, stuff: 'timber', players: [person, person] } as const;
    expect(strangers({ mode: 'lesson' }, [])).toEqual([]);
    expect(strangers(duel, ['bolt'])).toEqual([]);
  });
});
