import type { LinkState } from '@colosseum/core/rooms';
import { BEAT_MS, SILENCE_MS, type Act, type RoomMessage } from '@/rooms/messages';

/** Often enough that a lost answer still arrives in time. */
const REPEAT_MS = 2_000;

interface GuestOptions<V, A> {
  id: string;
  name: string;
  send: (message: RoomMessage<V, A>) => void;
  isSeated: (view: V) => boolean;
  /** A newer view has come, with what was done here that the host does not know of yet. */
  onView: (view: V, waiting: Act<A>[]) => void;
  onLink: (link: LinkState) => void;
}

/** A guest's end of a room: hears one host, and repeats what was done here until it arrives. */
export function createGuestEnd<V extends { hostId: string }, A>(options: GuestOptions<V, A>) {
  const { id, name, send, isSeated, onView, onLink } = options;
  let link: LinkState = 'joining';
  let hostId: string | null = null;
  let rev = 0;
  let heardAt = Date.now();
  let saidAt = 0;
  let isDone = false;
  let acts: Act<A>[] = [];
  /** Later than anything done before, also when a lot is done at once. */
  let actedAt = 0;

  function say() {
    if (isDone) return;
    saidAt = Date.now();
    send({ kind: 'guest', name, rev, acts });
  }
  function turn(next: LinkState) {
    if (link === next) return;
    link = next;
    onLink(next);
  }

  const timer = setInterval(() => {
    const now = Date.now();
    if (now - saidAt >= (acts.length > 0 || rev === 0 ? REPEAT_MS : BEAT_MS)) say();
    if (link === 'open' && now - heardAt > SILENCE_MS) turn('lost');
  }, 1000);

  function stop() {
    isDone = true;
    clearInterval(timer);
  }

  return {
    act(action: A) {
      actedAt = Math.max(Date.now(), actedAt + 1);
      acts = [...acts, { at: actedAt, action }];
      say();
    },
    receive(from: string, message: RoomMessage<V, A>) {
      if (isDone || message.kind === 'guest') return;
      // The first to show a table of their own is the host, and nobody else can become it.
      if (message.kind === 'view' && message.view.hostId === from) hostId ??= from;
      if (from !== hostId && message.kind !== 'refused') return;
      if (message.kind === 'refused') {
        if (message.to !== id || (hostId !== null && hostId !== from)) return;
        stop();
        turn(message.why);
        return;
      }
      heardAt = Date.now();
      if (link === 'lost') turn('open');
      if (message.kind === 'beat') {
        if (message.rev > rev) say();
        return;
      }
      const acked = message.acks[id] ?? 0;
      acts = acts.filter(({ at }) => at > acked);
      if (message.rev <= rev) return;
      // A new game begins without whoever was away. Speaking up is enough to be seated again.
      if (!isSeated(message.view)) {
        say();
        return;
      }
      rev = message.rev;
      onView(message.view, acts);
      turn('open');
    },
    wake: say,
    leave() {
      if (!isDone)
        send({
          kind: 'guest',
          name,
          rev,
          acts: [{ at: Math.max(Date.now(), actedAt + 1), action: { do: 'leave' } }],
        });
      stop();
    },
  };
}
