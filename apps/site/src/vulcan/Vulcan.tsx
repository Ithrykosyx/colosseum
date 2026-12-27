'use client';

import { useState } from 'react';
import { useRestart } from '@colosseum/ui/hooks/useRestart';
import type { Challenge } from '@/vulcan/challenge';
import { Game } from '@/vulcan/Game';
import { Menu, type Tab } from '@/vulcan/Menu';
import { honorsStore, metStore } from '@/vulcan/save';

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;

export function Vulcan() {
  const [tab, setTab] = useState<Tab>('campaign');
  const [playing, setPlaying] = useState<{ challenge: Challenge; seed: number } | null>(null);
  const [run, setRun] = useState(0);
  useRestart(() => {
    honorsStore.clear();
    metStore.clear();
  });

  if (!playing) {
    return (
      <Menu
        tab={tab}
        onTab={setTab}
        onPlay={(challenge) => setPlaying({ challenge, seed: newSeed() })}
      />
    );
  }
  const { challenge, seed } = playing;
  return (
    <Game
      key={`${seed}-${run}`}
      challenge={challenge}
      seed={seed}
      isFresh={run === 0}
      onAgain={() => setRun(run + 1)}
      onPlay={(next) => {
        setRun(0);
        setPlaying({ challenge: next, seed: newSeed() });
      }}
      onLeave={() => {
        setRun(0);
        setPlaying(null);
      }}
    />
  );
}
