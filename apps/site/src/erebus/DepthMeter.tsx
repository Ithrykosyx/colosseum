import type { CSSProperties } from 'react';
import { useTranslations } from 'use-intl';
import styles from '@/erebus/Erebus.module.css';
import { START_DEPTH, stratumAt, TARTARUS } from '@/erebus/game/terrain';

const share = (depth: number) => `${(depth / TARTARUS) * 100}%`;

/** How far down the player is, between the two ways out. */
export function DepthMeter({ depth }: { depth: number }) {
  const t = useTranslations('erebus');
  const fathoms = t('fathoms', { count: depth });
  const stratum = t(`strata.${stratumAt(depth)}`);
  return (
    <div
      className={styles.depth}
      role="meter"
      aria-label={t('depth')}
      aria-valuemin={0}
      aria-valuemax={TARTARUS}
      aria-valuenow={depth}
      aria-valuetext={`${fathoms}, ${stratum}`}
      style={{ '--depth': share(depth), '--start': share(START_DEPTH) } as CSSProperties}
    >
      <span>{t('endings.asphodel.name')}</span>
      <div className={styles.gauge}>
        <i />
        <p>
          <strong>{fathoms}</strong>
          {stratum}
        </p>
      </div>
      <span>{t('endings.tartarus.name')}</span>
    </div>
  );
}
