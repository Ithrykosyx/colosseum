import type { AppId } from '@colosseum/core/apps';
import styles from '@colosseum/ui/components/AppIcon.module.css';
import { AppArt } from '@colosseum/ui/icons/appIcons';

export function AppIcon({ app, size = 64 }: { app: AppId; size?: number | '100%' }) {
  return (
    <span className={styles.tile} style={{ width: size }}>
      <AppArt app={app} />
    </span>
  );
}
