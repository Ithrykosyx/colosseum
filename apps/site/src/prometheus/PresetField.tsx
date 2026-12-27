import { useState, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { Unfold } from '@colosseum/ui/components/Unfold';

interface PresetFieldProps<T extends string> {
  legend: string;
  options: readonly { value: T; label: string }[];
  /** Null when the settings match none of the options. */
  value: T | null;
  onChange: (value: T) => void;
  /** Shown unless the settings are custom. */
  named?: ReactNode;
  /** The controls behind "Custom". */
  children: ReactNode;
}

/** More than this are easier to read as a list. */
const MOST_TILES = 6;

/** Names for most people, and every control for those who ask for it. */
export function PresetField<T extends string>(props: PresetFieldProps<T>) {
  const { legend, options, value, onChange, named, children } = props;
  const t = useTranslations('prometheus');
  const [asked, setAsked] = useState(false);
  const isCustom = asked || value === null;

  const shared = {
    options: [...options, { value: 'custom' as const, label: t('custom') }],
    value: isCustom ? ('custom' as const) : value,
    onChange(next: T | 'custom') {
      setAsked(next === 'custom');
      if (next !== 'custom') onChange(next);
    },
  };
  return (
    <>
      {options.length > MOST_TILES ? (
        <SelectField<T | 'custom'> label={legend} {...shared} />
      ) : (
        <ChoiceGroup<T | 'custom'> legend={legend} layout="columns" {...shared} />
      )}
      {named && <Unfold show={!isCustom}>{named}</Unfold>}
      <Unfold show={isCustom}>{children}</Unfold>
    </>
  );
}
