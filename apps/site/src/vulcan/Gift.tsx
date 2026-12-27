import { useEffect, useRef } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import type { useLinger } from '@colosseum/ui/hooks/useLinger';
import { BLOCK_ICONS } from '@colosseum/ui/icons/vulcanIcons';
import type { Kind } from '@/vulcan/engine/blocks';
import type { Weapon } from '@/vulcan/engine/weapons';
import { WeaponIcon } from '@/vulcan/signs';
import styles from '@/vulcan/Vulcan.module.css';

interface GiftProps {
  /** What nobody has explained before. */
  weapons: readonly Weapon[];
  /** How many powers are lent, met before or not. */
  spares: number;
  /** Blocks nobody has met before. */
  news: readonly Kind[];
  motion: ReturnType<typeof useLinger>['motion'];
  onTake: () => void;
}

/** Says what is new, before the first throw. */
export function Gift({ weapons, spares, news, motion, onTake }: GiftProps) {
  const t = useTranslations('vulcan');
  const answer = useRef<HTMLDivElement>(null);
  useEffect(() => answer.current?.querySelector('button')?.focus(), []);

  return (
    <section
      className={styles.gift}
      aria-label={t(weapons.length ? 'weapon' : 'gift.news')}
      {...motion}
    >
      {weapons.map((weapon) => (
        <div key={weapon} className={styles.lent}>
          <WeaponIcon of={weapon} size={weapons.length > 1 ? 44 : 68} />
          <div>
            <h2>{t(`gifts.${weapon}`)}</h2>
            <p>{t(`weaponHints.${weapon}`)}</p>
          </div>
        </div>
      ))}
      {weapons.some((weapon) => weapon !== 'hammer') && (
        <p>{t(spares > 1 ? 'gift.both' : 'gift.ready')}</p>
      )}
      {news.length > 0 && (
        <>
          <h3>{t('gift.news')}</h3>
          <ul>
            {news.map((kind) => {
              const Icon = BLOCK_ICONS[kind];
              return (
                <li key={kind}>
                  <Icon colored size={32} />
                  <p>
                    <strong>{t(`block.${kind}`)}</strong> {t(`blockHints.${kind}`)}
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div ref={answer}>
        <Button onClick={onTake}>
          {t(!weapons.length ? 'gift.begin' : weapons.length > 1 ? 'gift.takeAll' : 'gift.take')}
        </Button>
      </div>
    </section>
  );
}
