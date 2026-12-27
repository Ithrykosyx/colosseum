import { useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'use-intl';
import { formatTime, toDate } from '@colosseum/core/dates';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { Checkbox } from '@colosseum/ui/components/Checkbox';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { TimeField } from '@colosseum/ui/components/TimeField';
import { ToggleGroup } from '@colosseum/ui/components/ToggleGroup';
import { RemoveIcon } from '@colosseum/ui/icons/icons';
import {
  byTime,
  changeDay,
  checkInsOn,
  dayOf,
  goalsOn,
  knownTriggers,
  markOf,
  newId,
  OUTCOMES,
  SCALE,
  toggled,
  TRIGGERS,
  type Day,
  type Goal,
  type Journal,
  type Mark,
} from '@/sophrosyne/journal';
import { OutcomeMark } from '@/sophrosyne/OutcomeMark';
import styles from '@/sophrosyne/Sophrosyne.module.css';

const RATINGS = SCALE.map((value) => ({ value, label: String(value) }));

interface DayPanelProps {
  day: string;
  today: string;
  journal: Journal;
  onChange: (change: (journal: Journal) => Journal) => void;
}

export function DayPanel({ day, today, journal, onChange }: DayPanelProps) {
  const t = useTranslations('sophrosyne');
  const format = useFormatter();
  const locale = useLocale();
  const [trigger, setTrigger] = useState('');
  const [event, setEvent] = useState({ name: '', time: '' });

  const entry = dayOf(journal, day);
  const goals = goalsOn(journal, day);
  const checkIns = checkInsOn(journal, day);
  const future = day > today;

  const change = (part: (entry: Day) => Partial<Day>) =>
    onChange((latest) => changeDay(latest, day, part(dayOf(latest, day))));
  const mark = (goal: Goal, part: Partial<Mark>) =>
    change(({ marks }) => ({
      marks: { ...marks, [goal.id]: { ...markOf(journal, day, goal), ...part } },
    }));
  const checkIn = (id: string, part: { done?: boolean; thoughts?: string }) =>
    change((latest) => ({
      checkIns: {
        ...latest.checkIns,
        [id]: { done: false, thoughts: '', ...latest.checkIns[id], ...part },
      },
    }));
  const triggerName = (name: string) => {
    const usual = TRIGGERS.find((each) => each === name);
    return usual ? t(`triggers.${usual}`) : name;
  };

  return (
    <Card
      title={format.dateTime(toDate(day), {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      })}
    >
      {future && <StatusMessage tone="info">{t('future')}</StatusMessage>}

      {goals.map((goal) => {
        const { outcome, urge } = markOf(journal, day, goal);
        return (
          <div key={goal.id} className={styles.stack}>
            <ToggleGroup
              legend={goal.name}
              layout="even"
              disabled={future}
              options={OUTCOMES.map((value) => ({
                value,
                label: t(`outcomes.${goal.kind}.${value}`),
                icon: <OutcomeMark outcome={value} />,
              }))}
              selected={outcome ? [outcome] : []}
              onToggle={(value) => mark(goal, { outcome: value === outcome ? null : value })}
            />
            {outcome === 'slipped' && (
              <StatusMessage tone="info">{t(`afterSlip.${goal.kind}`)}</StatusMessage>
            )}
            {goal.kind === 'resist' && (
              <ToggleGroup
                legend={t('urge')}
                hint={t('urgeHint')}
                layout="even"
                disabled={future}
                options={RATINGS}
                selected={urge ? [urge] : []}
                onToggle={(value) => mark(goal, { urge: value === urge ? null : value })}
              />
            )}
          </div>
        );
      })}

      {checkIns.length > 0 && (
        <div>
          <h3>{t('checkIns')}</h3>
          {checkIns.map(({ id, name, time }) => {
            const { done = false, thoughts = '' } = entry.checkIns[id] ?? {};
            return (
              <div key={id} className={styles.checkIn}>
                <Checkbox
                  label={time ? t('atTime', { name, time: formatTime(time, locale) }) : name}
                  checked={done}
                  onChange={(value) => checkIn(id, { done: value })}
                />
                {(done || thoughts) && (
                  <TextField
                    label={t('checkInThoughts')}
                    multiline
                    rows={2}
                    prose
                    value={thoughts}
                    onChange={(value) => checkIn(id, { thoughts: value })}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      <ToggleGroup
        legend={t('mood')}
        hint={t('moodHint')}
        layout="even"
        disabled={future}
        options={RATINGS}
        selected={entry.mood ? [entry.mood] : []}
        onToggle={(value) => change(({ mood }) => ({ mood: value === mood ? null : value }))}
      />

      <ToggleGroup
        legend={t('triggersTitle')}
        options={knownTriggers(journal).map((value) => ({ value, label: triggerName(value) }))}
        selected={entry.triggers}
        onToggle={(value) => change(({ triggers }) => ({ triggers: toggled(triggers, value) }))}
      />
      <form
        className={styles.inline}
        onSubmit={(submitted) => {
          submitted.preventDefault();
          const typed = trigger.trim();
          if (!typed) return;
          const name =
            knownTriggers(journal).find(
              (each) => triggerName(each).toLowerCase() === typed.toLowerCase(),
            ) ?? typed;
          change(({ triggers }) => ({ triggers: [...new Set([...triggers, name])] }));
          setTrigger('');
        }}
      >
        <TextField label={t('ownTrigger')} maxLength={40} value={trigger} onChange={setTrigger} />
        <Button type="submit" variant="quiet">
          {t('add')}
        </Button>
      </form>

      <TextField
        label={t('notes')}
        hint={t('notesHint')}
        multiline
        rows={5}
        prose
        value={entry.notes}
        onChange={(notes) => change(() => ({ notes }))}
      />

      <div className={styles.stack}>
        <h3>{t('events')}</h3>
        {entry.events.length > 0 && (
          <ul className={styles.list}>
            {entry.events.map(({ id, name, time }) => (
              <li key={id}>
                <span>{time ? t('atTime', { name, time: formatTime(time, locale) }) : name}</span>
                <IconButton
                  label={t('remove', { name })}
                  icon={<RemoveIcon />}
                  onClick={() =>
                    change(({ events }) => ({ events: events.filter((each) => each.id !== id) }))
                  }
                />
              </li>
            ))}
          </ul>
        )}
        <form
          className={styles.inline}
          onSubmit={(submitted) => {
            submitted.preventDefault();
            const name = event.name.trim();
            if (!name) return;
            const added = { id: newId(), name, time: event.time };
            change(({ events }) => ({ events: [...events, added].sort(byTime) }));
            setEvent({ name: '', time: '' });
          }}
        >
          <TextField
            label={t('eventName')}
            maxLength={80}
            value={event.name}
            onChange={(name) => setEvent({ ...event, name })}
          />
          <TimeField
            label={t('time')}
            value={event.time}
            onChange={(time) => setEvent({ ...event, time })}
          />
          <Button type="submit" variant="quiet">
            {t('add')}
          </Button>
        </form>
      </div>
    </Card>
  );
}
