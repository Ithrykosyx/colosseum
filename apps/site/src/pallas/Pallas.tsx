'use client';

import { useState } from 'react';
import { useRestart } from '@colosseum/ui/hooks/useRestart';
import { Room } from '@/pallas/Room';
import { gameStore, roomStore } from '@/pallas/save';
import { SetUp } from '@/pallas/SetUp';
import { Table } from '@/pallas/Table';
import { setRoomCode, useRoomCode } from '@/rooms/address';

export function Pallas() {
  const code = useRoomCode();
  useRestart(() => {
    gameStore.clear();
    roomStore.clear();
    setRoomCode(null);
  });
  return code ? <Room key={code} code={code} /> : <OneDevice />;
}

/** A game for everyone around this device. It waits here while its players are in a room. */
function OneDevice() {
  const saved = gameStore.useValue();
  // The table keeps the game from here on, and only writes to the store.
  const [playing, setPlaying] = useState(saved);
  if (!playing && saved) setPlaying(saved);

  const current = playing ?? saved;
  if (!current) return <SetUp />;
  return (
    <Table
      key={current.setup.seed}
      saved={current}
      onLeave={() => {
        gameStore.clear();
        setPlaying(null);
      }}
    />
  );
}
