import { z } from 'zod';
import { createLocalStore } from '@colosseum/core/localStore';
import type { Setup } from '@/pallas/engine/game';
import {
  actionSchema,
  LENGTHS,
  PATRONS,
  SEATS,
  type Action,
  type Length,
} from '@/pallas/engine/state';
import { MODES } from '@/pallas/engine/tiles';

/** Raise it when a rule changes, because an older game would no longer play out the same way. */
const RULES = 13;

export interface Saved {
  rules: typeof RULES;
  setup: Setup;
  actions: Action[];
}

const isLength = (value: unknown): value is Length =>
  typeof value === 'string' && Object.hasOwn(LENGTHS, value);

const savedSchema: z.ZodType<Saved> = z.object({
  rules: z.literal(RULES),
  setup: z.object({
    players: z
      .array(z.object({ patron: z.enum(PATRONS), bot: z.boolean() }))
      .min(SEATS.min)
      .max(SEATS.max)
      .refine((players) => new Set(players.map(({ patron }) => patron)).size === players.length),
    length: z.custom<Length>(isLength),
    mode: z.enum(MODES),
    seed: z.number().int().min(0),
  }),
  actions: z.array(actionSchema),
});

/** A game is what it began with and every move since. Playing them again gives it back. */
export const gameStore = createLocalStore<Saved | null>({
  name: 'pallas.game',
  schema: savedSchema.nullable(),
  fallback: null,
});
export const saveGame = (setup: Setup, actions: Action[]) =>
  gameStore.set({ rules: RULES, setup, actions });
