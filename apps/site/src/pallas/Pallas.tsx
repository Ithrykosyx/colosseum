'use client';

import { useState } from 'react';
import { useRestart } from '@colosseum/ui/hooks/useRestart';
import { gameStore } from '@/pallas/save';
import { SetUp } from '@/pallas/SetUp';
import { Table } from '@/pallas/Table';

export function Pallas() {
  const saved = gameStore.useValue();
  // The table keeps the game from here on, and only writes to the store.
  const [playing, setPlaying] = useState(saved);
  if (!playing && saved) setPlaying(saved);
  useRestart(() => gameStore.clear());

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
