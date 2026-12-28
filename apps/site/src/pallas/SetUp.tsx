import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { AppHeader } from '@colosseum/ui/components/AppHeader';
import { Button } from '@colosseum/ui/components/Button';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { Console } from '@colosseum/ui/components/Console';
import { Seats } from '@colosseum/ui/components/Seats';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { RULE_ICONS } from '@colosseum/ui/icons/pallasIcons';
import { skipCommands } from '@/pallas/commands';
import { Crest } from '@/pallas/Crest';
import { skipPeace } from '@/pallas/engine/bot';
import { newGame } from '@/pallas/engine/game';
import { LENGTHS, PATRONS, SEATS, type Length, type Patron } from '@/pallas/engine/state';
import { MODES, type Mode } from '@/pallas/engine/tiles';
import styles from '@/pallas/Pallas.module.css';
import { Rules } from '@/pallas/Rules';
import { saveGame } from '@/pallas/save';

/** A person as victory, against the two who rule the dead. */
const DEFAULTS = ['nike', 'hades', 'persephone'] as const satisfies readonly Patron[];

interface Seat {
  id: number;
  patron: Patron;
  bot: boolean;
}

export function SetUp() {
  const t = useTranslations('pallas');
  const [seats, setSeats] = useState<Seat[]>(() =>
    DEFAULTS.map((patron, id) => ({ id, patron, bot: id > 0 })),
  );
  const [length, setLength] = useState<Length>('standard');
  const [mode, setMode] = useState<Mode>('standard');

  const free = PATRONS.filter((each) => !seats.some(({ patron }) => patron === each));

  function add() {
    const [patron] = free;
    if (!patron) return;
    const id = Math.max(...seats.map((seat) => seat.id)) + 1;
    setSeats([...seats, { id, patron, bot: true }]);
  }

  function begin(atWar: boolean) {
    const players = seats.map(({ patron, bot }) => ({ patron, bot }));
    const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
    const setup = { players, length, mode, seed };
    saveGame(setup, atWar ? skipPeace(newGame(setup)) : []);
  }

  return (
    <div className={styles.page}>
      <AppHeader app="pallas" />
      <main>
        <form
          className={styles.setUp}
          onSubmit={(event) => {
            event.preventDefault();
            begin(false);
          }}
        >
          <div className={styles.options}>
            <Seats
              seats={seats}
              keyOf={({ id }) => id}
              nameOf={({ patron }) => t(`patrons.${patron}`)}
              show={({ id, patron }, index) => (
                <SelectField
                  hideLabel
                  label={t('nameOf', { number: index + 1 })}
                  value={patron}
                  // Those that others go by are left out, in an order that never changes.
                  options={PATRONS.filter((each) => each === patron || free.includes(each)).map(
                    (value) => ({
                      value,
                      label: t(`patrons.${value}`),
                      icon: <Crest patron={value} size={18} />,
                    }),
                  )}
                  onChange={(chosen) =>
                    setSeats(
                      seats.map((seat) => (seat.id === id ? { ...seat, patron: chosen } : seat)),
                    )
                  }
                />
              )}
              least={SEATS.min}
              most={SEATS.max}
              onChange={setSeats}
              onAdd={add}
            />
          </div>
          <div className={styles.brief}>
            <p>{t('intro')}</p>
            <ChoiceGroup
              legend={t('length')}
              options={(['short', 'standard', 'long'] as const).map((value) => ({
                value,
                label: t(`lengths.${value}`),
                hint: t('tilesToLay', { count: LENGTHS[value] }),
              }))}
              value={length}
              onChange={setLength}
            />
            <ChoiceGroup
              legend={t('mode')}
              options={MODES.map((value) => ({
                value,
                label: t(`modes.${value}`),
                hint: t(`modeHints.${value}`),
              }))}
              value={mode}
              onChange={setMode}
            />
            <Button type="submit" variant="grand" icon={<RULE_ICONS.helmet />}>
              {t('begin')}
            </Button>
          </div>
        </form>
        <section className={styles.rules} aria-label={t('rules')}>
          <Rules atWar={false} />
        </section>
      </main>
      <Console
        commands={skipCommands(() => {
          begin(true);
          return true;
        })}
      />
    </div>
  );
}
