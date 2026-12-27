import { useTranslations } from 'use-intl';
import type { AppId } from '@colosseum/core/apps';
import { AppIcon } from '@colosseum/ui/components/AppIcon';
import { BackLink } from '@colosseum/ui/components/BackLink';
import styles from '@colosseum/ui/components/AppHeader.module.css';

/** An app's icon, name and tagline and the way back, set clear of the quick-access logo. */
export function AppHeader({ app }: { app: AppId }) {
  const t = useTranslations('apps');
  return (
    <header className={styles.header}>
      <AppIcon app={app} size={72} />
      <div>
        <h1>{t(`${app}.name`)}</h1>
        <p>{t(`${app}.tagline`)}</p>
      </div>
      <BackLink />
    </header>
  );
}
