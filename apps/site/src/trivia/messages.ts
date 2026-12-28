import { z } from 'zod';
import { roomSchema, type RoomMessage } from '@/rooms/messages';
import { LONGEST, OPINIONS, viewSchema, type View } from '@/trivia/rules';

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
]);
export type Action = z.infer<typeof actionSchema>;

export const messageSchema = roomSchema(viewSchema, actionSchema);
export type Message = RoomMessage<View, Action>;
export type Send = (message: Message) => void;
