import { useState } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { formatTime } from '@colosseum/core/dates';
import { Button } from '@colosseum/ui/components/Button';
import { Disclosure } from '@colosseum/ui/components/Disclosure';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { TimeField } from '@colosseum/ui/components/TimeField';
import { RemoveIcon } from '@colosseum/ui/icons/icons';
import { byTime, newId, stopCheckIn, WEEKDAYS, type Journal } from '@/sophrosyne/journal';
import styles from '@/sophrosyne/Sophrosyne.module.css';
import { useWeekdayName, WeekdayPicker } from '@/sophrosyne/WeekdayPicker';

const SUGGESTIONS = [
  { name: 'morning', time: '08:00' },
  { name: 'evening', time: '21:00' },
] as const;
const BLANK = { name: '', time: '', days: [...WEEKDAYS] as number[] };

interface CheckInsProps {
  journal: Journal;
  today: string;
  onChange: (change: (journal: Journal) => Journal) => void;
}

export function CheckIns({ journal, today, onChange }: CheckInsProps) {
  const t = useTranslations('sophrosyne');
  const weekdayName = useWeekdayName();
  const locale = useLocale();
  const [draft, setDraft] = useState(BLANK);
  const [incomplete, setIncomplete] = useState(false);
  const active = journal.checkIns.filter(({ ended }) => ended === null).sort(byTime);

  const add = (added: typeof BLANK) =>
    onChange((latest) => ({
      ...latest,
      checkIns: [...latest.checkIns, { ...added, id: newId(), created: today, ended: null }],
    }));

  return (
    <Disclosure title={t('recurring')}>
      <p className={styles.quiet}>{t('recurringText')}</p>
      {active.length > 0 ? (
        <ul className={styles.list}>
          {active.map(({ id, name, time, days }) => (
            <li key={id}>
              <span>
                {time ? t('atTime', { name, time: formatTime(time, locale) }) : name}
                <small>
                  {days.length === 7 ? t('everyDay') : days.map(weekdayName).join(' · ')}
                </small>
              </span>
              <IconButton
                label={t('remove', { name })}
                icon={<RemoveIcon />}
                onClick={() => onChange((latest) => stopCheckIn(latest, id, today))}
              />
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.row}>
          {SUGGESTIONS.map(({ name, time }) => (
            <Button
              key={name}
              variant="quiet"
              onClick={() => add({ ...BLANK, name: t(`suggestions.${name}`), time })}
            >
              {t('suggest', { name: t(`suggestions.${name}`) })}
            </Button>
          ))}
        </div>
      )}
      <form
        className={styles.stack}
        onSubmit={(event) => {
          event.preventDefault();
          const name = draft.name.trim();
          const complete = name !== '' && draft.days.length > 0;
          setIncomplete(!complete);
          if (!complete) return;
          add({ ...draft, name });
          setDraft(BLANK);
        }}
      >
        <div className={styles.inline}>
          <TextField
            label={t('checkInName')}
            maxLength={60}
            value={draft.name}
            onChange={(name) => setDraft({ ...draft, name })}
          />
          <TimeField
            label={t('time')}
            value={draft.time}
            onChange={(time) => setDraft({ ...draft, time })}
          />
        </div>
        <WeekdayPicker days={draft.days} onChange={(days) => setDraft({ ...draft, days })} />
        {incomplete && <StatusMessage tone="danger">{t('incomplete')}</StatusMessage>}
        <div className={styles.row}>
          <Button type="submit">{t('addCheckIn')}</Button>
        </div>
      </form>
      <p className={styles.quiet}>{t('noReminders')}</p>
    </Disclosure>
  );
}
