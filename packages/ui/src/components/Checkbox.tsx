import type { ReactNode } from 'react';
import styles from '@colosseum/ui/components/Checkbox.module.css';

interface OptionProps {
  type: 'checkbox' | 'radio';
  label: string;
  hint?: string;
  lang?: string;
  icon?: ReactNode;
  /** Shown over the full width above everything else, or at the start of the row. */
  picture?: ReactNode;
  pictureAt?: 'top' | 'start';
  /** The mark goes above the label, for options too narrow to hold both side by side. */
  stacked?: boolean;
  /** Shared by options of which only one can be chosen. */
  name?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

/** The one look for anything that can be chosen, whether alone or among others. */
export function Option(props: OptionProps) {
  const {
    label,
    hint,
    lang,
    icon,
    picture,
    pictureAt = 'top',
    stacked = false,
    onChange,
    ...input
  } = props;
  return (
    <label className={styles.option} data-stacked={stacked} lang={lang}>
      {picture && (
        <span className={styles.picture} data-at={pictureAt}>
          {picture}
        </span>
      )}
      <span className={styles.mark}>
        <input {...input} onChange={(event) => onChange(event.target.checked)} />
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path pathLength={1} d="M6.5 12.6 10.4 16.4 17.6 8" />
        </svg>
      </span>
      {icon}
      <span>
        {label}
        {hint && <small className={styles.hint}>{hint}</small>}
      </span>
    </label>
  );
}

export function Checkbox(props: Pick<OptionProps, 'label' | 'checked' | 'disabled' | 'onChange'>) {
  return <Option type="checkbox" {...props} />;
}
