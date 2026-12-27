import type { ReactNode } from 'react';
import { Option } from '@colosseum/ui/components/Checkbox';
import styles from '@colosseum/ui/components/ToggleGroup.module.css';

interface ToggleGroupProps<T extends string | number> {
  legend: string;
  hint?: string;
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  selected: readonly T[];
  /** Called for a selected option too, so that a choice can be taken back. */
  onToggle: (value: T) => void;
  /** `even` gives every option the same width, for scales and short sets. */
  layout?: 'wrap' | 'even';
  disabled?: boolean;
}

/** For choosing any number of options, or at most one that can be cleared again. */
export function ToggleGroup<T extends string | number>(props: ToggleGroupProps<T>) {
  const { legend, hint, options, selected, onToggle, layout = 'wrap', disabled = false } = props;
  return (
    <fieldset className={styles.group} disabled={disabled}>
      <legend>
        {legend}
        {hint && <small>{hint}</small>}
      </legend>
      <div className={styles[layout]}>
        {options.map(({ value, label, icon }) => (
          <Option
            key={value}
            type="checkbox"
            label={label}
            icon={icon}
            stacked={layout === 'even'}
            checked={selected.includes(value)}
            disabled={disabled}
            onChange={() => onToggle(value)}
          />
        ))}
      </div>
    </fieldset>
  );
}
