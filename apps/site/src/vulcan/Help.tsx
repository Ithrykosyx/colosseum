import { useTranslations } from 'use-intl';
import { BLOCK_ICONS } from '@colosseum/ui/icons/vulcanIcons';
import { KINDS } from '@/vulcan/engine/blocks';
import styles from '@/vulcan/Vulcan.module.css';

export function Help() {
  const t = useTranslations('vulcan');
  return (
    <div className={styles.help}>
      <h3>{t('controls')}</h3>
      <ul className={styles.controls}>
        {(['aim', 'turn', 'zoom', 'throw', 'height'] as const).map((each) => (
          <li key={each}>{t(`control.${each}`)}</li>
        ))}
      </ul>
      <h3>{t('blocks')}</h3>
      <dl>
        {KINDS.map((kind) => {
          const Icon = BLOCK_ICONS[kind];
          return (
            <div key={kind}>
              <Icon colored size={32} />
              <dt>{t(`block.${kind}`)}</dt>
              <dd>{t(`blockHints.${kind}`)}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
