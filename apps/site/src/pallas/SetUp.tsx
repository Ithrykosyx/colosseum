import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { newCode } from '@colosseum/core/rooms';
import { AppHeader } from '@colosseum/ui/components/AppHeader';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { Console } from '@colosseum/ui/components/Console';
import { RoomEntry } from '@colosseum/ui/components/RoomEntry';
import { Seats } from '@colosseum/ui/components/Seats';
import { HeraldIcon } from '@colosseum/ui/icons/icons';
import { RULE_ICONS } from '@colosseum/ui/icons/pallasIcons';
import { skipCommands } from '@/pallas/commands';
import { skipPeace } from '@/pallas/engine/bot';
import { newGame } from '@/pallas/engine/game';
import {
  mostSeats,
  PATRONS,
  SEATS,
  trimSeats,
  type Length,
  type Patron,
} from '@/pallas/engine/state';
import type { Mode } from '@/pallas/engine/tiles';
import { Options } from '@/pallas/Options';
import styles from '@/pallas/Pallas.module.css';
import { PatronField } from '@/pallas/PatronField';
import { emptySeat } from '@/pallas/room/host';
import { Rules } from '@/pallas/Rules';
import { roomStore, RULES, saveGame } from '@/pallas/save';
import { isRecent, setRoomCode } from '@/rooms/address';

/** A person as victory, against the two who rule the dead. */
const DEFAULTS = ['nike', 'hades', 'persephone'] as const satisfies readonly Patron[];

interface Seat {
  id: number;
  patron: Patron;
  bot: boolean;
}

export function SetUp() {
  const t = useTranslations('pallas');
  const tRooms = useTranslations('rooms');
  const [seats, setSeats] = useState<Seat[]>(() =>
    DEFAULTS.map((patron, id) => ({ id, patron, bot: id > 0 })),
  );
  const [length, setLength] = useState<Length>('standard');
  const [mode, setMode] = useState<Mode>('standard');

  const kept = roomStore.useValue();
  const [now] = useState(() => Date.now());
  /** The code of a room of this browser's own, whose page was closed. */
  const own = isRecent(kept, now) ? kept?.code : null;

  const free = PATRONS.filter((each) => !seats.some(({ patron }) => patron === each));

  function add() {
    const [patron] = free;
    if (!patron) return;
    const id = Math.max(...seats.map((seat) => seat.id)) + 1;
    setSeats([...seats, { id, patron, bot: true }]);
  }

  function resize(nextLength: Length, nextMode: Mode) {
    setLength(nextLength);
    setMode(nextMode);
    setSeats(trimSeats(seats, mostSeats(nextLength, nextMode)));
  }

  function begin(atWar: boolean) {
    const players = seats.map(({ patron, bot }) => ({ patron, bot }));
    const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
    const setup = { players, length, mode, seed };
    saveGame(setup, atWar ? skipPeace(newGame(setup)) : []);
  }

  /** With the seats as they were set up here. Someone has to sit in the first of them. */
  function openRoom() {
    const isPeopled = seats.some(({ bot }) => !bot);
    const game = {
      seats: seats.map(({ patron, bot }, at) => emptySeat(patron, bot && (isPeopled || at > 0))),
      length,
      mode,
      seed: null,
      actions: [],
    };
    const code = newCode();
    roomStore.set({ code, rules: RULES, game, at: Date.now() });
    setRoomCode(code);
  }

  return (
    <div className={styles.page}>
      <AppHeader app="pallas" />
      <main>
        <div className={styles.setUp}>
          <div className={styles.options}>
            <Seats
              seats={seats}
              keyOf={({ id }) => id}
              nameOf={({ patron }) => t(`patrons.${patron}`)}
              show={({ id, patron }, index) => (
                <PatronField
                  label={t('nameOf', { number: index + 1 })}
                  value={patron}
                  taken={seats.map((seat) => seat.patron)}
                  onChange={(chosen) =>
                    setSeats(
                      seats.map((seat) => (seat.id === id ? { ...seat, patron: chosen } : seat)),
                    )
                  }
                />
              )}
              least={SEATS.min}
              most={mostSeats(length, mode)}
              onChange={setSeats}
              onAdd={add}
            />
          </div>
          <div className={styles.brief}>
            <Card>
              <form
                className={styles.options}
                onSubmit={(event) => {
                  event.preventDefault();
                  begin(false);
                }}
              >
                <Options
                  length={length}
                  mode={mode}
                  onLength={(next) => resize(next, mode)}
                  onMode={(next) => resize(length, next)}
                />
                <Button type="submit" variant="grand" icon={<RULE_ICONS.helmet />}>
                  {t('begin')}
                </Button>
              </form>
            </Card>
          </div>
          <div className={styles.online}>
            <Button
              variant="quiet"
              icon={<HeraldIcon size={24} colored />}
              help={t('room.onlineHint')}
              onClick={openRoom}
            >
              {t('room.online')}
            </Button>
            {own && (
              <Button variant="quiet" onClick={() => setRoomCode(own)}>
                {tRooms('resume', { code: own })}
              </Button>
            )}
            <RoomEntry onEnter={setRoomCode} />
          </div>
        </div>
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
