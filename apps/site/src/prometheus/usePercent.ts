import { useFormatter } from 'use-intl';

/** A slider from nothing to all, shown as a percentage. */
export function usePercent() {
  const format = useFormatter();
  return {
    min: 0,
    max: 1,
    step: 0.05,
    format: (value: number) => format.number(value, { style: 'percent', maximumFractionDigits: 0 }),
  };
}
