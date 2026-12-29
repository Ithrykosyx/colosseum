import { useId, type ReactNode } from 'react';
import { Option } from '@colosseum/ui/components/Checkbox';
import styles from '@colosseum/ui/components/ChoiceGroup.module.css';

interface ChoiceGroupProps<T extends string> {
  legend: string;
  options: readonly {
    value: T;
    label: string;
    hint?: string;
    lang?: string;
    picture?: ReactNode;
    disabled?: boolean;
  }[];
  /** Null while nothing has been chosen. */
  value: T | null;
  onChange: (value: T) => void;
  layout?: 'list' | 'columns';
  disabled?: boolean;
  /** For a legend that would only repeat what can be seen. It is still read aloud. */
  hideLegend?: boolean;
}

export function ChoiceGroup<T extends string>(props: ChoiceGroupProps<T>) {
  const { legend, options, value, onChange, layout = 'list', disabled = false, hideLegend } = props;
  const name = useId();
  return (
    <fieldset className={`${styles.group} ${styles[layout]}`} disabled={disabled}>
      <legend className={styles.legend} data-hidden={hideLegend}>
        {legend}
      </legend>
      {options.map(({ value: each, ...option }) => (
        <Option
          key={each}
          type="radio"
          name={name}
          checked={each === value}
          onChange={() => onChange(each)}
          pictureAt={layout === 'list' ? 'start' : 'top'}
          {...option}
          disabled={disabled || option.disabled}
        />
      ))}
    </fieldset>
  );
}
