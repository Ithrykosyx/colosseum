import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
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
import { LandMap } from '@/pallas/LandMap';
import { numberName, useNames, useNews } from '@/pallas/news';
import styles from '@/pallas/Pallas.module.css';
import { Opening } from '@/pallas/Opening';
import { Pile } from '@/pallas/Pile';
import { Rules } from '@/pallas/Rules';
import type { Saved } from '@/pallas/save';
import { Score } from '@/pallas/Score';
import { Standings } from '@/pallas/Standings';
import { Rolled, ThrownDice, WaitingDice } from '@/pallas/ThrownDice';
import { Offer } from '@/pallas/Trade';
import { useGame } from '@/pallas/useGame';
import { isStill } from '@/pallas/useTally';
import { HandView, Hoplites, TurnButtons, usePeace } from '@/pallas/usePeace';
import { useWar, Verdict } from '@/pallas/useWar';

/** Milliseconds between the moves of a computer player. */
const PACE = { calm: 700, reveal: 1200, war: 1500, fast: 90 };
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

export function Table({ saved, onLeave }: { saved: Saved; onLeave: () => void }) {
  const t = useTranslations('pallas');
  const tApps = useTranslations('apps');
  const { game, news, chronicle, gains, kept, act } = useGame(saved);
  const tell = useNews(game);
  const nameOf = useNames(game);
  const [score, setScore] = useState(false);
  const [rules, setRules] = useState(false);
  /** Both drawers then come from the same side, and only one at a time. */
  const isNarrow = useMedia('(max-width: 40rem)');
  const [fast, setFast] = useState(false);
  const [seated, setSeated] = useState<number | null>(null);
  const [throwing, setThrowing] = useState<Throwing | null>(null);
  /** Nothing can be done until everyone has rolled for their turn and the land has come down. */
  const [stage, setStage] = useState<'opening' | 'arriving' | 'playing'>(
    saved.actions.length === 0 ? 'opening' : 'playing',
  );
  const [offer, setOffer] = useState<ActionOf<'barter' | 'truce'> | null>(null);
  /** The last turn in which a computer player made up its mind about asking for something. */
  const considered = useRef(-1);
  /** The round in which each computer player last offered a truce. */
  const offered = useRef(new Map<number, number>());

  const people = game.players.flatMap(({ bot }, player) => (bot ? [] : [player]));
  const mover = game.players[game.turn];
  const isOver = game.phase === 'over';
  const isBotsMove =
    !isOver &&
    (game.phase === 'raid' ||
      (game.phase === 'verdict' ? people.length === 0 : (mover?.bot ?? false)));
  const mustPass =
    people.length > 1 && !isBotsMove && SECRET.includes(game.phase) && seated !== game.turn;
  /** Whose hand is on show. */
  const viewer = people.length === 1 ? people[0] : mover?.bot ? undefined : game.turn;

  /** Looks ahead at what a move will roll, and plays it once those dice have landed. */
  function move(action: Action, ...more: Action[]) {
    const actions = [action, ...more];
    const ahead = fast || isStill() || more.length > 0 ? null : play(game, action);
    const rolls = ahead?.news.filter((each) => each.kind === 'rolled' || each.kind === 'held');
    if (rolls?.length) setThrowing({ rolls, actions });
    else commit(actions);
  }
  function land({ rolls, actions }: Throwing) {
    if (rolls.length > 1) setThrowing({ rolls: rolls.slice(1), actions });
    else commit(actions);
  }
  function commit(actions: readonly Action[]) {
    setThrowing(null);
    act(...actions);
  }

  useEffect(() => {
    if (stage !== 'arriving') return;
    const timer = setTimeout(() => setStage('playing'), isStill() ? 0 : ARRIVAL);
    return () => clearTimeout(timer);
  }, [stage]);

  const moveBot = useEffectEvent(() => {
    if (game.phase === 'build' && !fast && considered.current !== game.turns) {
      considered.current = game.turns;
      const wish = Math.random() < ASKING ? proposal(game) : null;
      if (wish) {
        setOffer(wish);
        return;
      }
    }
    const { war, phase, turn } = game;
    if (
      war &&
      phase === 'levy' &&
      war.round >= (offered.current.get(turn) ?? -PATIENCE) + PATIENCE
    ) {
      const wish = truceToOffer(game);
      if (wish) {
        offered.current.set(turn, war.round);
        setOffer(wish);
        return;
      }
    }
    const action = choose(game);
    if (action) move(action);
  });
  useEffect(() => {
    if (!isBotsMove || throwing || offer || stage !== 'playing') return;
    // A battle takes longer to watch than a tile takes to lay.
    const pace =
      game.phase === 'attack' || game.phase === 'occupy' || game.phase === 'raid'
        ? PACE.war
        : game.phase === 'explore'
          ? PACE.reveal
          : PACE.calm;
    const timer = setTimeout(moveBot, fast ? PACE.fast : pace);
    return () => clearTimeout(timer);
  }, [game, isBotsMove, fast, throwing, offer, stage]);

  const aside = score === rules ? undefined : rules ? 'right' : 'left';
  /** Who the banner is about. */
  const shown = game.outcome ? game.outcome.winner : game.phase === 'raid' ? null : game.turn;
  const next = upcoming(game);
  const latest = chronicle.at(-1);
  const step = `${game.phase}-${game.turn}-${game.tiles.length}`;
  const peace = usePeace({ game, act: move, step });
  const war = useWar({ game, act: move, step });
  const { panel, above, ends, onDraw, onRoll, spun, ...scene } = game.war ? war : peace;
  const isWaiting = isBotsMove || mustPass || throwing !== null || stage !== 'playing';
  const roll = throwing?.rolls[0];
  const isHandShown = !mustPass && !game.war && viewer !== undefined;
  const isBuilding = !isWaiting && (game.phase === 'build' || game.phase === 'last');
  const roller = chronicle.findLast(({ news }) => news.kind === 'rolled');
  const isRaid = game.phase === 'raid';

  return (
    <main className={styles.table} data-aside={aside}>
      <h1 className={styles.unseen}>{tApps('pallas.name')}</h1>
      <LandMap
        game={game}
        news={news}
        moment={chronicle.length}
        isHidden={stage === 'opening'}
        {...(isWaiting ? { marks: [] } : scene)}
      />

      <Standings game={game} />
      {stage === 'opening' && <Opening game={game} onDone={() => setStage('arriving')} />}

      <header className={styles.banner}>
        <Crest patron={shown === null ? 'grey' : patronOf(game, shown)} />
        <strong>{isOver ? t('gameOver') : nameOf(shown)}</strong>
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
            drawn={game.drawn}
            spun={isWaiting ? 0 : (spun ?? 0)}
            onDraw={isWaiting ? null : (onDraw ?? null)}
          />
        )}
        <div className={styles.dock}>
          <div className={styles.latestNews}>
            <p role="status">
              {latest && game.phase !== 'verdict' && (
                <span key={latest.id}>{tell(latest.news)}</span>
              )}
            </p>
          </div>
          {!kept && <StatusMessage tone="danger">{t('notKept')}</StatusMessage>}
          {offer ? (
            <Offer
              game={game}
              offer={offer}
              onAnswer={(isAgreed) => {
                setOffer(null);
                if (isAgreed) commit([offer]);
                else if (offer.type === 'barter') commit([{ ...offer, type: 'refuse' }]);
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
                <Verdict game={game} onLeave={onLeave} />
              ) : mustPass ? (
                <>
                  <p>{t('pass', { name: nameOf(game.turn) })}</p>
                  <Button onClick={() => setSeated(game.turn)}>
                    {t('ready', { name: nameOf(game.turn) })}
                  </Button>
                </>
              ) : isBotsMove ? (
                <p>{isRaid ? t('ask.raid') : t('playing', { name: nameOf(game.turn) })}</p>
              ) : (
                stage === 'playing' && panel
              )}
            </section>
            {!isWaiting && ends}
            {isHandShown && (
              <>
                <TurnButtons
                  game={game}
                  player={viewer}
                  isActive={isBuilding}
                  pursuit={peace.pursuit}
                  onPursue={peace.pursue}
                  onEnd={() => move({ type: 'end' })}
                />
                <Hoplites
                  game={game}
                  player={viewer}
                  onRecruit={isBuilding ? () => move({ type: 'recruit' }) : null}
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
        {people.length < game.players.length && (
          <Checkbox label={t('fast')} checked={fast} onChange={setFast} />
        )}
        <div className={styles.row}>
          {isOver ? (
            <Button onClick={onLeave}>{t('newGame')}</Button>
          ) : (
            <ConfirmButton
              label={t('newGame')}
              question={t('newGameSure')}
              cancel={t('keepPlaying')}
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
          if (isAtWar(game) || isOver) return false;
          commit(skipPeace(game));
          return true;
        })}
      />
    </main>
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
