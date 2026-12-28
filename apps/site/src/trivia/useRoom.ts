import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useAiCredentials } from '@colosseum/core/keyVault';
import { newCode } from '@colosseum/core/rooms';
import { isRecent, setRoomCode } from '@/rooms/address';
import { enterRoom } from '@/rooms/enter';
import { useAwake } from '@/rooms/useAwake';
import { createGuest } from '@/trivia/guest';
import { createHost } from '@/trivia/host';
import { messageSchema } from '@/trivia/messages';
import { newGame, type Game } from '@/trivia/rules';
import { habitsStore, roomStore } from '@/trivia/save';
import type { Table } from '@/trivia/table';

interface Room {
  code: string;
  table: Table;
  /** Gives the seat up, and closes the connection. */
  leave: () => void;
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
    const { place: table, leave } = await enterRoom({
      app: 'trivia',
      code,
      schema: messageSchema,
      take: ({ id, send }) =>
        game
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
          : createGuest({ id, name, send }),
    });
    setRoomCode(code);
    setRoom({ code, table, leave });
    setOpening(false);
  }

  function leave() {
    if (!room) return;
    if (room.table.host) roomStore.clear();
    room.leave();
    setRoomCode(null);
    setRoom(null);
  }

  // The page itself is going away, or being restarted. A host's game stays saved.
  const onGone = useEffectEvent(() => room?.leave());
  useEffect(() => () => onGone(), []);

  useAwake(room?.table ?? null);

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
