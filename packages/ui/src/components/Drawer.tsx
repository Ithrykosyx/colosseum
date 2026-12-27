import { useId, type ReactNode } from 'react';
import styles from '@colosseum/ui/components/Drawer.module.css';
import { IconButton } from '@colosseum/ui/components/IconButton';

interface DrawerProps {
  side: 'left' | 'right';
  title: string;
  /** On the tab, which is always there and slides the rest in and out. */
  icon: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** Slides out from a side of whatever it is placed in, which must be positioned and clipped. */
export function Drawer({ side, title, icon, open, onToggle, children }: DrawerProps) {
  const id = useId();
  return (
    <aside className={styles.drawer} data-side={side} data-open={open} aria-label={title}>
      <div className={styles.tab}>
        <IconButton label={title} icon={icon} expanded={open} controls={id} onClick={onToggle} />
      </div>
      <div id={id} className={styles.content} inert={!open}>
        <h2>{title}</h2>
        {children}
      </div>
    </aside>
  );
}
