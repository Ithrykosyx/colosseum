import { useTranslations } from 'use-intl';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { Crest } from '@/pallas/Crest';
import { PATRONS, type Patron } from '@/pallas/engine/state';

interface PatronFieldProps {
  label: string;
  value: Patron;
  /** Those that somebody goes by. They are left out, in an order that never changes. */
  taken: readonly Patron[];
  onChange: (patron: Patron) => void;
}

/** Which god a player goes by. */
export function PatronField({ label, value, taken, onChange }: PatronFieldProps) {
  const t = useTranslations('pallas');
  return (
    <SelectField
      hideLabel
      label={label}
      value={value}
      options={PATRONS.filter((each) => each === value || !taken.includes(each)).map((each) => ({
        value: each,
        label: t(`patrons.${each}`),
        icon: <Crest patron={each} size={18} />,
      }))}
      onChange={onChange}
    />
  );
}
