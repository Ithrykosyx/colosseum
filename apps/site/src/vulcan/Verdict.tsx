import { useEffect } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { LaurelIcon } from '@colosseum/ui/icons/icons';
import { MedalIcon } from '@colosseum/ui/icons/vulcanIcons';
import type { Challenge } from '@/vulcan/challenge';
import { LEVEL_IDS } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import { cyclopsOf, type Match } from '@/vulcan/engine/match';
import { keepBest, keepMedal, honorsStore } from '@/vulcan/save';
import styles from '@/vulcan/Vulcan.module.css';

interface VerdictProps {
  challenge: Challenge;
  match: Match;
  onAgain: () => void;
  onPlay: (challenge: Challenge) => void;
  onLeave: () => void;
}

export function Verdict({ challenge, match, onAgain, onPlay, onLeave }: VerdictProps) {
  const t = useTranslations('vulcan');
  const { best } = honorsStore.useValue();
  const { result, players, scores, taken, rules } = match;
  const medal = result?.medal ?? null;
  const isAlone = players.length === 1;
  const isPerson = !nth(players, 0).bot;
  const contest = challenge.mode === 'games' && isAlone ? challenge.contest : null;
  const hasWon = !!result?.winners.length;
  // Blocks that were pulled count even though the last of them brought something down.
  const counts = contest && (hasWon || contest === 'tongs');

  useEffect(() => {
    if (challenge.mode === 'campaign' && medal) keepMedal(nth(LEVEL_IDS, challenge.level), medal);
    if (counts && isPerson) keepBest(contest, nth(scores, 0));
  }, [challenge, medal, counts, isPerson, contest, scores]);

  if (!result) return null;
  const { winners } = result;
  // Somebody who played against nobody but computers, and was beaten by one.
  const hasLost =
    !isAlone &&
    hasWon &&
    players.filter(({ bot }) => !bot).length === 1 &&
    winners.every((index) => nth(players, index).bot);
  const names = winners.map((index) => t(`players.${cyclopsOf(match, index)}`));
  const title = hasLost
    ? t('youLose')
    : !isAlone
      ? winners.length === 1
        ? t('wins', { name: nth(names, 0) })
        : t('draw')
      : counts
        ? rules.goal === 'tongs'
          ? t('pulled', { count: nth(scores, 0) })
          : t('collected', { count: nth(scores, 0) })
        : hasWon
          ? t('done')
          : result.hearth
            ? t('hearthFell')
            : t('failed');
  const next = challenge.mode === 'campaign' && hasWon ? challenge.level + 1 : null;

  return (
    <div
      className={hasLost ? styles.defeat : styles.verdict}
      role="status"
      data-motion={hasLost ? undefined : 'shown'}
    >
      {medal ? (
        <MedalIcon place={medal} size={72} />
      ) : (
        hasWon && !hasLost && <LaurelIcon size={64} />
      )}
      <h2>{title}</h2>
      {isAlone && rules.goal === 'gold' && !result.hearth && (
        <p>{hasWon ? t('throws', { count: nth(taken, 0) }) : t('failedHint')}</p>
      )}
      {counts && isPerson && (
        <p>{t('best', { count: Math.max(best[contest] ?? 0, nth(scores, 0)) })}</p>
      )}
      <div className={styles.answers}>
        {next !== null && next < LEVEL_IDS.length && (
          <Button onClick={() => onPlay({ mode: 'campaign', level: next })}>{t('next')}</Button>
        )}
        {challenge.mode === 'chaos' && (
          <Button onClick={() => onPlay(challenge)}>{t('anotherOne')}</Button>
        )}
        <Button variant="quiet" onClick={onAgain}>
          {t('again')}
        </Button>
        <Button variant="quiet" onClick={onLeave}>
          {t('toMenu')}
        </Button>
      </div>
    </div>
  );
}
