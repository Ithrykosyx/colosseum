'use client';

import { useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'use-intl';
import { AiKeyForm } from '@colosseum/ui/components/AiKeyForm';
import { AppHeader } from '@colosseum/ui/components/AppHeader';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { Disclosure } from '@colosseum/ui/components/Disclosure';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { useRestart } from '@colosseum/ui/hooks/useRestart';
import { TRIVIA_ICONS } from '@colosseum/ui/icons/triviaIcons';
import { Crossroads } from '@/trivia/Crossroads';
import { CODE_LENGTH, readCode } from '@/trivia/link';
import { clean, LONGEST } from '@/trivia/rules';
import { habitsStore, isRecent, roomStore } from '@/trivia/save';
import { TableTop } from '@/trivia/TableTop';
import styles from '@/trivia/Trivia.module.css';
import { useRoom } from '@/trivia/useRoom';

const onHash = (listener: () => void) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};
/** The code in an invitation. It comes after the #, which browsers never send to a server. */
const useInvitation = () =>
  readCode(
    useSyncExternalStore(
      onHash,
      () => location.hash.slice(1),
      () => '',
    ),
  );
const setHash = (code: string) => {
  history.replaceState(null, '', code ? `#${code}` : location.pathname);
  window.dispatchEvent(new Event('hashchange'));
};

export function Trivia() {
  const { room, isOpening, hasKey, keyKnown, host, join, resume, leave } = useRoom();
  useRestart(() => roomStore.clear());

  return (
    <div className={styles.page}>
      <AppHeader app="trivia" />
      <main className={styles.main}>
        {room ? (
          <TableTop
            code={room.code}
            table={room.table}
            onLeave={() => {
              setHash('');
              leave();
            }}
          />
        ) : (
          <Door
            isOpening={isOpening}
            // Hosting any sooner would mean playing without the key.
            canHost={keyKnown && !isOpening}
            onHost={(name) => void host(name)}
            onResume={resume}
            onJoin={(code, name) => {
              setHash(code);
              void join(code, name);
            }}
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
  const habits = habitsStore.useValue();
  const invitation = useInvitation();
  const kept = roomStore.useValue();
  const [now] = useState(() => Date.now());
  const [typedName, setTypedName] = useState<string | null>(null);
  const [typedCode, setTypedCode] = useState('');
  const [problem, setProblem] = useState<'noName' | 'badCode' | null>(null);
  const name = typedName ?? habits.name;

  function go(enter: (name: string) => void) {
    const own = clean(name, LONGEST.name);
    setProblem(own ? null : 'noName');
    if (own) enter(own);
  }
  function enterRoom() {
    const code = readCode(typedCode);
    if (code) go((own) => onJoin(code, own));
    else setProblem('badCode');
  }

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
            setProblem(null);
          }}
        />
        {problem === 'noName' && <StatusMessage tone="danger">{t('noName')}</StatusMessage>}
        {invitation ? (
          <>
            <Button
              variant="grand"
              icon={<TRIVIA_ICONS.play />}
              disabled={isOpening}
              onClick={() => go((own) => onJoin(invitation, own))}
            >
              {t('joinRoom', { code: invitation })}
            </Button>
            <div className={styles.row}>
              <Button variant="quiet" onClick={() => setHash('')}>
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
        {kept && isRecent(kept, now) && (
          <div className={styles.row}>
            <Button variant="quiet" disabled={!canHost} onClick={() => go(onResume)}>
              {t('resume', { code: kept.code })}
            </Button>
          </div>
        )}
        {isOpening && <StatusMessage tone="info">{t('opening')}</StatusMessage>}
      </Card>
      {!invitation && (
        <Card title={t('join')}>
          <form
            className={styles.join}
            onSubmit={(event) => {
              event.preventDefault();
              enterRoom();
            }}
          >
            <TextField
              label={t('code')}
              value={typedCode}
              // Room for the spaces that people type between the halves.
              maxLength={CODE_LENGTH + 4}
              onChange={(value) => {
                setTypedCode(value.toUpperCase());
                setProblem(null);
              }}
            />
            <Button type="submit" disabled={isOpening}>
              {t('enter')}
            </Button>
          </form>
          {problem === 'badCode' && <StatusMessage tone="danger">{t('badCode')}</StatusMessage>}
        </Card>
      )}
    </>
  );
}
