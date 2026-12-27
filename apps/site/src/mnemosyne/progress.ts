import { z } from 'zod';
import { createLocalStore } from '@colosseum/core/localStore';
import type { Random } from '@colosseum/core/random';
import { LEVELS, WORDS, type Level, type Word } from '@/mnemosyne/words';

/** Word to meaning, meaning to word, or either with archaic words and phrases as well. */
export const MODES = ['define', 'name', 'open'] as const;
export type Mode = (typeof MODES)[number];

/** What an AI knows about a word it suggests. */
export type Suggestion = Omit<Word, 'level' | 'open'>;

export interface Progress {
  won: string[];
  /** `due` is the value `count` must reach before the word returns. */
  missed: { word: Word; due: number }[];
  /** Words found by the AI, each for the mode that asked for it. */
  found: (Word & { mode: Mode })[];
  level: Level;
  streak: number;
  count: number;
  /** Deals the words out between the modes. Zero until the first visit. */
  salt: number;
  /** The order of the words in each mode, so that no two run alike. */
  seeds: Record<Mode, number>;
}

export const FRESH: Progress = {
  won: [],
  missed: [],
  found: [],
  level: 1,
  streak: 0,
  count: 0,
  salt: 0,
  seeds: { define: 0, name: 0, open: 0 },
};

const MAX_FOUND = 150;
const MAX_LEVEL = 5;
const MAX_MEANINGS = 3;

/** The same words, dealt out and ordered anew. */
export function reseeded(progress: Progress, random: Random): Progress {
  const seed = () => 1 + Math.floor(random() * 0xfffffffe);
  return {
    ...progress,
    salt: seed(),
    seeds: { define: seed(), name: seed(), open: seed() },
  };
}

/** Words were first saved with one meaning each, and nothing on how to say them. */
const wordSchema = z
  .object({
    word: z.string(),
    say: z.string().catch(''),
    ipa: z.string().catch(''),
    meaning: z.string().optional(),
    meanings: z.array(z.string()).catch([]),
    example: z.string().catch(''),
    level: z.literal(LEVELS),
    open: z.boolean(),
  })
  .transform(({ meaning, ...saved }): Word => {
    if (saved.meanings.length > 0) return saved;
    const known = WORDS.find(({ word }) => word === saved.word);
    return known ?? { ...saved, meanings: meaning ? [meaning] : [] };
  })
  .refine(({ meanings }) => meanings.length > 0);
const foundSchema = z
  .object({ mode: z.enum(MODES).optional() })
  .loose()
  .transform((saved, context) => {
    const word = wordSchema.safeParse(saved);
    if (word.success)
      return { ...word.data, mode: saved.mode ?? (word.data.open ? 'open' : 'define') };
    context.addIssue({ code: 'custom' });
    return z.NEVER;
  });
const counter = z.number().int().min(0).catch(0);

/** Each part recovers alone, so one damaged value does not cost someone all their words. */
const progressSchema: z.ZodType<Progress> = z.object({
  won: z.array(z.string()).catch([]),
  missed: z.array(z.object({ word: wordSchema, due: z.number() })).catch([]),
  found: z.array(foundSchema).catch([]),
  level: z.literal(LEVELS).catch(1),
  streak: counter,
  count: counter,
  salt: counter,
  seeds: z.object({ define: counter, name: counter, open: counter }).catch(FRESH.seeds),
});

export const progressStore = createLocalStore<Progress>({
  name: 'mnemosyne.progress',
  schema: progressSchema,
  fallback: FRESH,
});

export const letters = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^\p{L}]/gu, '');

