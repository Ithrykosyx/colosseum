import type { ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { IconButton } from '@colosseum/ui/components/IconButton';
import styles from '@colosseum/ui/components/Seats.module.css';
import { AddIcon, RemoveIcon } from '@colosseum/ui/icons/icons';

const KINDS = ['person', 'computer'] as const;

interface SeatsProps<T extends { bot: boolean }> {
  seats: readonly T[];
  /** Tells seats apart, and stays the same for as long as one is there. */
  keyOf: (seat: T) => string | number;
  nameOf: (seat: T) => string;
  /** Who sits there, shown in front of what plays them. */
  show: (seat: T, index: number) => ReactNode;
  least: number;
  most: number;
  onChange: (seats: T[]) => void;
  onAdd: () => void;
}

/** Who takes part in a game, and whether a person or the computer plays them. */
export function Seats<T extends { bot: boolean }>(props: SeatsProps<T>) {
  const { seats, keyOf, nameOf, show, least, most, onChange, onAdd } = props;
  const t = useTranslations('seats');
  return (
    <Card>
      <ul className={styles.seats}>
        {seats.map((seat, index) => (
          <li key={keyOf(seat)} data-motion="shown">
            <div>{show(seat, index)}</div>
            <ChoiceGroup
              hideLegend
              legend={t('playedBy', { name: nameOf(seat) })}
              layout="columns"
              options={KINDS.map((value) => ({ value, label: t(value) }))}
              value={seat.bot ? 'computer' : 'person'}
              onChange={(kind) =>
                onChange(
                  seats.map((each) =>
                    each === seat ? { ...each, bot: kind === 'computer' } : each,
                  ),
                )
              }
            />
            <IconButton
              label={t('remove', { name: nameOf(seat) })}
              icon={<RemoveIcon />}
              disabled={seats.length <= least}
              onClick={() => onChange(seats.filter((each) => each !== seat))}
            />
          </li>
        ))}
      </ul>
      <div>
        <Button variant="quiet" icon={<AddIcon />} disabled={seats.length >= most} onClick={onAdd}>
          {t('add')}
        </Button>
      </div>
    </Card>
  );
}
