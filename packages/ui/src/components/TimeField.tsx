import { useState } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { formatTime, readTime } from '@colosseum/core/dates';
import { TextField } from '@colosseum/ui/components/TextField';

interface TimeFieldProps {
  label: string;
  /** "HH:MM" on a 24-hour clock, or empty. */
  value: string;
  onChange: (value: string) => void;
}

/** Takes a time however people write it. Anything else is put back once finished. */
export function TimeField({ label, value, onChange }: TimeFieldProps) {
  const t = useTranslations('time');
  const locale = useLocale();
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    const time = draft === null ? null : readTime(draft);
    if (time !== null && time !== value) onChange(time);
    setDraft(null);
  }

  return (
    <TextField
      label={label}
      placeholder={t('example', { time: formatTime('21:30', locale) })}
      value={draft ?? formatTime(value, locale)}
      maxLength={16}
      onChange={setDraft}
      onCommit={commit}
    />
  );
}
