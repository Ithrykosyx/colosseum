import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { DieIcon } from '@colosseum/ui/icons/pallasIcons';
import { Crest } from '@/pallas/Crest';
import { patronOf, type Game } from '@/pallas/engine/state';
import { useNames } from '@/pallas/news';
import styles from '@/pallas/Pallas.module.css';
import { isStill } from '@/pallas/useTally';

/** Milliseconds that the dice spin, that they lie there, and that the order is shown for. */
const PACE = { spin: 1100, rest: 1000, order: 2200 };

/** Everyone's dice at once. Whoever ties rolls again, until it is known who plays when. */
export function Opening({ game, onDone }: { game: Game; onDone: () => void }) {
  const t = useTranslations('pallas');
  const nameOf = useNames(game);
  const rounds = Math.max(...game.opening.map(({ rolls }) => rolls.length));
  const end = rounds * 2 - 1;
  /** Even while dice spin, and odd once they lie still. */
  const [step, setStep] = useState(() => (isStill() ? end : 0));
  const round = Math.floor(step / 2);
  const isSpinning = step % 2 === 0;
  const done = useEffectEvent(onDone);

  useEffect(() => {
    // Whoever asked for less motion goes on when they are ready.
    if (isStill()) return;
    const wait = step === end ? PACE.order : step % 2 === 0 ? PACE.spin : PACE.rest;
    const timer = setTimeout(() => (step === end ? done() : setStep(step + 1)), wait);
    return () => clearTimeout(timer);
  }, [step, end]);

  const seated = game.opening
    .map(({ seat, rolls }, turn) => ({ seat, rolls, turn }))
    .sort((a, b) => a.seat - b.seat);
  return (
    <section className={styles.opening} data-motion="shown" aria-label={t('opening')}>
      <h2>{t('opening')}</h2>
      <ul>
        {seated.map(({ rolls, turn }) => {
          const roll = rolls[Math.min(round, rolls.length - 1)] ?? [1, 1];
          const isRolling = isSpinning && round < rolls.length;
          const words = rolls.map(([a, b]) => a + b).join(', ');
          return (
            <li key={turn} data-out={round >= rolls.length && step < end}>
              <Crest patron={patronOf(game, turn)} />
              <strong>{nameOf(turn)}</strong>
              <span className={styles.spinning} data-rolling={isRolling} aria-hidden="true">
                {roll.map((value, die) => (
                  // While it spins, it does not give away what it will show.
                  <DieIcon
                    key={die}
                    value={isRolling ? ((turn + die * 3) % 6) + 1 : value}
                    size={40}
                  />
                ))}
              </span>
              <span className={styles.turnOrder}>
                {step === end && t('openingPlace', { place: turn + 1 })}
              </span>
              {step === end && (
                <span className={styles.unseen}>
                  {t('openingRolls', { name: nameOf(turn), rolls: words })}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p role="status">{!isSpinning && step < end && t('openingTie')}</p>
      <Button variant="quiet" onClick={onDone}>
        {t('continue')}
      </Button>
    </section>
  );
}
