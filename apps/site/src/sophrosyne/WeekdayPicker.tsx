import { useFormatter, useTranslations } from 'use-intl';
import { addDays, toDate } from '@colosseum/core/dates';
import { ToggleGroup } from '@colosseum/ui/components/ToggleGroup';
import { toggled, WEEKDAYS } from '@/sophrosyne/journal';

const SUNDAY = '2023-01-01';

export function useWeekdayName() {
  const format = useFormatter();
  return (weekday: number) =>
    format.dateTime(toDate(addDays(SUNDAY, weekday)), { weekday: 'short', timeZone: 'UTC' });
}

interface WeekdayPickerProps {
  days: readonly number[];
  onChange: (days: number[]) => void;
}

export function WeekdayPicker({ days, onChange }: WeekdayPickerProps) {
  const t = useTranslations('sophrosyne');
  const nameOf = useWeekdayName();
  return (
    <ToggleGroup
      legend={t('days')}
      options={WEEKDAYS.map((value) => ({ value, label: nameOf(value) }))}
      selected={days}
      onToggle={(day) => onChange(toggled(days, day).sort())}
    />
  );
}
