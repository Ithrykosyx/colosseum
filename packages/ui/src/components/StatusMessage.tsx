import type { ReactNode } from 'react';
import styles from '@colosseum/ui/components/StatusMessage.module.css';
import { AlertIcon, CheckIcon, InfoIcon } from '@colosseum/ui/icons/icons';

const ICON = { info: InfoIcon, success: CheckIcon, danger: AlertIcon };

interface StatusMessageProps {
  tone: keyof typeof ICON;
  children: ReactNode;
}

/** Each tone has its own icon as well as its color, so color is never the only signal. */
export function StatusMessage({ tone, children }: StatusMessageProps) {
  const Icon = ICON[tone];
  return (
    <p
      data-motion="shown"
      className={`${styles.status} ${styles[tone]}`}
      role={tone === 'danger' ? 'alert' : 'status'}
    >
      <Icon size={20} />
      <span>{children}</span>
    </p>
  );
}
