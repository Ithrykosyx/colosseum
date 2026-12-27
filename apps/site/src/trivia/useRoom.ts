import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useAiCredentials } from '@colosseum/core/keyVault';
import { createGuest } from '@/trivia/guest';
import { createHost } from '@/trivia/host';
import { newCode, openLink, type Link } from '@/trivia/link';
import type { Message } from '@/trivia/messages';
import { newGame, type Game } from '@/trivia/rules';
import { habitsStore, isRecent, roomStore } from '@/trivia/save';
import type { Table } from '@/trivia/table';

interface Room {
  code: string;
  table: Table;
  link: Link;
}

/** Keeps the screen on while people think. Browsers that cannot are left alone. */
async function stayAwake(): Promise<WakeLockSentinel | null> {
  if (!('wakeLock' in navigator)) return null;
  try {
    return await navigator.wakeLock.request('screen');
  } catch {
    return null;
  }
}

/** The room this browser is in, as its host or as a guest. */
export function useRoom() {
  const { status, credentials } = useAiCredentials();
  const [room, setRoom] = useState<Room | null>(null);
  const [isOpening, setOpening] = useState(false);
  const key = useRef(credentials);
  useEffect(() => {
    key.current = credentials;
    // The table shows whether its questions are written by an AI.
    room?.table.wake();
  }, [credentials, room]);

  async function open(code: string, name: string, game: Game | null) {
    if (isOpening) return;
    setOpening(true);
    habitsStore.set({ ...habitsStore.get(), name });
    const seat: { table?: Table } = {};
    /** What arrives in the moment before the table is ready. */
    const early: [string, Message][] = [];
    const link = await openLink(code, {
      onMessage: (from, message) =>
        seat.table ? seat.table.receive(from, message) : early.push([from, message]),
      onOpen: () => seat.table?.wake(),
    });
    const { id, send } = link;
    const table = game
      ? createHost({
          id,
          name,
          game,
          send,
          credentials: () => key.current,
          keep(next) {
            roomStore.set({ code, game: next, at: Date.now() });
            const { settings, categories } = next;
            habitsStore.set({ name, settings, categories });
          },
        })
      : createGuest({ id, name, send });
    seat.table = table;
    for (const [from, message] of early) table.receive(from, message);
    table.wake();
    setRoom({ code, table, link });
    setOpening(false);
  }

  function leave() {
    if (!room) return;
    if (room.table.host) roomStore.clear();
    room.table.leave();
    room.link.close();
    setRoom(null);
  }

  // The page itself is going away, or being restarted. A host's game stays saved.
  const onGone = useEffectEvent(() => {
    room?.table.leave();
    room?.link.close();
  });
  useEffect(() => () => onGone(), []);

  useEffect(() => {
    if (!room) return;
    let lock: WakeLockSentinel | null = null;
    let isOver = false;
    const hold = async () => {
      const held = await stayAwake();
      if (isOver) void held?.release();
      else lock = held;
    };
    const onSight = () => {
      if (document.visibilityState !== 'visible') return;
      room.table.wake();
      void hold();
    };
    void hold();
    document.addEventListener('visibilitychange', onSight);
    return () => {
      isOver = true;
      document.removeEventListener('visibilitychange', onSight);
      void lock?.release();
    };
  }, [room]);

  return {
    room,
    isOpening,
    hasKey: credentials !== null,
    keyKnown: status !== 'loading',
    host: (name: string) => {
      const { settings, categories } = habitsStore.get();
      return open(newCode(), name, newGame(settings, categories));
    },
    join: (code: string, name: string) => open(code, name, null),
    /** Goes on with a game whose page was closed. */
    resume: (name: string) => {
      const kept = roomStore.get();
      if (kept && isRecent(kept, Date.now())) void open(kept.code, name, kept.game);
    },
    leave,
  };
}
