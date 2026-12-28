import { useSyncExternalStore } from 'react';
import { useTranslations } from 'use-intl';
import { isRefused } from '@colosseum/core/rooms';
import { Button } from '@colosseum/ui/components/Button';
import { ConfirmButton } from '@colosseum/ui/components/ConfirmButton';
import { RoomStatus } from '@colosseum/ui/components/RoomStatus';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { CheckIcon } from '@colosseum/ui/icons/icons';
import { Asking } from '@/trivia/Asking';
import { Ending } from '@/trivia/Ending';
import { Lobby } from '@/trivia/Lobby';
import { Reveal } from '@/trivia/Reveal';
import { Sigil } from '@/trivia/Sigil';
import type { Table, TableState } from '@/trivia/table';
import styles from '@/trivia/Trivia.module.css';
import type { View } from '@/trivia/rules';

interface TableTopProps {
  code: string;
  table: Table;
  onLeave: () => void;
}

export function TableTop({ code, table, onLeave }: TableTopProps) {
  const t = useTranslations('rooms');
  const state = useSyncExternalStore(table.subscribe, table.get, table.get);
  const { view, link } = state;
  const isShut = isRefused(link);
  const isMidGame = view !== null && view.phase !== 'lobby' && view.phase !== 'over';

  return (
    <>
      <RoomStatus code={code} link={link} />
      {view && !isShut && (
        <>
          {isMidGame && <Seats view={view} me={state.me} />}
          <Scene code={code} table={table} state={state} view={view} />
        </>
      )}
      <div className={styles.foot}>
        {isMidGame && table.host && !isShut && (
          <ConfirmButton
            label={t('endGame')}
            question={t('endGameSure')}
            cancel={t('stay')}
            onConfirm={table.host.toLobby}
          />
        )}
        {isShut || !view ? (
          <Button variant="quiet" onClick={onLeave}>
            {t('back')}
          </Button>
        ) : (
          <ConfirmButton
            label={t(table.host ? 'closeRoom' : 'leave')}
            question={t(table.host ? 'closeRoomSure' : 'leaveSure')}
            cancel={t('stay')}
            onConfirm={onLeave}
          />
        )}
      </div>
    </>
  );
}

export interface SceneProps {
  code: string;
  table: Table;
  state: TableState;
  view: View;
}

function Scene(props: SceneProps) {
  const t = useTranslations('trivia');
  const { table, view, state } = props;
  const { host } = table;
  switch (view.phase) {
    case 'lobby':
      return <Lobby {...props} />;
    case 'asking':
    case 'judging':
      return <Asking key={view.number} {...props} />;
    case 'reveal':
      return <Reveal {...props} />;
    case 'over':
      return <Ending {...props} />;
    case 'writing':
      return <StatusMessage tone="info">{t('writing')}</StatusMessage>;
    case 'stuck':
      return host ? (
        <>
          <StatusMessage tone="danger">
            {t(`stuck.${state.trouble ?? 'unavailable'}`)}
          </StatusMessage>
          <div className={styles.row}>
            <Button onClick={host.retry}>{t('retry')}</Button>
            <Button variant="quiet" onClick={host.usePack}>
              {t('usePack')}
            </Button>
          </div>
        </>
      ) : (
        <StatusMessage tone="info">{t('stuck.guest')}</StatusMessage>
      );
  }
}

/** Everyone at the table with their score, and who has answered. */
function Seats({ view, me }: { view: View; me: string }) {
  const t = useTranslations('trivia');
  const tRooms = useTranslations('rooms');
  return (
    <ul className={styles.seats} aria-label={t('players')}>
      {view.players.map(({ id, name, sigil, score, gone }) => {
        const hasAnswered = view.phase === 'asking' && view.answered.includes(id);
        return (
          <li key={id} data-gone={gone} data-me={id === me}>
            <Sigil of={sigil} />
            <span className={styles.name}>{name}</span>
            <strong>{score}</strong>
            {hasAnswered && (
              <span className={styles.done} role="img" aria-label={t('hasAnswered')}>
                <CheckIcon size={16} />
              </span>
            )}
            {gone && <small>{tRooms('away')}</small>}
          </li>
        );
      })}
    </ul>
  );
}
