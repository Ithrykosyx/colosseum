import type { ReactNode, Ref } from 'react';
import styles from '@colosseum/ui/components/IconButton.module.css';
import { useTip } from '@colosseum/ui/hooks/useTip';

interface IconButtonProps {
  /** Accessible name, also shown beside it on hover and focus. */
  label: string;
  icon: ReactNode;
  onClick: () => void;
  /** Plain has no edge, for rows and corners. Round is small, for steps. The others match Button. */
  variant?: 'plain' | 'round' | 'quiet' | 'primary';
  disabled?: boolean;
  /** Set when the button shows or hides something. */
  expanded?: boolean;
  controls?: string;
  ref?: Ref<HTMLButtonElement>;
}

export function IconButton(props: IconButtonProps) {
  const { label, icon, onClick, variant = 'plain', disabled, expanded, controls, ref } = props;
  const { handlers, tip } = useTip(label);
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={`${styles.control} ${styles[variant]}`}
        aria-label={label}
        aria-expanded={expanded}
        aria-controls={expanded ? controls : undefined}
        disabled={disabled}
        onClick={onClick}
        {...handlers}
      >
        {icon}
      </button>
      {tip}
    </>
  );
}

export function IconLink({ label, icon, href }: { label: string; icon: ReactNode; href: string }) {
  const { handlers, tip } = useTip(label);
  return (
    <>
      <a
        className={`${styles.control} ${styles.plain}`}
        href={href}
        aria-label={label}
        {...handlers}
      >
        {icon}
      </a>
      {tip}
    </>
  );
}
