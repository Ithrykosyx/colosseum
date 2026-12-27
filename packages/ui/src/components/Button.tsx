import type { ComponentProps, ReactNode } from 'react';
import styles from '@colosseum/ui/components/Button.module.css';
import { useTip } from '@colosseum/ui/hooks/useTip';

interface ButtonProps extends Omit<ComponentProps<'button'>, 'className'> {
  /** Grand is for the one thing a page is there to start. */
  variant?: 'primary' | 'quiet' | 'grand';
  /** Stands before the words. */
  icon?: ReactNode;
  /** What pressing it would mean, shown to whoever stays on it for a moment. */
  help?: string;
}

export function Button(props: ButtonProps) {
  const { variant = 'primary', type = 'button', icon, help, children, ...rest } = props;
  const { handlers, tip } = useTip(null, help);
  return (
    <>
      <button
        type={type}
        className={`${styles.button} ${styles[variant]}`}
        {...(help ? handlers : {})}
        {...rest}
      >
        {icon}
        {children}
      </button>
      {tip}
    </>
  );
}
