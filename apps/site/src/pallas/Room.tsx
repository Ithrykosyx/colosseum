import { useSyncExternalStore, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { isRefused } from '@colosseum/core/rooms';
import { AppHeader } from '@colosseum/ui/components/AppHeader';
import { Button } from '@colosseum/ui/components/Button';
import { RoomStatus } from '@colosseum/ui/components/RoomStatus';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { Lobby } from '@/pallas/Lobby';
import styles from '@/pallas/Pallas.module.css';
import { setupOf } from '@/pallas/room/messages';
import type { RoomTable } from '@/pallas/room/table';
import { useRoom } from '@/pallas/room/useRoom';
import { Rules } from '@/pallas/Rules';
import { roomStore, RULES } from '@/pallas/save';
import { Table } from '@/pallas/Table';
import { setRoomCode } from '@/rooms/address';

/** A game with others, each on their own device. */
export function Room({ code }: { code: string }) {
  const t = useTranslations('rooms');
  const { table, isElsewhere } = useRoom(code);

  function leave() {
    if (table?.host) roomStore.clear();
    setRoomCode(null);
  }
  if (table) return <Gathering code={code} table={table} onLeave={leave} />;
  return (
    <Outside onBack={leave}>
      <StatusMessage tone="info">{t(isElsewhere ? 'elsewhere' : 'opening')}</StatusMessage>
    </Outside>
  );
}

interface GatheringProps {
  code: string;
  table: RoomTable;
  onLeave: () => void;
}
function Gathering({ code, table, onLeave }: GatheringProps) {
  const t = useTranslations('pallas');
  const { me, link, room, log, epoch, kept } = useSyncExternalStore(
    table.subscribe,
    table.get,
    table.get,
  );
  if (room && room.rules !== RULES) {
    return (
      <Outside onBack={onLeave}>
        <StatusMessage tone="danger">{t('room.outdated')}</StatusMessage>
      </Outside>
    );
  }
  if (!room || isRefused(link) || (room.seed !== null && !log)) {
    return (
      <Outside onBack={onLeave}>
        <RoomStatus code={code} link={link === 'open' ? 'joining' : link} />
      </Outside>
    );
  }
  if (room.seed !== null && log) {
    return (
      <Table
        // Moves that were taken back are not played backwards: the table is laid anew.
        key={`${room.seed} ${epoch}`}
        saved={{ rules: RULES, setup: setupOf(room, room.seed), actions: [...log] }}
        online={{ table, me, link, seats: room.seats, offers: room.offers, log, kept }}
        onLeave={onLeave}
      />
    );
  }
  return (
    <div className={styles.page}>
      <AppHeader app="pallas" />
      <main>
        <RoomStatus code={code} link={link} />
        <Lobby code={code} table={table} me={me} room={room} onLeave={onLeave} />
        <section className={styles.rules} aria-label={t('rules')}>
          <Rules atWar={false} />
        </section>
      </main>
    </div>
  );
}

/** Whatever keeps someone from the room, and the way back. */
function Outside({ children, onBack }: { children: ReactNode; onBack: () => void }) {
  const t = useTranslations('rooms');
  return (
    <div className={styles.page}>
      <AppHeader app="pallas" />
      <main className={styles.outside}>
        {children}
        <div className={styles.row}>
          <Button variant="quiet" onClick={onBack}>
            {t('back')}
          </Button>
        </div>
      </main>
    </div>
  );
}
