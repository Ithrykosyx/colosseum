import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { ConfirmButton } from '@colosseum/ui/components/ConfirmButton';
import { Invitation } from '@colosseum/ui/components/Invitation';
import { Seats } from '@colosseum/ui/components/Seats';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { RULE_ICONS } from '@colosseum/ui/icons/pallasIcons';
import { Crest } from '@/pallas/Crest';
import { mostSeats, PATRONS, SEATS } from '@/pallas/engine/state';
import { Options } from '@/pallas/Options';
import styles from '@/pallas/Pallas.module.css';
import { PatronField } from '@/pallas/PatronField';
import { emptySeat } from '@/pallas/room/host';
import type { Seat } from '@/pallas/room/messages';
import type { RoomState, RoomTable } from '@/pallas/room/table';
import { Shore } from '@/pallas/Shore';
import { roomUrl } from '@/rooms/address';

interface LobbyProps {
  code: string;
  table: RoomTable;
  me: string;
  room: NonNullable<RoomState['room']>;
  onLeave: () => void;
}

/** Where people gather before a game, choose who they are, and wait for the others. */
export function Lobby({ code, table, me, room, onLeave }: LobbyProps) {
  const t = useTranslations('pallas');
  const tRooms = useTranslations('rooms');
  const { seats, length, mode } = room;
  const { host } = table;
  const taken = seats.map(({ patron }) => patron);
  const isOpen = ({ bot, player }: Seat) => !bot && player === null;
  const open = seats.filter(isOpen).length;

  function noteOf(seat: Seat): string | null {
    if (seat.player === me) return tRooms('itsYou');
    if (seat.player !== null) return seat.gone ? tRooms('away') : t('room.joined');
    return null;
  }
  function add() {
    const patron = PATRONS.find((each) => !taken.includes(each));
    if (patron) host?.arrange({ seats: [...seats, emptySeat(patron, false)] });
  }

  return (
    <div className={styles.setUp}>
      <div className={styles.options}>
        <Seats
          seats={seats}
          // By their place, as who sits there and by which name can change.
          keyOf={(seat) => seats.indexOf(seat)}
          nameOf={({ patron }) => t(`patrons.${patron}`)}
          show={(seat, index) =>
            // Everyone chooses for themselves, and the host for whoever cannot.
            seat.player === me || (host && seat.player === null) ? (
              <PatronField
                label={t('nameOf', { number: index + 1 })}
                value={seat.patron}
                taken={taken}
                onChange={(patron) =>
                  seat.player === me
                    ? table.choose(patron)
                    : host?.arrange({
                        seats: seats.map((each) => (each === seat ? { ...each, patron } : each)),
                      })
                }
              />
            ) : (
              <span className={styles.seated}>
                <Crest patron={seat.patron} size={18} />
                <strong>{t(`patrons.${seat.patron}`)}</strong>
              </span>
            )
          }
          noteOf={noteOf}
          isKept={({ player }) => player === me}
          least={SEATS.min}
          most={mostSeats(length, mode)}
          {...(host && { onChange: (next: Seat[]) => host.arrange({ seats: next }), onAdd: add })}
        />
        <Invitation app="pallas" code={code} url={() => roomUrl(code)} art={<Shore />} />
      </div>
      <div className={styles.brief}>
        <Card>
          <div className={styles.options}>
            {host ? (
              <>
                <Options
                  length={length}
                  mode={mode}
                  people={seats.filter(({ player }) => player !== null).length}
                  onLength={(next) => host.arrange({ length: next })}
                  onMode={(next) => host.arrange({ mode: next })}
                />
                {open > 0 && (
                  <StatusMessage tone="info">{t('room.openSeats', { count: open })}</StatusMessage>
                )}
                <Button
                  variant="grand"
                  icon={<RULE_ICONS.helmet />}
                  disabled={open > 0}
                  onClick={host.start}
                >
                  {t('begin')}
                </Button>
              </>
            ) : (
              <>
                <p>
                  {t('room.summary', { length: t(`lengths.${length}`), mode: t(`modes.${mode}`) })}
                </p>
                <StatusMessage tone="info">{t('room.waitForStart')}</StatusMessage>
              </>
            )}
            <div className={styles.row}>
              <ConfirmButton
                label={tRooms(host ? 'closeRoom' : 'leave')}
                question={tRooms(host ? 'closeRoomSure' : 'leaveSure')}
                cancel={tRooms('stay')}
                onConfirm={onLeave}
              />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
