import { useTranslations } from 'use-intl';
import { HUB_URL } from '@colosseum/core/apps';
import styles from '@colosseum/ui/components/BackLink.module.css';
import { BackIcon } from '@colosseum/ui/icons/icons';

/** The way back to the hub. Where space is short, only its arrow shows. */
export function BackLink() {
  const t = useTranslations('quickAccess');
  return (
    <a href={HUB_URL} className={styles.back}>
      <span className={styles.arrow}>
        <BackIcon size={18} />
      </span>
      <span className={styles.label}>{t('home')}</span>
    </a>
  );
}
