import { z } from 'zod';
import { LONGEST, OPINIONS, viewSchema } from '@/trivia/rules';

/** What anyone at the table may do. Everything else is up to the host. */
export const actionSchema = z.discriminatedUnion('do', [
  z.object({ do: z.literal('add'), category: z.string().max(LONGEST.category) }),
  z.object({ do: z.literal('drop'), category: z.string().max(LONGEST.category) }),
  z.object({
    do: z.literal('answer'),
    number: z.number().int(),
    text: z.string().max(LONGEST.answer * 2),
    wager: z.number().int(),
  }),
  z.object({ do: z.literal('opine'), number: z.number().int(), opinion: z.enum(OPINIONS) }),
  z.object({ do: z.literal('leave') }),
]);
export type Action = z.infer<typeof actionSchema>;

/**
 * Messages can be lost, so guests repeat what they did until a view says it has arrived. `rev`
 * grows with every change of the view, and tells a guest who has missed one.
 */
export const messageSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('guest'),
    name: z.string().max(LONGEST.name * 2),
    rev: z.number(),
    acts: z.array(z.object({ at: z.number(), action: actionSchema })).max(20),
  }),
  z.object({
    kind: z.literal('view'),
    rev: z.number(),
    view: viewSchema,
    /** The latest action that has arrived from each guest. */
    acks: z.record(z.string(), z.number()),
  }),
  z.object({ kind: z.literal('beat'), rev: z.number() }),
  z.object({ kind: z.literal('refused'), to: z.string(), why: z.enum(['full', 'removed']) }),
]);
export type Message = z.infer<typeof messageSchema>;
export type Send = (message: Message) => void;

export const BEAT_MS = 8_000;
/** Longer than three beats without a word, and someone is taken to be gone. */
export const SILENCE_MS = 28_000;
