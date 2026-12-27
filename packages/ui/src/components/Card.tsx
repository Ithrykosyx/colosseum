import { useId, type ReactNode } from 'react';
import styles from '@colosseum/ui/components/Card.module.css';

interface CardProps {
  title?: string;
  /** Names a card that shows no title of its own. */
  label?: string;
  children: ReactNode;
}

/** A titled part of a page. */
export function Card({ title, label, children }: CardProps) {
  const id = useId();
  return (
    <section
      className={`${styles.card} ${styles.stack}`}
      aria-label={label}
      aria-labelledby={title ? id : undefined}
    >
      {title && <h2 id={id}>{title}</h2>}
      {children}
    </section>
  );
}
