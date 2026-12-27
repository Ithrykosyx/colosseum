import { BEAT_MS, SILENCE_MS, type Action, type Send } from '@/trivia/messages';
import { createState, type Table } from '@/trivia/table';

/** Often enough that a lost answer still arrives in time. */
const REPEAT_MS = 2_000;

/** A seat at somebody else's table: shows what the host sends, and sends what is done here. */
export function createGuest({ id, name, send }: { id: string; name: string; send: Send }): Table {
  const { get, set, subscribe } = createState({
    me: id,
    view: null,
    endsAt: null,
    link: 'joining',
    trouble: null,
  });
  let hostId: string | null = null;
  let rev = 0;
  let heardAt = Date.now();
  let saidAt = 0;
  let isDone = false;
  let acts: { at: number; action: Action }[] = [];

  function say() {
    if (isDone) return;
    saidAt = Date.now();
    send({ kind: 'guest', name, rev, acts });
  }

  const timer = setInterval(() => {
    const now = Date.now();
    if (now - saidAt >= (acts.length > 0 || rev === 0 ? REPEAT_MS : BEAT_MS)) say();
    if (get().link === 'open' && now - heardAt > SILENCE_MS) set({ link: 'lost' });
  }, 1000);

  function stop(link: 'full' | 'removed') {
    isDone = true;
    clearInterval(timer);
    set({ link });
  }

  return {
    get,
    subscribe,
    host: null,
    act(action) {
      acts = [...acts, { at: Math.max(Date.now(), (acts.at(-1)?.at ?? 0) + 1), action }];
      say();
    },
    receive(from, message) {
      if (isDone || message.kind === 'guest') return;
      // The first to show a table of their own is the host, and nobody else can become it.
      if (message.kind === 'view' && message.view.hostId === from) hostId ??= from;
      if (from !== hostId && message.kind !== 'refused') return;
      if (message.kind === 'refused') {
        if (message.to === id && (hostId === null || hostId === from)) stop(message.why);
        return;
      }
      heardAt = Date.now();
      if (get().link === 'lost') set({ link: 'open' });
      if (message.kind === 'beat') {
        if (message.rev > rev) say();
        return;
      }
      const acked = message.acks[id] ?? 0;
      acts = acts.filter(({ at }) => at > acked);
      if (message.rev <= rev) return;
      const { view } = message;
      // A new game begins without whoever was away. Speaking up is enough to be seated again.
      if (!view.players.some((player) => player.id === id)) {
        say();
        return;
      }
      rev = message.rev;
      set({
        view,
        endsAt: view.left === null ? null : Date.now() + view.left,
        link: 'open',
      });
    },
    wake: say,
    leave() {
      if (!isDone)
        send({ kind: 'guest', name, rev, acts: [{ at: Date.now(), action: { do: 'leave' } }] });
      isDone = true;
      clearInterval(timer);
    },
  };
}
