import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { ConfirmButton } from '@colosseum/ui/components/ConfirmButton';
import { GoalForm } from '@/sophrosyne/GoalForm';
import { deleteGoal, standing, type Goal, type Journal } from '@/sophrosyne/journal';
import styles from '@/sophrosyne/Sophrosyne.module.css';

interface GoalCardProps {
  goal: Goal;
  journal: Journal;
  today: string;
  onChange: (change: (journal: Journal) => Journal) => void;
}

export function GoalCard({ goal, journal, today, onChange }: GoalCardProps) {
  const t = useTranslations('sophrosyne');
  const [editing, setEditing] = useState(false);
  const { current, best, held, recent } = standing(journal, goal, today);

  function change(part: Partial<Goal>) {
    onChange((latest) => ({
      ...latest,
      goals: latest.goals.map((each) => (each.id === goal.id ? { ...each, ...part } : each)),
    }));
    setEditing(false);
  }

  if (editing) {
    return (
      <Card label={goal.name}>
        <GoalForm goal={goal} onSave={change} onCancel={() => setEditing(false)} />
        <div className={styles.row}>
          {goal.ended === null && (
            <Button variant="quiet" onClick={() => change({ ended: today })}>
              {t('endGoal')}
            </Button>
          )}
          <ConfirmButton
            label={t('deleteGoal')}
            question={t('deleteGoalSure')}
            cancel={t('keep')}
            onConfirm={() => onChange((latest) => deleteGoal(latest, goal.id))}
          />
        </div>
      </Card>
    );
  }
  return (
    <Card label={goal.name}>
      <div className={styles.split}>
        <h2 className={styles.own}>{goal.name}</h2>
        <Button
          variant="quiet"
          aria-label={t('editGoal', { name: goal.name })}
          onClick={() => setEditing(true)}
        >
          {t('edit')}
        </Button>
      </div>
      {goal.why && <p className={styles.why}>{goal.why}</p>}
      <dl className={styles.stats}>
        <div>
          <dt>{t('current')}</dt>
          <dd>{current}</dd>
        </div>
        <div>
          <dt>{t('best')}</dt>
          <dd>{best}</dd>
        </div>
        <div>
          <dt>{t('recent')}</dt>
          <dd>{t('recentCount', { held, recent })}</dd>
        </div>
      </dl>
      {goal.ended !== null && (
        <div className={styles.row}>
          <Button variant="quiet" onClick={() => change({ ended: null })}>
            {t('resumeGoal')}
          </Button>
        </div>
      )}
    </Card>
  );
}
