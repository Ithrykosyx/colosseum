import type { LinkState } from '@colosseum/core/rooms';
import { actionSchema, type Action, type Length, type Patron } from '@/pallas/engine/state';
import type { Mode } from '@/pallas/engine/tiles';
import type { Message, Proposal, RoomView, Seat } from '@/pallas/room/messages';
import type { Place } from '@/rooms/enter';

/** A room as this browser sees it, whether it is the host's or a guest's. */
export interface RoomState {
  me: string;
  link: LinkState;
  /** Null until the host has been heard. */
  room: Omit<RoomView, 'log'> | null;
  /** Every move so far, or null until they are all here. */
  log: readonly Action[] | null;
  /** Grows when moves that were shown here turn out never to have been made. */
  epoch: number;
  /** Whether the browser keeps the game. Only the host's has to. */
  kept: boolean;
}

export interface RoomHost {
  arrange: (change: { seats?: Seat[]; length?: Length; mode?: Mode }) => void;
  /** Begins, if nobody is waited for any more. */
  start: () => void;
  /** Lets a computer play for someone who is gone, until they are back. */
  standIn: (seat: number) => void;
  /** Back to choosing seats, with everyone still in the room. */
  toLobby: () => void;
}

export interface RoomTable extends Place<Message> {
  get: () => RoomState;
  subscribe: (listener: () => void) => () => void;
  /** Goes by another god, if that one is free. */
  choose: (patron: Patron) => void;
  /** Plays moves the rules allow, for whoever this is. The host also does so for computers. */
  play: (moves: readonly Action[]) => void;
  /** Asks a person, and says what they answered. Null if it was called off, or came to nothing. */
  propose: (action: Proposal) => Promise<boolean | null>;
  /** Calls off what was asked last. */
  withdraw: () => void;
  answer: (offerId: number, isAgreed: boolean) => void;
  /** Null for guests. */
  host: RoomHost | null;
}

/** In the order of the schema, so that moves from everywhere can be compared as text. */
export const inOrder = (move: Action): Action => actionSchema.parse(move);
export const isSame = (a: Action | undefined, b: Action | undefined) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Waits for the answer to an offer. The host may not have heard of it yet. */
export function answerTo(
  { get, subscribe }: Pick<RoomTable, 'get' | 'subscribe'>,
  id: number,
): Promise<boolean | null> {
  return new Promise((resolve) => {
    let isKnown = false;
    const look = () => {
      const offer = get().room?.offers.find((each) => each.id === id);
      isKnown ||= offer !== undefined;
      if (!isKnown || offer?.answer === null) return;
      stop();
      resolve(offer?.answer ?? null);
    };
    const stop = subscribe(look);
    look();
  });
}
