import { useId } from 'react';
import styles from '@colosseum/ui/components/Meander.module.css';

/** A Greek key border, used to separate the parts of a page. */
export function Meander() {
  const id = useId();
  return (
    <svg className={styles.meander} width="100%" height="16" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width="20" height="16" patternUnits="userSpaceOnUse">
          <path d="M0 14H17V2H5V10H12V6H9" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M17 14H20" stroke="currentColor" strokeWidth="1.6" />
        </pattern>
      </defs>
      <rect width="100%" height="16" fill={`url(#${id})`} />
    </svg>
  );
}
