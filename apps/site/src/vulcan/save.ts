import { z } from 'zod';
import { createCookieStore } from '@colosseum/core/cookieStore';
import { LEVEL_IDS, type LevelId } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import type { Medal } from '@/vulcan/engine/match';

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

/** The first level is open, and each of the others once the one before it has a medal. */
export const isOpen = ({ medals }: Honors, index: number) =>
  index === 0 || medals[nth(LEVEL_IDS, index - 1)] !== undefined;
