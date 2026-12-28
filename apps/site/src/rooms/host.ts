import type { Refusal } from '@colosseum/core/rooms';
import { BEAT_MS, SILENCE_MS, type Leaving, type RoomMessage } from '@/rooms/messages';

/** Several changes in a row are sent as one. */
const GATHER_MS = 60;

interface HostOptions<V, A> {
  id: string;
  send: (message: RoomMessage<V, A>) => void;
  /** What guests are shown, asked for whenever it is sent. */
  view: () => V;
  players: () => readonly { id: string; gone: boolean }[];
  /** Seats someone who is new, or was gone. Says why not if there is no room for them. */
  admit: (id: string, name: string) => Refusal | null;
  obey: (id: string, action: A | Leaving) => void;
  /** Nothing has been heard of them for a while. */
  goAway: (id: string) => void;
}

/** The host's end of a room: who is there, what has arrived from them, and what they are told. */
export function createHostEnd<V, A>(options: HostOptions<V, A>) {
  const { id, send, view, players, admit, obey, goAway } = options;
  let rev = Date.now();
  let telling: ReturnType<typeof setTimeout> | undefined;
  const heardAt = new Map(players().map((player) => [player.id, Date.now()]));
  const acks: Record<string, number> = {};
  const removed = new Set<string>();

  function tell() {
    telling ??= setTimeout(() => {
      telling = undefined;
      send({ kind: 'view', rev, view: view(), acks: { ...acks } });
    }, GATHER_MS);
  }

  const timer = setInterval(() => {
    send({ kind: 'beat', rev });
    for (const { id: player, gone } of players()) {
      const heard = heardAt.get(player) ?? 0;
      if (player !== id && !gone && Date.now() - heard > SILENCE_MS) goAway(player);
    }
  }, BEAT_MS);

  return {
    /** The view is another one now. */
    changed: () => {
      rev = Math.max(Date.now(), rev + 1);
      tell();
    },
    receive: (from: string, message: RoomMessage<V, A>) => {
      if (message.kind !== 'guest' || from === id) return;
      if (removed.has(from)) {
        send({ kind: 'refused', to: from, why: 'removed' });
        return;
      }
      heardAt.set(from, Date.now());
      const seated = players().find((player) => player.id === from);
      const isLeaving = message.acts.some(({ action }) => isLeave(action));
      if ((!seated || seated.gone) && !isLeaving) {
        const why = admit(from, message.name);
        if (why) {
          send({ kind: 'refused', to: from, why });
          return;
        }
      }
      for (const { at, action } of message.acts) {
        if (at <= (acks[from] ?? 0)) continue;
        acks[from] = at;
        obey(from, action);
        tell();
      }
      if (message.rev < rev) tell();
    },
    /** Keeps someone out from now on. */
    remove: (player: string) => {
      removed.add(player);
      send({ kind: 'refused', to: player, why: 'removed' });
    },
    close: () => {
      clearInterval(timer);
      clearTimeout(telling);
    },
  };
}

export const isLeave = (action: unknown): action is Leaving =>
  typeof action === 'object' && action !== null && 'do' in action && action.do === 'leave';
