import type { ReactNode } from 'react';
import cardStyles from '@colosseum/ui/components/Card.module.css';
import styles from '@colosseum/ui/components/Disclosure.module.css';
import { ChevronIcon } from '@colosseum/ui/icons/icons';

/** A card that stays folded until it is wanted. */
export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={`${cardStyles.card} ${styles.disclosure}`}>
      <summary>
        {title}
        <ChevronIcon size={20} />
      </summary>
      <div className={`${cardStyles.stack} ${styles.content}`}>{children}</div>
    </details>
  );
}
