import type { Action } from '@/pallas/engine/state';
import type { Deed, RoomView, Send } from '@/pallas/room/messages';
import { answerTo, inOrder, isSame, type RoomState, type RoomTable } from '@/pallas/room/table';
import { RULES } from '@/pallas/save';
import { createGuestEnd } from '@/rooms/guest';
import type { Act } from '@/rooms/messages';
import { createState } from '@/rooms/state';

/**
 * A seat in somebody else's room. What is played here is shown at once, and taken back in the
 * rare case that the host does not have it.
 */
export function createGuest({ id, send }: { id: string; send: Send }): RoomTable {
  const { get, set, subscribe } = createState<RoomState>({
    me: id,
    link: 'joining',
    room: null,
    log: null,
    epoch: 0,
    kept: true,
  });
  /** The host's moves, without what was only played here so far. */
  let confirmed: readonly Action[] = [];
  /** How many of them what is shown was last compared with. */
  let compared = 0;
  /** The latest offer made here, which the host may not have heard of yet. */
  let proposed: number | null = null;
  const end = createGuestEnd<RoomView, Deed>({
    id,
    name: '',
    send,
    isSeated: ({ seats }) => seats.some(({ player }) => player === id),
    onView,
    onLink: (link) => set({ link }),
  });

  function onView({ log, ...room }: RoomView, waiting: Act<Deed>[]) {
    const { room: before, log: shown, epoch } = get();
    const isNew = before?.seed !== room.seed;
    if (isNew) [confirmed, compared] = [[], 0];
    if (room.seed === null || room.rules !== RULES) {
      set({ room, log: null });
      return;
    }
    const from = confirmed.length - log.from;
    if (from >= 0) confirmed = [...confirmed, ...log.moves.slice(from)];
    if (confirmed.length < log.count) {
      set(isNew ? { room, log: null } : { room });
      if (!waiting.some(({ action }) => action.do === 'catchUp'))
        end.act({ do: 'catchUp', from: confirmed.length });
      return;
    }
    const next = [
      ...confirmed,
      ...waiting.flatMap(({ action }) =>
        action.do === 'play' && action.seed === room.seed && action.at >= confirmed.length
          ? [action.move]
          : [],
      ),
    ];
    const isTrue =
      isNew ||
      !shown ||
      (shown.length <= next.length &&
        shown.every((move, at) => at < compared || isSame(move, next[at])));
    compared = confirmed.length;
    set({ room, log: next, epoch: isTrue ? epoch : epoch + 1 });
  }

  return {
    ...end,
    get,
    subscribe,
    choose: (patron) => end.act({ do: 'patron', patron }),
    play(moves) {
      const { room, log } = get();
      if (!log || !room || room.seed === null) return;
      const played = moves.map(inOrder);
      set({ log: [...log, ...played] });
      for (const [n, move] of played.entries())
        end.act({ do: 'play', seed: room.seed, at: log.length + n, move });
    },
    propose(action) {
      const offerId = Date.now();
      proposed = offerId;
      end.act({ do: 'offer', id: offerId, action });
      return answerTo({ get, subscribe }, offerId);
    },
    withdraw() {
      if (proposed !== null) end.act({ do: 'withdraw', id: proposed });
    },
    answer(isAgreed) {
      const { room } = get();
      if (!room?.offer) return;
      set({ room: { ...room, offer: { ...room.offer, answer: isAgreed } } });
      end.act({ do: 'answer', id: room.offer.id, isAgreed });
    },
    host: null,
  };
}
