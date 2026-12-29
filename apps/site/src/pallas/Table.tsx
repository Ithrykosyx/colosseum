import { Fragment, useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import type { LinkState } from '@colosseum/core/rooms';
import { Button } from '@colosseum/ui/components/Button';
import { Checkbox } from '@colosseum/ui/components/Checkbox';
import { ConfirmButton } from '@colosseum/ui/components/ConfirmButton';
import { Console } from '@colosseum/ui/components/Console';
import { Disclosure } from '@colosseum/ui/components/Disclosure';
import { Drawer } from '@colosseum/ui/components/Drawer';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { useMedia } from '@colosseum/ui/hooks/useMedia';
import { useTip } from '@colosseum/ui/hooks/useTip';
import { NikeIcon, QuestionIcon } from '@colosseum/ui/icons/icons';
import { skipCommands } from '@/pallas/commands';
import { Crest } from '@/pallas/Crest';
import { choose, isAtWar, proposal, skipPeace, truceToOffer } from '@/pallas/engine/bot';
import { play, upcoming } from '@/pallas/engine/game';
import {
  patronOf,
  type Action,
  type ActionOf,
  type NewsOf,
  type Patron,
  type Phase,
} from '@/pallas/engine/state';
import { GOLDEN } from '@/pallas/engine/tiles';
import { isShared, seenBy, turnsIn } from '@/pallas/engine/turns';
import { LandMap } from '@/pallas/LandMap';
import { numberName, useNames, useNews } from '@/pallas/news';
import styles from '@/pallas/Pallas.module.css';
import { Opening } from '@/pallas/Opening';
import { Pile } from '@/pallas/Pile';
import { Rules } from '@/pallas/Rules';
import type { RoomOffer, Seat } from '@/pallas/room/messages';
import type { RoomTable } from '@/pallas/room/table';
import { isComputer, moversOf, seatOf, turnOf } from '@/pallas/room/turns';
import { saveGame, type Saved } from '@/pallas/save';
import { Score } from '@/pallas/Score';
import { Standings } from '@/pallas/Standings';
import { Rolled, ThrownDice, WaitingDice } from '@/pallas/ThrownDice';
import { Offer } from '@/pallas/Trade';
import { useGame, useView } from '@/pallas/useGame';
import { usePace } from '@/pallas/usePace';
import { isStill } from '@/pallas/useTally';
import { HandView, Hoplites, TurnButtons, usePeace } from '@/pallas/usePeace';
import { useWar, Verdict } from '@/pallas/useWar';

/** Milliseconds between the moves of a computer player. */
const PACE = { calm: 700, reveal: 1200, war: 1500, fast: 90, follow: 250 };
/** How long the first tiles and their numbers take to come down. */
const ARRIVAL = 2600;
/** How often a computer player who lacks something asks a person for it, for each of its turns. */
const ASKING = 0.1;
/** Rounds before a computer player whose truce was refused offers another. */
const PATIENCE = 3;
const SHOWN_NEWS = 80;

/** While these last, a hand is on show that the others should not see. */
const SECRET: readonly Phase[] = ['roll', 'draw', 'explore', 'claim', 'build', 'last'];

/** Dice that have to land before the moves that rolled them are played. */
interface Throwing {
  rolls: (NewsOf<'rolled'> | NewsOf<'held'>)[];
  actions: Action[];
}

/** Moves by others that are shown one after the other. If there are more, they are caught up with. */
const MOST_BEHIND = 12;

/** What is different when everyone is on a device of their own. */
export interface Online {
  table: RoomTable;
  /** Who this browser is in the room. */
  me: string;
  link: LinkState;
  seats: readonly Seat[];
  offers: readonly RoomOffer[];
  /** Every move so far. The table shows them as they come. */
  log: readonly Action[];
  kept: boolean;
}

interface TableProps {
  saved: Saved;
  online?: Online;
  onLeave: () => void;
}

export function Table({ saved, online, onLeave }: TableProps) {
  const t = useTranslations('pallas');
  const tRooms = useTranslations('rooms');
  const tApps = useTranslations('apps');
  const format = useFormatter();
  const { game, actions, news, chronicle, gains, kept, playAll } = useGame(
    saved,
    // In a room it is the host's own table that is kept.
    (all) => online !== undefined || saveGame(saved.setup, all),
  );
  const tell = useNews(game);
  const nameOf = useNames(game);
  const [score, setScore] = useState(false);
  const [rules, setRules] = useState(false);
  /** Both drawers then come from the same side, and only one at a time. */
  const isNarrow = useMedia('(max-width: 40rem), (max-height: 30rem)');
  const [fast, setFast] = useState(false);
  const [seated, setSeated] = useState<number | null>(null);
  const [throwing, setThrowing] = useState<Throwing | null>(null);
  /** Nothing can be done until everyone has rolled for their turn and the land has come down. */
  const [stage, setStage] = useState<'opening' | 'arriving' | 'playing'>(
    saved.actions.length === 0 ? 'opening' : 'playing',
  );
  /** What a computer player has asked of a person on this device. */
  const [wish, setWish] = useState<Pick<RoomOffer, 'by' | 'action'> | null>(null);
  /** The last turn in which each computer player made up its mind about asking for something. */
  const considered = useRef(new Map<number, number>());
  /** The round in which each computer player last offered a truce. */
  const offered = useRef(new Map<number, number>());

  const isPlayedByComputer = (player: number) =>
    online ? isComputer(game, online.seats, player) : (game.players[player]?.bot ?? false);
  const people = [...game.players.keys()].filter((player) => !isPlayedByComputer(player));
  const isOver = game.phase === 'over';
  const me = online ? turnOf(game, online.seats, online.me) : null;
  const playing = turnsIn(game);
  /** Several turns at once: only the own ones are then waited for, and the rest is shown as it comes. */
  const isTogether = isShared(game);
  const awaited = online
    ? moversOf(game, online.seats)
    : playing.filter((player) => !isPlayedByComputer(player));
  /** Whose turn is on show: the own one, or else someone's who may need a computer to stand in. */
  const turn =
    [me, seated].find((player) => player !== null && awaited.includes(player)) ??
    awaited.find((player) => online && seatOf(game, online.seats, player)?.gone) ??
    awaited[0] ??
    playing[0] ??
    game.turn;
  const view = useView(game, turn);
  const isBotsMove =
    !isOver &&
    (game.phase === 'raid' ||
      (game.phase === 'verdict' ? people.length === 0 : isPlayedByComputer(turn)));
  /** Who is waited for in a room, when it is not whoever looks at this. */
  const other = !online || awaited.length === 0 || turn === me ? null : turn;
  /** Moves that are known but not shown yet. */
  const behind = online ? online.log.length - actions.length : 0;
  const mustPass =
    !online && people.length > 1 && !isBotsMove && SECRET.includes(view.phase) && seated !== turn;
  /** Whose hand is on show. */
  const viewer =
    me ?? (people.length === 1 ? people[0] : isPlayedByComputer(turn) ? undefined : turn);
  /** Asked of whoever looks at this by someone on another device. */
  const asked =
    behind === 0 || isTogether
      ? online?.offers.find(({ answer, action }) => answer === null && action.with === me)
      : undefined;
  const wished = wish && playing.includes(wish.by) ? wish : null;

  /** Where turns are shared, every move says whose it is. */
  const signed = <T extends Action>(by: number, action: T): T =>
    isTogether && playing.length > 0 ? { ...action, by } : action;
  /** In a room, a move is shown here once it is among those that everyone follows. */
  function move(player: number, ...moves: Action[]) {
    const made = moves.map((each) => signed(player, each));
    if (!online) show(made);
    // Until it is, nothing else can be done, as that would be about a game that has gone on.
    else if (behind === 0 || isTogether) online.table.play(made);
  }
  const act = (...moves: Action[]) => move(turn, ...moves);
  /** Looks ahead at what a move will roll, and plays it once those dice have landed. */
  function show(moves: readonly Action[]) {
    const [first, ...more] = moves;
    // Dice do not fall on a page that nobody sees, and the others would wait for them.
    const isTheirs = isTogether && first?.by !== viewer;
    const isUnseen = fast || isStill() || document.hidden || isTheirs;
    const ahead = !first || isUnseen || more.length > 0 ? null : play(game, first);
    const rolls = ahead?.news.filter((each) => each.kind === 'rolled' || each.kind === 'held');
    if (rolls?.length) setThrowing({ rolls, actions: [...moves] });
    else commit(moves);
  }
  function land({ rolls, actions }: Throwing) {
    if (rolls.length > 1) setThrowing({ rolls: rolls.slice(1), actions });
    else commit(actions);
  }
  function commit(moves: readonly Action[]) {
    setThrowing(null);
    playAll(...moves);
  }
  const follow = useEffectEvent(() => {
    const ahead = online?.log.slice(actions.length) ?? [];
    show(ahead.length > MOST_BEHIND ? ahead : ahead.slice(0, 1));
  });
  useEffect(() => {
    if (behind <= 0 || throwing || stage !== 'playing') return;
    const timer = setTimeout(follow, behind > 1 ? PACE.follow : 0);
    return () => clearTimeout(timer);
    // One may come just as another is shown, and then as many are left as before.
  }, [behind, actions.length, throwing, stage]);

  useEffect(() => {
    if (stage !== 'arriving') return;
    const timer = setTimeout(() => setStage('playing'), isStill() ? 0 : ARRIVAL);
    return () => clearTimeout(timer);
  }, [stage]);

  function propose(by: number, action: ActionOf<'barter' | 'truce'>) {
    if (online) void online.table.propose(signed(by, action));
    else setWish({ by, action });
  }
  /** Only the host's browser moves the computers of a room, once it shows what came before. */
  const isHere =
    !throwing && stage === 'playing' && behind === 0 && (!online || !!online.table.host);
  const isAnswered = (player: number) =>
    wished?.by !== player &&
    !online?.offers.some(({ by, answer }) => by === player && answer === null);
  const bots = !isHere
    ? []
    : playing.length > 0
      ? playing.filter((player) => isPlayedByComputer(player) && isAnswered(player))
      : isBotsMove
        ? [game.turn]
        : [];
  function moveBot(player: number) {
    const seen = seenBy(game, player);
    const { war, phase, turns } = seen;
    if (phase === 'build' && !fast && !wished && considered.current.get(player) !== turns) {
      considered.current.set(player, turns);
      const deal = Math.random() < ASKING ? proposal(seen) : null;
      if (deal && !isPlayedByComputer(deal.with)) {
        propose(player, deal);
        return;
      }
    }
    if (
      war &&
      phase === 'levy' &&
      !wished &&
      war.round >= (offered.current.get(player) ?? -PATIENCE) + PATIENCE
    ) {
      const truce = truceToOffer(seen);
      if (truce && !isPlayedByComputer(truce.with)) {
        offered.current.set(player, war.round);
        propose(player, truce);
        return;
      }
    }
    const action = choose(seen);
    if (action) move(player, action);
  }
  function paceOf(player: number): number {
    const { phase } = seenBy(game, player);
    if (fast) return PACE.fast;
    // A battle takes longer to watch than a tile takes to lay.
    if (phase === 'attack' || phase === 'occupy' || phase === 'raid') return PACE.war;
    return phase === 'explore' ? PACE.reveal : PACE.calm;
  }
  usePace(bots, paceOf, moveBot);

  const aside = score === rules ? undefined : rules ? 'right' : 'left';
  /** Who the banner is about, the one on show first. */
  const shown = game.outcome
    ? [game.outcome.winner]
    : game.phase === 'raid'
      ? [null]
      : [turn, ...playing.filter((player) => player !== turn)];
  const next = upcoming(game);
  const latest = chronicle.at(-1);
  // Tiles that others lay in the meantime do not begin a step anew.
  const step = `${view.phase}-${turn}-${isTogether ? view.laid : game.tiles.length}`;
  const asking = online && {
    isComputer: isPlayedByComputer,
    ask: (action: ActionOf<'barter' | 'truce'>) => online.table.propose(signed(turn, action)),
    withdraw: online.table.withdraw,
  };
  const peace = usePeace({ game: view, act, step, asking });
  const war = useWar({ game: view, act, step, asking });
  const { panel, above, ends, onDraw, onRoll, spun, ...scene } = game.war ? war : peace;
  const isCutOff = online !== undefined && online.link !== 'open';
  const isWaiting =
    isBotsMove ||
    mustPass ||
    other !== null ||
    isCutOff ||
    throwing !== null ||
    stage !== 'playing';
  const absent = other === null || !online ? undefined : seatOf(game, online.seats, other);
  const doing = absent?.gone
    ? 'room.isAway'
    : game.phase === 'verdict'
      ? 'room.decides'
      : 'playing';
  const again = online ? online.table.host?.toLobby : onLeave;
  const name = format.list(playing.map(nameOf));
  const roll = throwing?.rolls[0];
  const isHandShown = !mustPass && !game.war && viewer !== undefined;
  const isBuilding = !isWaiting && (view.phase === 'build' || view.phase === 'last');
  const roller = chronicle.findLast(({ news }) => news.kind === 'rolled');
  const isRaid = game.phase === 'raid';

  return (
    <main
      className={styles.table}
      data-aside={aside}
      // Everyone, and the Grey.
      style={{ '--rows': game.players.length + 1 } as CSSProperties}
    >
      <h1 className={styles.unseen}>{tApps('pallas.name')}</h1>
      <LandMap
        game={view}
        news={news}
        moment={chronicle.length}
        isHidden={stage === 'opening'}
        {...(isWaiting ? { marks: [] } : scene)}
      />

      <Standings game={game} online={online} isNarrow={isNarrow} />
      {stage === 'opening' && <Opening game={game} onDone={() => setStage('arriving')} />}

      <header className={styles.banner}>
        {shown.map((player, index) => (
          <Fragment key={player}>
            <Playing
              name={nameOf(player)}
              patron={player === null ? 'grey' : patronOf(game, player)}
            />
            {index === 0 && (shown.length === 1 || turn === viewer) && (
              <strong>{isOver ? t('gameOver') : nameOf(player)}</strong>
            )}
          </Fragment>
        ))}
        {next.length > 0 && (
          <ol className={styles.upcoming} aria-label={t('upcoming')}>
            {next.map((player, index) => (
              <Upcoming
                key={player}
                name={nameOf(player)}
                patron={patronOf(game, player)}
                above={next.length - index}
              />
            ))}
          </ol>
        )}
      </header>

      {onRoll && !isWaiting && <WaitingDice label={t('roll')} onRoll={onRoll} />}
      {throwing && roll && (
        <ThrownDice
          key={`${chronicle.length} ${throwing.rolls.length}`}
          values={roll.dice}
          caption={roll.kind === 'held' && t('closing', { land: t(`lands.${roll.land}`) })}
          result={
            roll.kind === 'held' &&
            `${roll.dice[0] + roll.dice[1]} → ${numberName(roll.coin ? GOLDEN : roll.number)}`
          }
          coin={
            roll.kind === 'held' && roll.coin
              ? { side: roll.coin, result: numberName(roll.number) }
              : null
          }
          onDone={() => land(throwing)}
        />
      )}

      <div className={styles.foot}>
        {!game.war && roller?.news.kind === 'rolled' && (
          <Rolled key={roller.id} game={game} player={roller.news.player} />
        )}
        {!game.war && (
          <Pile
            left={game.deck.length}
            player={turn}
            drawn={view.drawn}
            spun={isWaiting ? 0 : (spun ?? 0)}
            mode={game.mode}
            onDraw={isWaiting ? null : (onDraw ?? null)}
          />
        )}
        <div className={styles.dock} data-own={playing.includes(turn) && turn === viewer}>
          {/* On chaos tiles too much happens to follow it here. The chronicle still has it all. */}
          <div className={game.mode === 'chaos' ? styles.unseen : styles.latestNews}>
            <p role="status">
              {latest && game.phase !== 'verdict' && (
                <span key={latest.id}>{tell(latest.news)}</span>
              )}
            </p>
          </div>
          {isCutOff && <StatusMessage tone="danger">{tRooms('lost')}</StatusMessage>}
          {!(online?.kept ?? kept) && <StatusMessage tone="danger">{t('notKept')}</StatusMessage>}
          {asked && online ? (
            <Offer
              key={asked.id}
              game={seenBy(game, asked.by)}
              offer={asked.action}
              onAnswer={(isAgreed) => online.table.answer(asked.id, isAgreed)}
            />
          ) : wished ? (
            <Offer
              game={seenBy(game, wished.by)}
              offer={wished.action}
              onAnswer={(isAgreed) => {
                const { by, action } = wished;
                setWish(null);
                if (isAgreed) move(by, action);
                else if (action.type === 'barter') move(by, { ...action, type: 'refuse' });
              }}
            />
          ) : (
            !isWaiting && above && <div className={styles.above}>{above}</div>
          )}
          {isHandShown && <HandView game={game} player={viewer} />}
          <div className={styles.line} data-hand={isHandShown} data-ends={!isWaiting && !!ends}>
            <section
              key={step}
              className={styles.actions}
              data-motion="shown"
              aria-label={t('actions')}
              inert={throwing !== null || stage !== 'playing'}
            >
              {isOver ? (
                <Verdict game={game} onAgain={again} />
              ) : mustPass ? (
                <>
                  <p>{t('pass', { name: nameOf(turn) })}</p>
                  <Button onClick={() => setSeated(turn)}>
                    {t('ready', { name: nameOf(turn) })}
                  </Button>
                </>
              ) : isBotsMove ? (
                <p>{isRaid ? t('ask.raid') : t('playing', { name, count: playing.length })}</p>
              ) : other !== null ? (
                <>
                  <p>
                    {t(
                      doing,
                      doing === 'playing'
                        ? { name, count: playing.length }
                        : { name: nameOf(other) },
                    )}
                  </p>
                  {absent?.gone && online?.table.host && (
                    <Button
                      variant="quiet"
                      onClick={() => online.table.host?.standIn(online.seats.indexOf(absent))}
                    >
                      {t('room.standIn')}
                    </Button>
                  )}
                </>
              ) : (
                stage === 'playing' && panel
              )}
            </section>
            {!isWaiting && ends}
            {isHandShown && (
              <>
                <TurnButtons
                  game={view}
                  player={viewer}
                  isActive={isBuilding}
                  pursuit={peace.pursuit}
                  onPursue={peace.pursue}
                  onEnd={() => act({ type: 'end' })}
                />
                <Hoplites
                  game={view}
                  player={viewer}
                  onRecruit={isBuilding ? () => act({ type: 'recruit' }) : null}
                />
              </>
            )}
          </div>
        </div>
      </div>

      <Drawer
        side={isNarrow ? 'right' : 'left'}
        title={t('score')}
        icon={<NikeIcon size={30} colored />}
        open={score}
        onToggle={() => {
          setScore(!score);
          if (isNarrow) setRules(false);
        }}
      >
        <Score game={game} gains={gains} />
        <Disclosure title={t('chronicle')}>
          <ol className={styles.chronicle}>
            {chronicle
              .slice(-SHOWN_NEWS)
              .reverse()
              .map(({ id, news }) => (
                <li key={id}>{tell(news)}</li>
              ))}
          </ol>
        </Disclosure>
        {!online && people.length < game.players.length && (
          <Checkbox label={t('fast')} checked={fast} onChange={setFast} />
        )}
        <div className={styles.row}>
          {again &&
            (isOver ? (
              <Button onClick={again}>{t('newGame')}</Button>
            ) : (
              <ConfirmButton
                label={t('newGame')}
                question={online ? tRooms('endGameSure') : t('newGameSure')}
                cancel={t('keepPlaying')}
                onConfirm={again}
              />
            ))}
          {online && (
            <ConfirmButton
              label={tRooms(online.table.host ? 'closeRoom' : 'leave')}
              question={tRooms(online.table.host ? 'closeRoomSure' : 'leaveSure')}
              cancel={tRooms('stay')}
              onConfirm={onLeave}
            />
          )}
        </div>
      </Drawer>
      <Drawer
        side="right"
        title={t('rules')}
        icon={<QuestionIcon size={30} colored />}
        open={rules}
        onToggle={() => {
          setRules(!rules);
          if (isNarrow) setScore(false);
        }}
      >
        <Rules atWar={game.war !== null} />
      </Drawer>
      <Console
        commands={skipCommands(() => {
          if (isAtWar(game) || isOver || (online && !online.table.host)) return false;
          const [first, ...rest] = skipPeace(game);
          if (first) move(game.turn, first, ...rest);
          return true;
        })}
      />
    </main>
  );
}

/** Someone whose turn it is, and the Grey or a winner. */
function Playing({ name, patron }: { name: string; patron: Patron | 'grey' }) {
  const { handlers, tip } = useTip(name);
  return (
    <span className={styles.playing} {...handlers}>
      <Crest patron={patron} />
      <span className={styles.unseen}>{name}</span>
      {tip}
    </span>
  );
}

/** Someone whose turn is still to come, lying under whoever is before them. */
function Upcoming({ name, patron, above }: { name: string; patron: Patron; above: number }) {
  const { handlers, tip } = useTip(name);
  return (
    <li style={{ zIndex: above }} {...handlers}>
      <Crest patron={patron} size={16} />
      <span className={styles.unseen}>{name}</span>
      {tip}
    </li>
  );
}