/** Always the same number for the same text and seed. */
function hash(text: string, seed: number): number {
  let h = seed >>> 0;
  for (const letter of text) h = Math.imul(h ^ (letter.codePointAt(0) ?? 0), 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}
const shuffledBy = (words: readonly Word[], seed: number) =>
  words
    .map((word) => ({ word, at: hash(word.word, seed) }))
    .sort((a, b) => a.at - b.at)
    .map(({ word }) => word);

/** The words that belong to a mode. Two modes never share one, so neither gives another away. */
export function bank({ salt, found }: Progress, mode: Mode): Word[] {
  const own = found.filter((word) => word.mode === mode);
  if (mode === 'open') return [...WORDS.filter(({ open }) => open), ...own];
  const half = LEVELS.flatMap((level) =>
    shuffledBy(
      WORDS.filter((word) => !word.open && word.level === level),
      salt,
    ).filter((_, i) => (i % 2 === 0) === (mode === 'define')),
  );
  return [...half, ...own];
}

/** Words of this mode never asked before, in its own order. `avoid` are not to be asked now. */
export function unasked(
  progress: Progress,
  mode: Mode,
  avoid: readonly string[] = [],
  anyLevel = mode === 'open',
): Word[] {
  const used = new Set([
    ...progress.won,
    ...progress.missed.map(({ word }) => word.word),
    ...avoid,
  ]);
  const words = bank(progress, mode).filter(
    ({ word, level }) => !used.has(word) && (anyLevel || level === progress.level),
  );
  return shuffledBy(words, progress.seeds[mode]);
}

/** Prefers a missed word that is due, from whichever mode, then an unasked one. */
export function nextWord(progress: Progress, mode: Mode, avoid: readonly string[] = []) {
  const due = progress.missed.find(
    ({ word, due: at }) =>
      at <= progress.count && !avoid.includes(word.word) && (mode === 'open' || !word.open),
  );
  if (due) return { word: due.word, returning: true };
  const [word] = unasked(progress, mode, avoid);
  return word && { word, returning: false };
}

/** What is left when a level is used up and no new words can be found. */
export function anyWord(progress: Progress, mode: Mode, avoid: readonly string[] = []) {
  const [word] = unasked(progress, mode, avoid, true);
  if (word) return { word, returning: false };
  return nextWord({ ...progress, count: Infinity }, mode, avoid);
}

/** A won word is never asked again; a missed one returns after three to five more. */
export function record(progress: Progress, word: Word, won: boolean, random: Random): Progress {
  const count = progress.count + 1;
  const missed = progress.missed.filter((entry) => entry.word.word !== word.word);
  if (!won) {
    const due = count + 3 + Math.floor(random() * 3);
    return { ...progress, count, streak: 0, missed: [...missed, { word, due }] };
  }
  const streak = progress.streak + 1;
  const rises = streak % 2 === 0 && progress.level < MAX_LEVEL;
  return {
    ...progress,
    count,
    streak,
    missed,
    won: [...new Set([...progress.won, word.word])],
    found: progress.found.filter((entry) => entry.word !== word.word),
    level: rises ? ((progress.level + 1) as Level) : progress.level,
  };
}

/** Tidies what an AI says about a word, which is not taken for it. Null if it cannot be used. */
export function tidy(suggestion: Suggestion): Suggestion | null {
  const word = suggestion.word.trim();
  const key = letters(word);
  const meanings = suggestion.meanings
    .map((meaning) => meaning.trim())
    .filter((meaning) => meaning && meaning.length <= 200 && !letters(meaning).includes(key))
    .slice(0, MAX_MEANINGS);
  if (!/^[\p{L}\p{M}][\p{L}\p{M}'’ -]{1,39}$/u.test(word) || meanings.length === 0) return null;
  const short = (text: string, longest: number) =>
    text.trim().length <= longest ? text.trim() : '';
  return {
    word,
    say: short(suggestion.say, 60),
    ipa: short(suggestion.ipa.replace(/[/[\]]/g, ''), 60),
    meanings,
    example: short(suggestion.example, 240),
  };
}

/** Adds the words that can be asked fairly to those of a mode. */
export function addFound(
  progress: Progress,
  suggestions: readonly Suggestion[],
  level: Level,
  mode: Mode,
): Progress {
  const open = mode === 'open';
  const known = new Set(
    [
      ...[...WORDS, ...progress.found, ...progress.missed.map((m) => m.word)].map((w) => w.word),
      ...progress.won,
    ].map(letters),
  );
  const added: Progress['found'] = [];
  for (const suggestion of suggestions) {
    const word = tidy(suggestion);
    const key = letters(suggestion.word);
    if (!word || known.has(key) || (!open && word.word.includes(' '))) continue;
    known.add(key);
    added.push({ ...word, level, open, mode });
  }
  return { ...progress, found: [...progress.found, ...added].slice(-MAX_FOUND) };
}
