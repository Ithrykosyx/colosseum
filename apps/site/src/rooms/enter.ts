import type { ZodType } from 'zod';
import type { AppId } from '@colosseum/core/apps';
import { openLink } from '@/rooms/link';

/** Someone's place in a room, as its host or as a guest. */
export interface Place<M> {
  receive: (from: string, message: M) => void;
  /** For whenever this browser has just come back to life. */
  wake: () => void;
  leave: () => void;
}

interface EnterOptions<M, P> {
  app: AppId;
  code: string;
  schema: ZodType<M>;
  /** Takes a place once it is known who this browser is there. */
  take: (link: { id: string; send: (message: M) => void }) => P;
}

/** Reaches a room, and takes a place in it until `leave` is called. */
export async function enterRoom<M, P extends Place<M>>(options: EnterOptions<M, P>) {
  const { app, code, schema, take } = options;
  const seat: { place?: P } = {};
  /** What arrives in the moment before there is a place to receive it. */
  const early: [string, M][] = [];
  const link = await openLink({
    app,
    code,
    schema,
    onMessage: (from, message) =>
      seat.place ? seat.place.receive(from, message) : early.push([from, message]),
    onOpen: () => seat.place?.wake(),
  });
  const place = take(link);
  seat.place = place;
  for (const [from, message] of early) place.receive(from, message);
  place.wake();
  return {
    place,
    leave: () => {
      place.leave();
      link.close();
    },
  };
}
