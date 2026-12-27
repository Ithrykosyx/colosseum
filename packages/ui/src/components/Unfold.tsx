import type { ReactNode } from 'react';
import { useLinger } from '@colosseum/ui/hooks/useLinger';
import styles from '@colosseum/ui/components/Unfold.module.css';

/** Makes room for something that is only sometimes there. For use where items are 1rem apart. */
export function Unfold({ show, children }: { show: boolean; children: ReactNode }) {
  const { present, motion } = useLinger(show);
  if (!present) return null;
  return (
    <div {...motion} className={styles.unfold}>
      <div>{children}</div>
    </div>
  );
}
