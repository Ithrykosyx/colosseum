import { afterEach, describe, expect, it } from 'vitest';
import { seeded } from '@colosseum/core/random';
import {
  addFound,
  anyWord,
  bank,
  FRESH,
  nextWord,
  progressStore,
  record,
  reseeded,
  unasked,
  type Mode,
  type Progress,
} from '@/mnemosyne/progress';
import { WORDS, type Word } from '@/mnemosyne/words';

const first = () => 0;
const almostOne = () => 0.999;
const word = (name: string): Word => ({
  word: name,
  say: '',
  ipa: '',
  meanings: ['a thing'],
  example: '',
  level: 1,
  open: false,
});
const [apple, pear] = [word('apple'), word('pear')];

afterEach(() => {
  progressStore.set(FRESH);
});

describe('record', () => {
  it('raises the level after every second word in a row, up to the highest', () => {
    const levels: number[] = [];
    let progress = FRESH;
    for (let i = 0; i < 12; i++) {
      progress = record(progress, word(`word${i}`), true, first);
      levels.push(progress.level);
    }
    expect(levels).toEqual([1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 5, 5]);
  });

  it('starts the row again after a miss, and keeps the level', () => {
    let progress = record({ ...FRESH, level: 3 }, apple, true, first);
    progress = record(progress, pear, false, first);
    progress = record(progress, word('plum'), true, first);
    expect(progress).toMatchObject({ level: 3, streak: 1 });
  });

  it('takes a missed word off the waiting list once it is won', () => {
    const missed = record(FRESH, apple, false, first);
    expect(record(missed, apple, true, first)).toMatchObject({ missed: [], won: ['apple'] });
  });
});

describe('a missed word', () => {
  it.each([
    ['three', first, 3],
    ['five', almostOne, 5],
  ])('returns after %s more questions', (_, random, wait) => {
    let progress = record(FRESH, apple, false, random);
    for (let i = 0; i < wait; i++) {
      expect(nextWord(progress, 'define')?.returning).toBe(false);
      progress = record(progress, word(`word${i}`), true, first);
    }
    // It returns in whichever trial comes next, not only the one it was missed in.
    for (const mode of ['define', 'name', 'open'] as const) {
      expect(nextWord(progress, mode)).toEqual({ word: apple, returning: true });
    }
  });

  it('is not asked twice running', () => {
    const progress: Progress = { ...FRESH, missed: [{ word: apple, due: 0 }] };
    expect(nextWord(progress, 'define', ['apple'])?.word.word).not.toBe('apple');
  });

  it('stays in Open waters if it is archaic or a phrase', () => {
    const phrase = { ...apple, open: true };
    const progress: Progress = { ...FRESH, missed: [{ word: phrase, due: 0 }] };
    expect(nextWord(progress, 'name')?.returning).toBe(false);
    expect(nextWord(progress, 'open')?.word).toEqual(phrase);
  });
});

describe('choosing a word', () => {
  it('asks only everyday words of the current level outside Open waters', () => {
    const words = unasked({ ...FRESH, level: 4 }, 'define');
    expect(words.length).toBeGreaterThan(0);
    expect(words.every(({ level, open }) => level === 4 && !open)).toBe(true);
    expect(unasked(FRESH, 'open').every(({ open }) => open)).toBe(true);
  });

  it('uses other levels when this one is finished, and ends when every word is won', () => {
    const levelOne = bank(FRESH, 'define').filter(({ level }) => level === 1);
    const progress = { ...FRESH, won: levelOne.map((entry) => entry.word) };
    expect(nextWord(progress, 'define')).toBeUndefined();
    expect(anyWord(progress, 'define')?.word.level).toBeGreaterThan(1);

    const all = { ...FRESH, won: WORDS.map((entry) => entry.word) };
    expect(anyWord(all, 'define')).toBeUndefined();
  });
});

describe('the trials', () => {
  const MODES: Mode[] = ['define', 'name', 'open'];
  const order = (seed: number, mode: Mode) =>
    unasked(reseeded(FRESH, seeded(seed)), mode, [], true).map((entry) => entry.word);

  it('never share a word, and leave none out', () => {
    for (const seed of [1, 2, 3]) {
      const all = MODES.flatMap((mode) => order(seed, mode));
      expect(all).toHaveLength(WORDS.length);
      expect(new Set(all).size).toBe(WORDS.length);
    }
  });

  it('give two trials alike words of every level', () => {
    const progress = reseeded(FRESH, seeded(4));
    for (const level of [1, 2, 3, 4, 5] as const) {
      for (const mode of ['define', 'name'] as const) {
        expect(unasked({ ...progress, level }, mode).length).toBeGreaterThan(0);
      }
    }
  });

  it('are in a new order after every reset, each in its own', () => {
    for (const mode of MODES) {
      expect(order(1, mode)).toEqual(order(1, mode));
      expect(order(1, mode)).not.toEqual(order(2, mode));
    }
    const { seeds } = reseeded(FRESH, seeded(1));
    expect(new Set(Object.values(seeds)).size).toBe(3);
  });
});

describe('addFound', () => {
  const add = (progress: Progress, mode: Mode, ...pairs: [string, string][]) =>
    addFound(
      progress,
      pairs.map(([name, meaning]) => ({ ...word(name), meanings: [meaning] })),
      2,
      mode,
    ).found.map((entry) => entry.word);

  it('refuses words already known, repeated, or given away by their meaning', () => {
    const progress = { ...FRESH, won: ['zephyr'] };
    const found = add(
      progress,
      'define',
      ['Candid', 'frank'],
      ['Zephyr', 'a breeze'],
      ['gloaming', 'dusk'],
      ['Gloaming', 'twilight'],
      ['fern', 'a fern of the woods'],
    );
    expect(found).toEqual(['gloaming']);
  });

  it('allows phrases only in Open waters, and never markup', () => {
    const pairs: [string, string][] = [
      ['mutatis mutandis', 'with the necessary changes made'],
      ['<b>bold</b>', 'heavy'],
      ['', 'nothing'],
    ];
    expect(add(FRESH, 'name', ...pairs)).toEqual([]);
    expect(add(FRESH, 'open', ...pairs)).toEqual(['mutatis mutandis']);
  });
});

it('says how to say every word kept here, with a meaning and a sentence for each', () => {
  for (const { word: name, say, ipa, meanings, example } of WORDS) {
    expect([name, say, ipa, meanings[0], example].every(Boolean)).toBe(true);
  }
});

describe('saved progress', () => {
  it('completes words that were saved when each had one meaning and no more', () => {
    const old = { word: 'candid', meaning: 'frank', level: 1, open: false };
    const unknown = { word: 'gloaming', meaning: 'dusk', level: 2, open: false };
    localStorage.setItem(
      'mnemosyne.progress',
      JSON.stringify({ missed: [{ word: old, due: 3 }], found: [unknown] }),
    );
    const { missed, found } = progressStore.get();
    expect(missed[0]?.word).toEqual(WORDS.find((entry) => entry.word === 'candid'));
    expect(found).toMatchObject([{ word: 'gloaming', meanings: ['dusk'], mode: 'define' }]);
  });

  it('keeps the words won when another part is damaged', () => {
    localStorage.setItem(
      'mnemosyne.progress',
      JSON.stringify({ won: ['candid'], missed: 'broken', level: 99, count: -4 }),
    );
    expect(progressStore.get()).toEqual({ ...FRESH, won: ['candid'] });
  });
});
