import { z } from 'zod';
import { createCookieStore } from '@colosseum/core/cookieStore';
import type { Challenge } from '@/vulcan/challenge';
import { CHAPTERS, LEVEL_IDS, LEVELS, type LevelId } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import type { Medal } from '@/vulcan/engine/match';
import { POWERS, type Power, type Weapon } from '@/vulcan/engine/weapons';

export const CONTESTS = ['spoils', 'vigil', 'tongs'] as const;
export type Contest = (typeof CONTESTS)[number];

export interface Honors {
  medals: Partial<Record<LevelId, Medal>>;
  /** The most anyone has had when playing alone. */
  best: Partial<Record<Contest, number>>;
}

const medal = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const honorsSchema: z.ZodType<Honors> = z.object({
  medals: z.partialRecord(z.enum(LEVEL_IDS), medal),
  best: z.partialRecord(z.enum(CONTESTS), z.number().int().min(0)),
});

export const honorsStore = createCookieStore<Honors>({
  name: 'vulcan.honors',
  schema: honorsSchema,
  fallback: { medals: {}, best: {} },
});

/** What has been explained once, and is not explained again. */
export const metStore = createCookieStore<Weapon[]>({
  name: 'vulcan.met',
  schema: z.array(z.enum(['hammer', ...POWERS])),
  fallback: [],
});

/** Which of the hammer and what a god lends have yet to be explained to whoever plays this. */
export function strangers({ mode }: Challenge, lent: readonly Power[]): Weapon[] {
  // The lesson teaches the hammer itself, and in a duel everyone has chosen their own power.
  if (mode !== 'campaign' && mode !== 'chaos') return [];
  const met = metStore.get();
  const { medals } = honorsStore.get();
  const won = LEVELS.filter(({ id }) => medals[id] !== undefined);
  return (['hammer', ...lent] as const).filter(
    (each) =>
      !met.includes(each) && !won.some(({ powers }) => each === 'hammer' || powers?.includes(each)),
  );
}

export function meet(weapons: readonly Weapon[]): void {
  const met = metStore.get();
  const unmet = weapons.filter((each) => !met.includes(each));
  if (unmet.length) metStore.set([...met, ...unmet]);
}

/** Keeps the better of this medal and the one there was. */
export function keepMedal(id: LevelId, medal: Medal): void {
  const { medals, best } = honorsStore.get();
  if ((medals[id] ?? 0) < medal) honorsStore.set({ medals: { ...medals, [id]: medal }, best });
}

export function keepBest(contest: Contest, score: number): void {
  const { medals, best } = honorsStore.get();
  if ((best[contest] ?? 0) < score)
    honorsStore.set({ medals, best: { ...best, [contest]: score } });
}

/** The first level of each chapter is open, and each of the others once one before it has a medal. */
export function isOpen({ medals }: Honors, index: number): boolean {
  const start = index < CHAPTERS[0].length ? 0 : CHAPTERS[0].length;
  // A medal further on counts as well, for levels that were added in between later.
  const end = start ? LEVEL_IDS.length : CHAPTERS[0].length;
  return (
    index === start ||
    medals[nth(LEVEL_IDS, index - 1)] !== undefined ||
    LEVEL_IDS.slice(index, end).some((id) => medals[id] !== undefined)
  );
}
