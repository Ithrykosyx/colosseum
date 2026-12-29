import { z } from 'zod';
import type { Setup } from '@/pallas/engine/game';
import {
  actionSchema,
  PATRONS,
  SEATS,
  type Action,
  type ActionOf,
  type Length,
} from '@/pallas/engine/state';
import { MODES } from '@/pallas/engine/tiles';
import { roomSchema, type RoomMessage } from '@/rooms/messages';

export const lengthSchema: z.ZodType<Length> = z.enum(['short', 'standard', 'long']);

/** A place at the table of a room. */
const seatSchema = z.object({
  patron: z.enum(PATRONS),
  /** Meant for a computer from the start. */
  bot: z.boolean(),
  /** Whoever sits there. Null for computers, and while the seat waits for someone. */
  player: z.string().nullable(),
  gone: z.boolean(),
  /** A computer plays for whoever is gone, until they are back. */
  standIn: z.boolean(),
});
export type Seat = z.infer<typeof seatSchema>;

/** What a room is about, apart from the moves. `seed` is null until the game begins. */
export const roomShape = {
  seats: z.array(seatSchema).min(SEATS.min).max(SEATS.max),
  length: lengthSchema,
  mode: z.enum(MODES),
  seed: z.number().int().min(0).nullable(),
};
export type RoomGame = z.infer<z.ZodObject<typeof roomShape>> & { actions: Action[] };

export type Proposal = ActionOf<'barter' | 'truce'>;
const proposalSchema = actionSchema.refine(
  (action): action is Proposal => action.type === 'barter' || action.type === 'truce',
);
const offerSchema = z.object({
  id: z.number(),
  /** By turn, like everyone in a game. */
  by: z.number().int(),
  action: proposalSchema,
  /** Null until whoever was asked has made up their mind. */
  answer: z.boolean().nullable(),
});
export type RoomOffer = z.infer<typeof offerSchema>;

const viewSchema = z.object({
  ...roomShape,
  hostId: z.string(),
  /** The rules that the host plays by. A page of another version would see another game. */
  rules: z.number(),
  /** The latest of each player who has made any. */
  offers: z.array(offerSchema),
  /** Some of the moves: all from `from` on, or as many as go into one message. */
  log: z.object({
    count: z.number().int().min(0),
    from: z.number().int().min(0),
    moves: z.array(actionSchema),
  }),
});
export type RoomView = z.infer<typeof viewSchema>;

const deedSchema = z.discriminatedUnion('do', [
  z.object({ do: z.literal('patron'), patron: z.enum(PATRONS) }),
  /** The move that comes after the first `at`, in the game that began with `seed`. */
  z.object({
    do: z.literal('play'),
    seed: z.number(),
    at: z.number().int().min(0),
    move: actionSchema,
  }),
  z.object({ do: z.literal('offer'), id: z.number(), action: proposalSchema }),
  z.object({ do: z.literal('withdraw'), id: z.number() }),
  z.object({ do: z.literal('answer'), id: z.number(), isAgreed: z.boolean() }),
  /** Moves are missing here, from this one on. */
  z.object({ do: z.literal('catchUp'), from: z.number().int().min(0) }),
]);
/** What guests may do. Everything else is up to the host. */
export type Deed = z.infer<typeof deedSchema>;

export const messageSchema = roomSchema(viewSchema, deedSchema);
export type Message = RoomMessage<RoomView, Deed>;
export type Send = (message: Message) => void;

export const setupOf = (game: Omit<RoomGame, 'actions'>, seed: number): Setup => ({
  players: game.seats.map(({ patron, bot }) => ({ patron, bot })),
  length: game.length,
  mode: game.mode,
  seed,
});
