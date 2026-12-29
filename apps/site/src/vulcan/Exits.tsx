import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { FORGE_ICONS } from '@colosseum/ui/icons/vulcanIcons';
import type { Challenge } from '@/vulcan/challenge';
import { LEVEL_IDS } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import { honorsStore } from '@/vulcan/save';
import styles from '@/vulcan/Vulcan.module.css';

interface ExitsProps {
  challenge: Challenge;
  onAgain: () => void;
  onPlay: (challenge: Challenge) => void;
  onLeave: () => void;
}

/** The level after this one, for whoever has already won this one. */
function nextOf(challenge: Challenge): number | null {
  if (challenge.mode !== 'campaign') return null;
  const { level } = challenge;
  const hasWon = honorsStore.get().medals[nth(LEVEL_IDS, level)] !== undefined;
  return hasWon && level + 1 < LEVEL_IDS.length ? level + 1 : null;
}

/** The ways out of a game: over again, on to the next level or back to the menu. */
export function Exits({ challenge, onAgain, onPlay, onLeave }: ExitsProps) {
  const t = useTranslations('vulcan');
  // Only what was won before counts, or it would appear just as the level ends.
  const [next] = useState(() => nextOf(challenge));
  return (
    <div className={styles.exits}>
      <button type="button" onClick={onAgain}>
        <FORGE_ICONS.rebuild size={26} colored />
        <span>{t('restart')}</span>
      </button>
      {next !== null && (
        <button type="button" onClick={() => onPlay({ mode: 'campaign', level: next })}>
          <FORGE_ICONS.skip size={26} colored />
          <span>{t('skip')}</span>
        </button>
      )}
      <button type="button" onClick={onLeave}>
        <FORGE_ICONS.exit size={26} colored />
        <span>{t('leave')}</span>
      </button>
    </div>
  );
}
