'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { useToday } from '@colosseum/core/dates';
import { AppHeader } from '@colosseum/ui/components/AppHeader';
import { Button } from '@colosseum/ui/components/Button';
import { Calendar } from '@colosseum/ui/components/Calendar';
import { Card } from '@colosseum/ui/components/Card';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { Disclosure } from '@colosseum/ui/components/Disclosure';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { BackupPanel } from '@/sophrosyne/BackupPanel';
import { CheckIns } from '@/sophrosyne/CheckIns';
import { DayPanel } from '@/sophrosyne/DayPanel';
import { GoalCard } from '@/sophrosyne/GoalCard';
import { GoalForm, type GoalDraft } from '@/sophrosyne/GoalForm';
import {
  dayOf,
  journalStore,
  markOf,
  newId,
  OUTCOMES,
  type Goal,
  type Journal,
} from '@/sophrosyne/journal';
import { OutcomeMark } from '@/sophrosyne/OutcomeMark';
import styles from '@/sophrosyne/Sophrosyne.module.css';

const ALL = 'all';

export function Sophrosyne() {
  const today = useToday();
  return (
    <div className={styles.page}>
      <AppHeader app="sophrosyne" />
      {today && <Tracker today={today} />}
    </div>
  );
}

function Tracker({ today }: { today: string }) {
  const t = useTranslations('sophrosyne');
  const journal = journalStore.useValue();
  const [kept, setKept] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const [view, setView] = useState(ALL);
  const [adding, setAdding] = useState(false);
  const dayPanel = useRef<HTMLDivElement>(null);

  // Read again before each change: another tab may have written since this one was drawn.
  const update = (change: (journal: Journal) => Journal) =>
    setKept(journalStore.set(change(journalStore.get())));

  const selected = picked ?? today;
  const active = journal.goals.filter(({ ended }) => ended === null);
  const past = journal.goals.filter(({ ended }) => ended !== null);
  const only =
    active.find(({ id }) => id === view) ?? (active.length === 1 ? active[0] : undefined);
  const shown = only ? [only] : active;

  function addGoal(draft: GoalDraft) {
    const goal: Goal = { ...draft, id: newId(), created: today, ended: null };
    update((latest) => ({ ...latest, goals: [...latest.goals, goal] }));
    setAdding(false);
  }

  const marksOn = (day: string) =>
    shown.flatMap((goal) => {
      const { outcome } = markOf(journal, day, goal);
      return outcome ? [{ goal, outcome }] : [];
    });
  const isWritten = (day: string) => {
    const { notes, events } = dayOf(journal, day);
    return notes !== '' || events.length > 0;
  };

  return (
    <main className={styles.columns}>
      <div className={styles.column}>
        {!kept && <StatusMessage tone="danger">{t('notKept')}</StatusMessage>}
        {journal.goals.length === 0 && <p>{t('intro')}</p>}
        {active.length > 1 && (
          <ChoiceGroup
            legend={t('show')}
            layout="columns"
            options={[
              { value: ALL, label: t('allGoals') },
              ...active.map(({ id, name }) => ({ value: id, label: name })),
            ]}
            value={only?.id ?? ALL}
            onChange={setView}
          />
        )}
        {shown.map((goal) => (
          <GoalCard key={goal.id} goal={goal} journal={journal} today={today} onChange={update} />
        ))}
        {adding || journal.goals.length === 0 ? (
          <Card title={t('newGoal')}>
            <GoalForm
              onSave={addGoal}
              onCancel={journal.goals.length > 0 ? () => setAdding(false) : undefined}
            />
          </Card>
        ) : (
          <div className={styles.row}>
            <Button variant="quiet" onClick={() => setAdding(true)}>
              {t('newGoal')}
            </Button>
          </div>
        )}
        <Card label={t('calendar')}>
          <Calendar
            today={today}
            selected={selected}
            onSelect={setPicked}
            onOpen={() => {
              // Beside the calendar on a wide screen, and below it on a narrow one.
              if (window.matchMedia('(max-width: 60rem)').matches) {
                dayPanel.current?.scrollIntoView();
              }
            }}
            describe={(day) =>
              [
                ...marksOn(day).map(({ goal, outcome }) =>
                  t('dayMark', { goal: goal.name, outcome: t(`outcomes.${goal.kind}.${outcome}`) }),
                ),
                ...(isWritten(day) ? [t('written')] : []),
              ].join('. ')
            }
            renderDay={(day) => {
              const marks = marksOn(day);
              return (
                <>
                  <span className={styles.marks}>
                    {marks.map(({ goal, outcome }) => (
                      <span key={goal.id} data-outcome={outcome}>
                        <OutcomeMark outcome={outcome} size={only ? 18 : 12} />
                      </span>
                    ))}
                  </span>
                  {only && marks[0] && (
                    <span className={styles.tint} data-outcome={marks[0].outcome} />
                  )}
                  {isWritten(day) && <span className={styles.written} />}
                </>
              );
            }}
          />
          <ul className={styles.legend}>
            {OUTCOMES.map((outcome) => (
              <li key={outcome}>
                <span data-outcome={outcome}>
                  <OutcomeMark outcome={outcome} size={16} />
                </span>
                {only ? t(`outcomes.${only.kind}.${outcome}`) : t(`legend.${outcome}`)}
              </li>
            ))}
            <li>
              <span className={styles.written} />
              {t('written')}
            </li>
          </ul>
        </Card>
      </div>
      <div ref={dayPanel} className={styles.column}>
        <DayPanel key={selected} day={selected} today={today} journal={journal} onChange={update} />
        <CheckIns journal={journal} today={today} onChange={update} />
        {past.length > 0 && (
          <Disclosure title={t('pastGoals')}>
            {past.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                journal={journal}
                today={today}
                onChange={update}
              />
            ))}
          </Disclosure>
        )}
        <BackupPanel journal={journal} today={today} onChange={update} />
        <p className={styles.quiet}>{t('support')}</p>
      </div>
    </main>
  );
}
