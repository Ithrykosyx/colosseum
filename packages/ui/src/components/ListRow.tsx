import type { ReactNode } from 'react';
import styles from '@colosseum/ui/components/ListRow.module.css';

interface ListRowProps {
  icon: ReactNode;
  title: string;
  text: string;
  /** What sits at the end: a button, a link or a short label. */
  action: ReactNode;
}

export function ListRow({ icon, title, text, action }: ListRowProps) {
  return (
    <div className={styles.row}>
      {icon}
      <div className={styles.body}>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
      {action}
    </div>
  );
}
