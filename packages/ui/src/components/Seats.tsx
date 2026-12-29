import type { ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { IconButton } from '@colosseum/ui/components/IconButton';
import styles from '@colosseum/ui/components/Seats.module.css';
import { AddIcon, RemoveIcon } from '@colosseum/ui/icons/icons';

const KINDS = ['person', 'homunculus'] as const;

interface SeatsProps<T extends { bot: boolean }> {
  seats: readonly T[];
  /** Tells seats apart, and stays the same for as long as one is there. */
  keyOf: (seat: T) => string | number;
  nameOf: (seat: T) => string;
  /** Who sits there, shown in front of what plays them. */
  show: (seat: T, index: number) => ReactNode;
  /** Said of a seat instead of what plays it, where that is not to be chosen. */
  noteOf?: (seat: T) => string | null;
  /** Cannot be taken away. */
  isKept?: (seat: T) => boolean;
  least: number;
  most: number;
  /** Left out for those who can only look on. */
  onChange?: (seats: T[]) => void;
  onAdd?: () => void;
}

/** Who takes part in a game, and whether a person or a homunculus plays them. */
export function Seats<T extends { bot: boolean }>(props: SeatsProps<T>) {
  const { seats, keyOf, nameOf, show, noteOf, isKept, least, most, onChange, onAdd } = props;
  const t = useTranslations('seats');
  return (
    <Card title={t('title')}>
      <ul className={styles.seats}>
        {seats.map((seat, index) => {
          const note = noteOf?.(seat) ?? (onChange ? null : t(seat.bot ? 'homunculus' : 'person'));
          return (
            <li key={keyOf(seat)} data-motion="shown">
              <div>{show(seat, index)}</div>
              {note === null ? (
                <ChoiceGroup
                  hideLegend
                  legend={t('playedBy', { name: nameOf(seat) })}
                  layout="columns"
                  options={KINDS.map((value) => ({ value, label: t(value) }))}
                  value={seat.bot ? 'homunculus' : 'person'}
                  onChange={(kind) =>
                    onChange?.(
                      seats.map((each) =>
                        each === seat ? { ...each, bot: kind === 'homunculus' } : each,
                      ),
                    )
                  }
                />
              ) : (
                <p>{note}</p>
              )}
              {onChange && !isKept?.(seat) && (
                <IconButton
                  label={t('remove', { name: nameOf(seat) })}
                  icon={<RemoveIcon />}
                  disabled={seats.length <= least}
                  onClick={() => onChange(seats.filter((each) => each !== seat))}
                />
              )}
            </li>
          );
        })}
      </ul>
      {onAdd && (
        <div>
          <Button
            variant="quiet"
            icon={<AddIcon />}
            disabled={seats.length >= most}
            onClick={onAdd}
          >
            {t('add')}
          </Button>
        </div>
      )}
    </Card>
  );
}
