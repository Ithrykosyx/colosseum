import { useEffect, useState } from 'react';
import { createGuest } from '@/pallas/room/guest';
import { createHost } from '@/pallas/room/host';
import { messageSchema } from '@/pallas/room/messages';
import type { RoomTable } from '@/pallas/room/table';
import { roomStore, RULES } from '@/pallas/save';
import { isRecent } from '@/rooms/address';
import { enterRoom } from '@/rooms/enter';
import { useAwake } from '@/rooms/useAwake';

/** Longer than it takes a page that is being closed to let go of its room. */
const LET_GO_MS = 1_500;

/**
 * Holds on to being the host until `signal`, or waits while another tab is. Two of them would
 * play two different games.
 */
async function holdRoom(signal: AbortSignal, enter: () => Promise<void>): Promise<void> {
  if (!('locks' in navigator)) return enter();
  try {
    await navigator.locks.request('pallas.room', { signal }, async () => {
      await enter();
      if (!signal.aborted)
        await new Promise((resolve) => signal.addEventListener('abort', resolve));
    });
  } catch (error) {
    if (!signal.aborted) throw error;
  }
}

/** The room of this code: this browser's own if it opened it, and otherwise somebody else's. */
export function useRoom(code: string) {
  const [table, setTable] = useState<RoomTable | null>(null);
  const [isElsewhere, setElsewhere] = useState(false);

  useEffect(() => {
    const over = new AbortController();
    const enter = async () => {
      const kept = roomStore.get();
      const own = kept?.code === code && isRecent(kept, Date.now()) ? kept.game : null;
      const { place, leave } = await enterRoom({
        app: 'pallas',
        code,
        schema: messageSchema,
        take: ({ id, send }) =>
          own
            ? createHost({
                id,
                game: own,
                send,
                keep: (game) => roomStore.set({ code, rules: RULES, game, at: Date.now() }),
              })
            : createGuest({ id, send }),
      });
      if (over.signal.aborted) {
        leave();
        return;
      }
      over.signal.addEventListener('abort', leave);
      clearTimeout(timer);
      setElsewhere(false);
      setTable(place);
    };
    const isOwn = roomStore.get()?.code === code;
    const timer = setTimeout(() => setElsewhere(isOwn), LET_GO_MS);
    void (isOwn ? holdRoom(over.signal, enter) : enter());
    return () => {
      clearTimeout(timer);
      over.abort();
    };
  }, [code]);
  useAwake(table);

  return { table, isElsewhere };
}
