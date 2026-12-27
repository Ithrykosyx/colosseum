import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { GOAL_KINDS, WEEKDAYS, type Goal } from '@/sophrosyne/journal';
import styles from '@/sophrosyne/Sophrosyne.module.css';
import { WeekdayPicker } from '@/sophrosyne/WeekdayPicker';

export type GoalDraft = Pick<Goal, 'name' | 'kind' | 'why' | 'days'>;

interface GoalFormProps {
  goal?: Goal;
  onSave: (draft: GoalDraft) => void;
  onCancel?: () => void;
}

export function GoalForm({ goal, onSave, onCancel }: GoalFormProps) {
  const t = useTranslations('sophrosyne');
  const [draft, setDraft] = useState<GoalDraft>(
    goal ?? { name: '', kind: 'resist', why: '', days: [...WEEKDAYS] },
  );
  const [incomplete, setIncomplete] = useState(false);
  const change = (part: Partial<GoalDraft>) => setDraft({ ...draft, ...part });
  return (
    <form
      className={styles.stack}
      onSubmit={(event) => {
        event.preventDefault();
        const name = draft.name.trim();
        const { kind, why, days } = draft;
        if (name && days.length > 0) onSave({ name, kind, why, days });
        else setIncomplete(true);
      }}
    >
      <ChoiceGroup
        legend={t('kind')}
        layout="columns"
        options={GOAL_KINDS.map((value) => ({
          value,
          label: t(`kinds.${value}`),
          hint: t(`kindHints.${value}`),
        }))}
        value={draft.kind}
        onChange={(kind) => change({ kind })}
      />
      <TextField
        label={t('goalName')}
        hint={t('goalNameHint')}
        maxLength={60}
        value={draft.name}
        onChange={(name) => change({ name })}
      />
      <TextField
        label={t('why')}
        hint={t('whyHint')}
        multiline
        rows={3}
        prose
        value={draft.why}
        onChange={(why) => change({ why })}
      />
      <WeekdayPicker days={draft.days} onChange={(days) => change({ days })} />
      {incomplete && <StatusMessage tone="danger">{t('incomplete')}</StatusMessage>}
      <div className={styles.row}>
        <Button type="submit">{goal ? t('save') : t('addGoal')}</Button>
        {onCancel && (
          <Button variant="quiet" onClick={onCancel}>
            {t('cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}
