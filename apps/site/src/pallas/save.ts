import { z } from 'zod';
import { createLocalStore } from '@colosseum/core/localStore';
import type { Setup } from '@/pallas/engine/game';
import { actionSchema, PATRONS, SEATS, type Action } from '@/pallas/engine/state';
import { MODES } from '@/pallas/engine/tiles';
import { lengthSchema, roomShape, type RoomGame } from '@/pallas/room/messages';

/** Raise it when a rule changes, because an older game would no longer play out the same way. */
export const RULES = 17;

export interface Saved {
  rules: typeof RULES;
  setup: Setup;
  actions: Action[];
}

const savedSchema: z.ZodType<Saved> = z.object({
  rules: z.literal(RULES),
  setup: z.object({
    players: z
      .array(z.object({ patron: z.enum(PATRONS), bot: z.boolean() }))
      .min(SEATS.min)
      .max(SEATS.max)
      .refine((players) => new Set(players.map(({ patron }) => patron)).size === players.length),
    length: lengthSchema,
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

interface HostedRoom {
  code: string;
  rules: typeof RULES;
  game: RoomGame;
  at: number;
}
/** The room this browser is host of, so that a closed or reloaded page does not end the game. */
export const roomStore = createLocalStore<HostedRoom | null>({
  name: 'pallas.room',
  schema: z
    .object({
      code: z.string(),
      rules: z.literal(RULES),
      game: z.object({ ...roomShape, actions: z.array(actionSchema) }),
      at: z.number(),
    })
    .nullable(),
  fallback: null,
});
