import { useTranslations } from 'use-intl';
import { ConfirmButton } from '@colosseum/ui/components/ConfirmButton';
import { Disclosure } from '@colosseum/ui/components/Disclosure';
import styles from '@/mnemosyne/Mnemosyne.module.css';
import type { Progress } from '@/mnemosyne/progress';
import { LEVELS } from '@/mnemosyne/words';

interface LedgerProps {
  progress: Progress;
  disabled: boolean;
  onErase: () => void;
}

export function Ledger({ progress, disabled, onErase }: LedgerProps) {
  const t = useTranslations('mnemosyne');
  const { won, missed, level, streak, count } = progress;
  return (
    <>
      <div className={styles.rank}>
        <p>
          <span className={styles.drops} aria-hidden="true">
            {LEVELS.map((step) => (
              <svg key={step} viewBox="0 0 12 16" data-filled={step <= level}>
                <path d="M6 1C8 5 11 7 11 10.5a5 5 0 0 1-10 0C1 7 4 5 6 1Z" />
              </svg>
            ))}
          </span>
          {t('rank', { level, name: t(`ranks.${level}`) })}
        </p>
        <p className={styles.quiet}>
          {t('tally', { won: won.length, missed: missed.length, streak })}
        </p>
      </div>
      <Disclosure title={t('ledger')}>
        <h2>{t('waiting')}</h2>
        {missed.length === 0 ? (
          <p className={styles.quiet}>{t('nothingWaiting')}</p>
        ) : (
          // Named only by when they return, so that looking here does not spoil them.
          <ul>
            {[...missed]
              .sort((a, b) => a.due - b.due)
              .map(({ word, due }) => (
                <li key={word.word}>
                  {due <= count ? t('dueNow') : t('dueIn', { count: due - count })}
                </li>
              ))}
          </ul>
        )}
        <h2>{t('remembered')}</h2>
        {won.length === 0 ? (
          <p className={styles.quiet}>{t('nothingWon')}</p>
        ) : (
          <p lang="en">{won.join(', ')}</p>
        )}
        <div className={styles.row}>
          <ConfirmButton
            label={t('erase')}
            question={t('eraseSure')}
            cancel={t('keep')}
            disabled={disabled}
            onConfirm={onErase}
          />
        </div>
      </Disclosure>
    </>
  );
}
