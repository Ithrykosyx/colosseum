import { useMemo } from 'react';
import { useTranslations } from 'use-intl';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { flagUrl } from '@/prometheus/countries';
import type { Flag } from '@/prometheus/engine/paint';
import { flagGradient, type Country, type FlagId, type FlagLibrary } from '@/prometheus/flags';
import styles from '@/prometheus/Prometheus.module.css';

interface FlagPickerProps {
  label: string;
  library: FlagLibrary;
  value: FlagId | null;
  onChange: (id: FlagId) => void;
}

export function Swatch({ flag }: { flag: Flag | Country }) {
  if (!('country' in flag)) {
    return <span className={styles.swatch} style={{ background: flagGradient(flag) }} />;
  }
  // A small file that never changes, so there is nothing for next/image to improve.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={styles.swatch} src={flagUrl(flag.country)} alt="" loading="lazy" />;
}

export function FlagPicker({ label, library, value, onChange }: FlagPickerProps) {
  const t = useTranslations('prometheus');
  const options = useMemo(
    () =>
      [...library].map(([id, flag]) => ({
        value: id,
        label: flag.name,
        icon: <Swatch flag={flag} />,
      })),
    [library],
  );
  return (
    <SelectField
      label={label}
      value={value}
      placeholder={t('chooseFlag')}
      options={options}
      onChange={onChange}
    />
  );
}
