'use client';

import { useState } from 'react';
import type { Challenge } from '@/vulcan/challenge';
import { Game } from '@/vulcan/Game';
import { Menu, type Tab } from '@/vulcan/Menu';

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;

export function Vulcan() {
  const [tab, setTab] = useState<Tab>('campaign');
  const [playing, setPlaying] = useState<{ challenge: Challenge; seed: number } | null>(null);
  const [run, setRun] = useState(0);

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
      onAgain={() => setRun(run + 1)}
      onPlay={(next) => setPlaying({ challenge: next, seed: newSeed() })}
      onLeave={() => setPlaying(null)}
    />
  );
}
