import { useState } from 'react';
import { TextField } from '@colosseum/ui/components/TextField';

interface NumberFieldProps {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  decimals?: number;
  onChange: (value: number) => void;
}

/** Takes effect when finished, so half-typed numbers are never used. Bad input is put back. */
export function NumberField(props: NumberFieldProps) {
  const { label, hint, value, min, max, decimals = 0, onChange } = props;
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    const typed = draft?.trim().replace(',', '.');
    const number = Number(typed);
    if (typed && Number.isFinite(number)) {
      onChange(Number(Math.min(max, Math.max(min, number)).toFixed(decimals)));
    }
    setDraft(null);
  }

  return (
    <TextField
      label={label}
      hint={hint}
      value={draft ?? String(value)}
      inputMode={decimals ? 'decimal' : 'numeric'}
      onChange={setDraft}
      onCommit={commit}
    />
  );
}
