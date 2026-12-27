import styles from '@colosseum/ui/components/Badge.module.css';

export function Badge({ children }: { children: string }) {
  return <span className={styles.badge}>{children}</span>;
}
