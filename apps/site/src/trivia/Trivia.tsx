'use client';

import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { AiKeyForm } from '@colosseum/ui/components/AiKeyForm';
import { AppHeader } from '@colosseum/ui/components/AppHeader';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { Disclosure } from '@colosseum/ui/components/Disclosure';
import { RoomEntry } from '@colosseum/ui/components/RoomEntry';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { useRestart } from '@colosseum/ui/hooks/useRestart';
import { TRIVIA_ICONS } from '@colosseum/ui/icons/triviaIcons';
import { isRecent, setRoomCode, useRoomCode } from '@/rooms/address';
import { Crossroads } from '@/trivia/Crossroads';
import { clean, LONGEST } from '@/trivia/rules';
import { habitsStore, roomStore } from '@/trivia/save';
import { TableTop } from '@/trivia/TableTop';
import styles from '@/trivia/Trivia.module.css';
import { useRoom } from '@/trivia/useRoom';

export function Trivia() {
  const { room, isOpening, hasKey, keyKnown, host, join, resume, leave } = useRoom();
  useRestart(() => {
    roomStore.clear();
    setRoomCode(null);
  });

  return (
    <div className={styles.page}>
      <AppHeader app="trivia" />
      <main className={styles.main}>
        {room ? (
          <TableTop code={room.code} table={room.table} onLeave={leave} />
        ) : (
          <Door
            isOpening={isOpening}
            // Hosting any sooner would mean playing without the key.
            canHost={keyKnown && !isOpening}
            onHost={(name) => void host(name)}
            onResume={resume}
            onJoin={(code, name) => void join(code, name)}
          />
        )}
        {keyKnown && !hasKey && (!room || room.table.host) && <AskForKey />}
      </main>
    </div>
  );
}

function AskForKey() {
  const t = useTranslations('trivia');
  return (
    <Disclosure title={t('addKey')}>
      <p className={styles.quiet}>{t('addKeyText')}</p>
      <AiKeyForm />
    </Disclosure>
  );
}

interface DoorProps {
  isOpening: boolean;
  canHost: boolean;
  onHost: (name: string) => void;
  onResume: (name: string) => void;
  onJoin: (code: string, name: string) => void;
}

/** Where everyone says who they are, and opens a room or enters one. */
function Door({ isOpening, canHost, onHost, onResume, onJoin }: DoorProps) {
  const t = useTranslations('trivia');
  const tRooms = useTranslations('rooms');
  const habits = habitsStore.useValue();
  const invitation = useRoomCode();
  const kept = roomStore.useValue();
  const [now] = useState(() => Date.now());
  const [typedName, setTypedName] = useState<string | null>(null);
  const [isNameless, setNameless] = useState(false);
  const name = typedName ?? habits.name;
  /** The code of a room of this browser's own, whose page was closed. */
  const own = kept && isRecent(kept, now) ? kept.code : null;

  function go(enter: (name: string) => void) {
    const called = clean(name, LONGEST.name);
    setNameless(!called);
    if (called) enter(called);
  }
  const enterRoom = (code: string) =>
    go((called) => (code === own ? onResume(called) : onJoin(code, called)));

  return (
    <>
      <div className={styles.banner}>
        <Crossroads />
      </div>
      <Card label={t('you')}>
        <TextField
          label={t('name')}
          value={name}
          maxLength={LONGEST.name}
          onChange={(value) => {
            setTypedName(value);
            setNameless(false);
          }}
        />
        {isNameless && <StatusMessage tone="danger">{t('noName')}</StatusMessage>}
        {invitation ? (
          <>
            <Button
              variant="grand"
              icon={<TRIVIA_ICONS.play />}
              disabled={invitation === own ? !canHost : isOpening}
              onClick={() => enterRoom(invitation)}
            >
              {invitation === own
                ? tRooms('resume', { code: own })
                : t('joinRoom', { code: invitation })}
            </Button>
            <div className={styles.row}>
              <Button variant="quiet" onClick={() => setRoomCode(null)}>
                {t('elsewhere')}
              </Button>
            </div>
          </>
        ) : (
          <Button
            variant="grand"
            icon={<TRIVIA_ICONS.play />}
            disabled={!canHost}
            onClick={() => go(onHost)}
          >
            {t('openRoom')}
          </Button>
        )}
        {own && own !== invitation && (
          <div className={styles.row}>
            <Button variant="quiet" disabled={!canHost} onClick={() => go(onResume)}>
              {tRooms('resume', { code: own })}
            </Button>
          </div>
        )}
        {isOpening && <StatusMessage tone="info">{tRooms('opening')}</StatusMessage>}
      </Card>
      {!invitation && <RoomEntry disabled={isOpening} onEnter={enterRoom} />}
    </>
  );
}
