import { useId, type ReactNode } from 'react';
import { IconButton } from '@colosseum/ui/components/IconButton';
import styles from '@colosseum/ui/components/Panel.module.css';
import type { useLinger } from '@colosseum/ui/hooks/useLinger';
import { CloseIcon } from '@colosseum/ui/icons/icons';

interface PanelProps {
  id?: string;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  /** From useLinger, for one that comes and goes. */
  motion?: ReturnType<typeof useLinger>['motion'];
}

export function Panel({ id, title, closeLabel, onClose, children, motion }: PanelProps) {
  const headingId = useId();
  return (
    <section {...motion} id={id} className={styles.panel} aria-labelledby={headingId}>
      <header className={styles.header}>
        <h2 id={headingId}>{title}</h2>
        <IconButton label={closeLabel} icon={<CloseIcon />} onClick={onClose} />
      </header>
      <div className={styles.content}>{children}</div>
    </section>
  );
}
