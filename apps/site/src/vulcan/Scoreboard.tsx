import { useTranslations } from 'use-intl';
import { BLOCK_ICONS, FORGE_ICONS, MedalIcon } from '@colosseum/ui/icons/vulcanIcons';
import type { Snapshot } from '@/vulcan/bout';
import { EAGLES } from '@/vulcan/engine/castles';
import { nth } from '@/vulcan/engine/lists';
import { cyclopsOf, type Medal } from '@/vulcan/engine/match';
import { NUMERALS } from '@/vulcan/signs';
import styles from '@/vulcan/Vulcan.module.css';

/** What is left to bring down, and how everyone stands. */
export function Scoreboard({ state: { match, standing } }: { state: Snapshot }) {
  const t = useTranslations('vulcan');
  const { rules, players, turn, taken, scores, out } = match;
  const { goal, medals, rounds } = rules;

  if (goal === 'gold') {
    return (
      <section className={styles.board}>
        <p className={styles.tally}>
          <BLOCK_ICONS.gold colored size={26} />
          <span aria-hidden="true">{standing.gold}</span>
          <span className={styles.unseen}>{t('goldLeft', { count: standing.gold })}</span>
        </p>
        <p className={styles.tally}>
          <span className={styles.brief} aria-hidden="true">
            <FORGE_ICONS.hammer colored size={24} />
            {nth(taken, 0)}
          </span>
          <span className={styles.throws}>{t('throws', { count: nth(taken, 0) })}</span>
        </p>
        {medals && (
          <ol className={styles.medals}>
            {medals.map((most, index) => {
              const place = (3 - index) as Medal;
              const isOpen = nth(taken, 0) < most;
              return (
                <li key={place} data-open={isOpen}>
                  <MedalIcon place={place} won={isOpen} size={26} />
                  <span aria-hidden="true">{most}</span>
                  <span className={styles.unseen}>
                    {t('medalWithin', { medal: t(`medals.${place}`), count: most })}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    );
  }

  return (
    <section className={styles.board}>
      <ol className={styles.players}>
        {players.map((_, index) => {
          const cyclops = cyclopsOf(match, index);
          const name = t(`players.${cyclops}`);
          // A duel is about what each still has, and the rest about what each has won.
          const eagles = standing.eagles[index === 0 ? 0 : 1];
          return (
            <li
              key={cyclops}
              data-player={cyclops}
              data-out={out[index]}
              aria-current={index === turn && !match.result ? 'step' : undefined}
            >
              <span className={styles.crest} aria-hidden="true">
                {NUMERALS[cyclops]}
              </span>
              <span className={styles.name} aria-hidden="true">
                {name}
              </span>
              {goal === 'duel' ? (
                <>
                  <span className={styles.eagles} aria-hidden="true">
                    {Array.from({ length: EAGLES }, (_, each) => (
                      <span key={each} data-lost={each >= eagles}>
                        <BLOCK_ICONS.eagle colored={each < eagles} size={20} />
                      </span>
                    ))}
                  </span>
                  <span className={styles.unseen}>{t('eaglesLeft', { name, count: eagles })}</span>
                </>
              ) : (
                <>
                  <strong aria-hidden="true">{out[index] ? t('isOut') : scores[index]}</strong>
                  <span className={styles.unseen}>
                    {t('scoreOf', { name, count: nth(scores, index) })}
                    {out[index] && `, ${t('isOut')}`}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {goal !== 'tongs' && (
        <p className={styles.round}>
          {t('round', { now: Math.min(rounds, nth(taken, turn) + 1), all: rounds })}
        </p>
      )}
    </section>
  );
}
