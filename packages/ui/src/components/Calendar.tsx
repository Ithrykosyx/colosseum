import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useFormatter, useLocale, useTranslations } from 'use-intl';
import { addDays, daysOfMonth, monthStart, toDate, weekdayOf } from '@colosseum/core/dates';
import { Button } from '@colosseum/ui/components/Button';
import styles from '@colosseum/ui/components/Calendar.module.css';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { BackIcon, ChevronIcon } from '@colosseum/ui/icons/icons';

interface CalendarProps {
  today: string;
  selected: string;
  onSelect: (day: string) => void;
  /** Called when a day is pressed, rather than passed over with the arrow keys. */
  onOpen?: () => void;
  /** Drawn inside a day, under its number. Say the same in `describe`. */
  renderDay?: (day: string) => ReactNode;
  describe?: (day: string) => string;
}

const SUNDAY = '2023-01-01';
const SUNDAY_FIRST: readonly string[] = ['en', 'ja'];
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** One month at a time. The arrow keys move by day and by week, into other months as well. */
export function Calendar(props: CalendarProps) {
  const { today, selected, onSelect, onOpen, renderDay, describe } = props;
  const t = useTranslations('calendar');
  const format = useFormatter();
  const firstWeekday = SUNDAY_FIRST.includes(useLocale()) ? 0 : 1;
  const [month, setMonth] = useState(() => monthStart(selected));
  const table = useRef<HTMLTableElement>(null);
  const movedByKey = useRef(false);

  useEffect(() => {
    if (!movedByKey.current) return;
    movedByKey.current = false;
    table.current?.querySelector<HTMLElement>(`[data-day="${selected}"]`)?.focus();
  }, [selected]);

  function select(day: string) {
    setMonth(monthStart(day));
    onSelect(day);
  }

  function onKeyDown(event: KeyboardEvent, day: string) {
    const step = STEPS[event.key];
    if (step === undefined) return;
    event.preventDefault();
    movedByKey.current = true;
    select(addDays(day, step));
  }

  const days = daysOfMonth(month);
  const blanks = (weekdayOf(month) - firstWeekday + 7) % 7;
  const cells: (string | null)[] = [...Array<null>(blanks).fill(null), ...days];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, week) =>
    cells.slice(week * 7, week * 7 + 7),
  );
  const tabStop = days.includes(selected) ? selected : month;
  const title = format.dateTime(toDate(month), { month: 'long', year: 'numeric', timeZone: 'UTC' });

  return (
    <div>
      <div className={styles.header}>
        <strong aria-live="polite">{title}</strong>
        <IconButton
          label={t('previous')}
          icon={<BackIcon />}
          onClick={() => setMonth(monthStart(month, -1))}
        />
        <Button variant="quiet" onClick={() => select(today)}>
          {t('today')}
        </Button>
        <IconButton
          label={t('next')}
          icon={<ChevronIcon />}
          onClick={() => setMonth(monthStart(month, 1))}
        />
      </div>
      <table ref={table} className={styles.month} aria-label={title}>
        <thead>
          <tr>
            {Array.from({ length: 7 }, (_, index) => {
              const date = toDate(addDays(SUNDAY, firstWeekday + index));
              return (
                <th
                  key={index}
                  scope="col"
                  abbr={format.dateTime(date, { weekday: 'long', timeZone: 'UTC' })}
                >
                  {format.dateTime(date, { weekday: 'short', timeZone: 'UTC' })}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, row) => (
            <tr key={row}>
              {week.map((day, column) => (
                <td key={day ?? column}>
                  {day && (
                    <button
                      type="button"
                      data-day={day}
                      data-future={day > today}
                      tabIndex={day === tabStop ? 0 : -1}
                      aria-pressed={day === selected}
                      aria-current={day === today ? 'date' : undefined}
                      aria-label={[
                        format.dateTime(toDate(day), { dateStyle: 'full', timeZone: 'UTC' }),
                        describe?.(day),
                      ]
                        .filter(Boolean)
                        .join('. ')}
                      onKeyDown={(event) => onKeyDown(event, day)}
                      onClick={() => {
                        select(day);
                        onOpen?.();
                      }}
                    >
                      <span>{Number(day.slice(8))}</span>
                      {renderDay?.(day)}
                    </button>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
