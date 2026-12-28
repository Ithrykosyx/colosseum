import { z, type ZodType } from 'zod';
import { REFUSALS, type Refusal } from '@colosseum/core/rooms';

/** Longer than any name that can be typed, as letters may count twice. */
const LONGEST_NAME = 40;
/** What a guest does while nothing gets through is kept until it does. */
const MOST_WAITING = 60;

/** The one thing that can be done in every room. */
const leavingSchema = z.object({ do: z.literal('leave') });
export type Leaving = z.infer<typeof leavingSchema>;

export interface Act<A> {
  at: number;
  action: A | Leaving;
}
export interface GuestMessage<A> {
  kind: 'guest';
  name: string;
  rev: number;
  acts: Act<A>[];
}
export interface ViewMessage<V> {
  kind: 'view';
  rev: number;
  view: V;
  /** The latest action that has arrived from each guest. */
  acks: Record<string, number>;
}
/**
 * Messages can be lost, so guests repeat what they did until a view says it has arrived. `rev`
 * grows with every change of the view, and tells a guest who has missed one.
 */
export type RoomMessage<V, A> =
  | GuestMessage<A>
  | ViewMessage<V>
  | { kind: 'beat'; rev: number }
  | { kind: 'refused'; to: string; why: Refusal };

/** What may be said in the rooms of an app that shows `view` and lets guests do `action`. */
export function roomSchema<V, A>(view: ZodType<V>, action: ZodType<A>): ZodType<RoomMessage<V, A>> {
  return z.union([
    z.object({
      kind: z.literal('guest'),
      name: z.string().max(LONGEST_NAME),
      rev: z.number(),
      acts: z
        .array(z.object({ at: z.number(), action: z.union([leavingSchema, action]) }))
        .max(MOST_WAITING),
    }),
    z.object({
      kind: z.literal('view'),
      rev: z.number(),
      view,
      acks: z.record(z.string(), z.number()),
    }),
    z.object({ kind: z.literal('beat'), rev: z.number() }),
    z.object({ kind: z.literal('refused'), to: z.string(), why: z.enum(REFUSALS) }),
  ]);
}

export const BEAT_MS = 8_000;
/** Longer than three beats without a word, and someone is taken to be gone. */
export const SILENCE_MS = 28_000;
