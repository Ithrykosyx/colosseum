import { useMemo, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { useTip } from '@colosseum/ui/hooks/useTip';
import { CheckIcon, EqualsIcon, LockIcon, RotateIcon } from '@colosseum/ui/icons/icons';
import { GOOD_ICONS, HopliteIcon, PIECE_ICONS, RULE_ICONS } from '@colosseum/ui/icons/pallasIcons';
import { areaOf, boardOf, edgesAt, tileOf, turned, type Region } from '@/pallas/engine/board';
import { hexKey, wrap } from '@/pallas/engine/hex';
import { groupOf, groupsOf, turnsIn } from '@/pallas/engine/turns';
import {
  canRecruit,
  claims,
  countOf,
  hoplitesLeft,
  canDeal,
  hoplitesOf,
  isIdleRoad,
  lakesAfter,
  outlookOf,
  priceOf,
  settleSites,
  sitesFor,
  spotsOf,
  stakes,
  timesPrice,
  tradesToArm,
  type Outlook,
} from '@/pallas/engine/peace';
import {
  EMPTY_HAND,
  LIMITS,
  mustered,
  patronOf,
  POINTS,
  type PRICES,
  recruitPrice,
  total,
  type Action,
  type ActionOf,
  type Building,
  type Game,
  type Hand,
} from '@/pallas/engine/state';
import { GOODS, isWalled, YIELD, type Good } from '@/pallas/engine/tiles';
import type { Mark, Scene } from '@/pallas/LandMap';
import { numberName, useGoods, useNames } from '@/pallas/news';
import styles from '@/pallas/Pallas.module.css';
import { LandIcon } from '@/pallas/TileArt';
import { Trade } from '@/pallas/Trade';
import { useFresh } from '@/pallas/useFresh';

/** How others are asked for something when each of them is on a device of their own. */
export interface Asking {
  isComputer: (player: number) => boolean;
  /** Says what they answered, or null if nothing came of it. */
  ask: (offer: ActionOf<'barter' | 'truce'>) => Promise<boolean | null>;
  withdraw: () => void;
}
export interface DockProps {
  /** Left out when everyone is around one device. */
  asking?: Asking | undefined;
  game: Game;
  act: (...actions: Action[]) => void;
  step: string;
}
export interface Dock extends Scene {
  panel: ReactNode;
  /** What needs more room. It stands over everything else, which stays where it is. */
  above?: ReactNode;
  /** What ends a turn or the war. It never moves, whatever else there is to do. */
  ends?: ReactNode;
  /** Set when the next thing to do is to take a tile from the pile. */
  onDraw?: () => void;
  /** Set when the turn begins with the dice. */
  onRoll?: () => void;
  /** How many sides the drawn tile has been turned, all in all. */
  spun?: number;
}
/** Where a tile is being tried, and which way around. */
interface Spin {
  key: string;
  turn: number;
  spun: number;
}

/** What someone is choosing a place for, or has opened. */
export type Pursuit = Building | 'trade' | null;

/** A good that a place gives, on which number, and how many times over. */
interface Source {
  good: Good;
  number: number;
  count: number;
}
/** The best that laying a tile somewhere can do, whichever way it is turned. */
function brightest(outlooks: readonly Outlook[]): Outlook | undefined {
  const find = (tone: Outlook['tone']) => outlooks.find((each) => each.tone === tone);
  return find('mine') ?? find('nobody') ?? find('theirs');
}

const BUILDINGS = ['road', 'town', 'city'] as const satisfies readonly Building[];

/** What a person can do in the first half: the marks on the map, and what stands below it. */
export function usePeace({ game, act, step, asking }: DockProps): Dock & {
  pursuit: Pursuit;
  pursue: (pursuit: Pursuit) => void;
} {
  const t = useTranslations('pallas');
  const format = useFormatter();
  const nameOf = useNames(game);
  const board = boardOf(game.tiles);
  const [corner, setCorner] = useFresh<string | null>(step, null);
  const [spot, setSpot] = useFresh<Spin | null>(step, null);
  const [mode, setMode] = useFresh<Pursuit>(step, null);
  const player = game.players[game.turn];

  // Weighing every way to lay a tile takes a while, so it is done once for each that is drawn.
  const ways = useMemo(() => {
    if (game.phase !== 'explore' || game.players[game.turn]?.bot) return null;
    return spotsOf(game).map(({ place, turns }) => ({
      place,
      turns,
      outlooks: turns.map((turn) => outlookOf(game, place, turn)),
    }));
  }, [game]);
  const lakes = useMemo(() => {
    const tried = ways?.find(({ place }) => hexKey(place) === spot?.key);
    return tried && spot ? lakesAfter(game, tried.place, spot.turn) : [];
  }, [game, ways, spot]);
  const pursuit = { pursuit: mode, pursue: setMode };

  /** The same good on the same number is told once. */
  const gather = (each: readonly { good: Good; tile: number }[]): Source[] =>
    each.reduce<Source[]>((sources, { good, tile }) => {
      const number = game.tiles[tile]?.number;
      if (number === null || number === undefined) return sources;
      const known = sources.find((source) => source.good === good && source.number === number);
      if (known) known.count++;
      else sources.push({ good, number, count: 1 });
      return sources;
    }, []);
  const fromCorner = (key: string) =>
    gather(
      board.around(key).map((area) => ({
        good: YIELD[board.region(area).land],
        tile: tileOf(area),
      })),
    );
  /** Travellers pay once for each tile, so another road beside it brings nothing more. */
  const fromEdge = (key: string) => {
    const paid = new Set(
      Object.keys(game.roads)
        .filter((edge) => game.roads[edge] === game.turn)
        .flatMap((edge) => board.beside(edge).map(tileOf)),
    );
    const tiles = [...new Set(board.beside(key).map(tileOf))].filter((tile) => !paid.has(tile));
    return gather(tiles.map((tile) => ({ good: 'gold', tile })));
  };
  /** What a place would bring, in pictures for a tip and in words for whoever cannot see one. */
  const worth = (sources: readonly Source[]) => ({
    label:
      sources.length === 0
        ? t('noYield')
        : format.list(
            sources.map(({ good, number, count }) =>
              t('goodAt', { count, good: t(`goodNames.${good}`), number: numberName(number) }),
            ),
          ),
    tip: sources.length > 0 ? <Sources of={sources} /> : undefined,
  });
  const roadMark = (key: string, onPick: () => void): Mark => ({
    ...worth(fromEdge(key)),
    kind: 'edge',
    id: key,
    key,
    builds: 'road',
    onPick,
  });

  /** What claiming some land would bring. */
  const aboutLand = ({ land, tiles }: Region) => ({
    label: t('claimLand', { land: t(`lands.${land}`), count: tiles.length }),
    help: t(isWalled(land) ? 'help.walled' : 'help.field', {
      ...POINTS,
      points: tiles.length * POINTS.walledTile,
      good: t(`goods.${YIELD[land]}`),
    }),
    icon: <LandIcon land={land} />,
  });

  if (game.phase === 'settle') {
    const marks: Mark[] = corner
      ? edgesAt(corner)
          .filter((edge) => board.beside(edge).length > 0 && game.roads[edge] === undefined)
          .map((edge) => roadMark(edge, () => act({ type: 'settle', corner, edge })))
      : settleSites(game).map((key) => ({
          ...worth(fromCorner(key)),
          kind: 'corner',
          id: key,
          key,
          builds: 'town',
          onPick: () => setCorner(key),
        }));
    return {
      ...pursuit,
      marks,
      planned: corner ? [{ building: 'town', key: corner }] : [],
      panel: (
        <>
          <p>{corner ? t('ask.firstRoad') : t('ask.settle')}</p>
          {corner && (
            <Button variant="quiet" onClick={() => setCorner(null)}>
              {t('back')}
            </Button>
          )}
        </>
      ),
    };
  }

  if (game.phase === 'stake') {
    const options = stakes(game).map((region) => ({
      ...aboutLand(region),
      region: region.id,
      onPick: () => act({ type: 'stake', region: region.id }),
    }));
    return {
      ...pursuit,
      marks: options.map(({ region, label, help, onPick }) => ({
        label,
        help,
        onPick,
        kind: 'area',
        id: `stake-${region}`,
        tile: tileOf(region),
        side: region % 6,
      })),
      panel: (
        <>
          <p>{t('ask.stake')}</p>
          {options.map(({ region, label, help, icon, onPick }) => (
            <Button key={region} variant="quiet" icon={icon} help={help} onClick={onPick}>
              {label}
            </Button>
          ))}
        </>
      ),
    };
  }

  if (game.phase === 'roll') {
    const onRoll = () => act({ type: 'roll' });
    return {
      ...pursuit,
      marks: [],
      onRoll,
      panel: (
        <Button icon={<RULE_ICONS.dice colored />} onClick={onRoll}>
          {t('roll')}
        </Button>
      ),
    };
  }

  if (game.phase === 'draw') {
    return {
      ...pursuit,
      marks: [],
      panel: <p>{t('ask.draw')}</p>,
      onDraw: () => act({ type: 'draw' }),
    };
  }

  if (game.phase === 'explore' && game.drawn && ways) {
    const { drawn } = game;
    const tried = ways.find(({ place }) => hexKey(place) === spot?.key);
    const rotated = (turns: readonly number[], now: Spin): Spin => {
      const turn = turns[(turns.indexOf(now.turn) + 1) % turns.length] ?? 0;
      // Always onward, and never back the long way around.
      return { ...now, turn, spun: now.spun + wrap(turn - now.turn) };
    };
    const rotate =
      tried && spot && tried.turns.length > 1
        ? { label: t('rotate'), onPick: () => setSpot(rotated(tried.turns, spot)) }
        : null;
    const confirm = tried &&
      spot && {
        label: t('lay'),
        onPick: () => act({ type: 'lay', place: tried.place, turn: spot.turn }),
      };
    const about = (outlook: Outlook | undefined, place: (typeof ways)[number]['place']) => {
      const { tone, leads, region } = outlook ?? { tone: 'nobody', leads: [], region: null };
      const land = region ? t(`lands.${region.land}`) : '';
      return {
        tone,
        leads: leads.map((each) => patronOf(game, each)),
        label:
          tone === 'nobody'
            ? t('spots.nobody', { count: board.crowd(place) })
            : t(`spots.${tone}`, { land, names: format.list(leads.map(nameOf)) }),
        help: tone === 'theirs' ? t('help.theirs') : undefined,
      };
    };
    return {
      ...pursuit,
      marks: ways.map(({ place, turns, outlooks }) => {
        const key = hexKey(place);
        const isTried = spot?.key === key;
        const now = isTried ? outlooks[turns.indexOf(spot.turn)] : brightest(outlooks);
        return {
          ...about(now, place),
          kind: 'tile',
          id: key,
          hex: place,
          chosen: isTried,
          onPick: () => {
            if (spot && isTried) setSpot(rotated(turns, spot));
            else {
              const now = spot ?? { key, turn: 0, spun: 0 };
              // It stays as it was turned, if it fits like that.
              const next = turns.includes(now.turn) ? now : rotated(turns, now);
              setSpot({ ...next, key });
            }
          },
        };
      }),
      ghost:
        tried && spot && confirm
          ? { place: tried.place, lands: turned(drawn, spot.turn), lakes, rotate, confirm }
          : null,
      spun: spot?.spun ?? 0,
      panel: (
        <>
          <p>
            {t(tried ? (rotate ? 'ask.turn' : 'ask.onlyWay') : 'ask.explore')}
            {drawn.temple && (
              <strong> {t('templeOf', { god: t(`gods.${drawn.temple}.name`) })}</strong>
            )}
            {tried && lakes.length > 0 && (
              <strong> {t('ask.lakes', { count: lakes.length })}</strong>
            )}
          </p>
          {rotate && (
            <Button variant="quiet" icon={<RotateIcon />} onClick={rotate.onPick}>
              {rotate.label}
            </Button>
          )}
          {confirm && (
            <Button icon={<CheckIcon />} onClick={confirm.onPick}>
              {confirm.label}
            </Button>
          )}
        </>
      ),
    };
  }

  if (game.phase === 'claim') {
    const last = game.laid ?? 0;
    const options = claims(game).map((side) => {
      const about =
        side === 'temple'
          ? {
              label: t('claimTemple'),
              help: t('help.temple', POINTS),
              icon: <RULE_ICONS.temple colored />,
            }
          : aboutLand(board.region(areaOf(last, side)));
      return {
        ...about,
        side,
        onPick: () => act({ type: 'claim', side }),
      };
    });
    return {
      ...pursuit,
      marks: options.map(({ side, label, help, onPick }) => ({
        label,
        help,
        onPick,
        kind: 'area',
        id: `claim-${side}`,
        tile: last,
        side: side === 'temple' ? null : side,
      })),
      panel: (
        <>
          <p>{t('ask.claim')}</p>
          {options.map(({ side, label, help, icon, onPick }) => (
            <Button key={side} variant="quiet" icon={icon} help={help} onClick={onPick}>
              {label}
            </Button>
          ))}
          <Button
            variant="quiet"
            help={t('help.nobody', { all: hoplitesOf(game, game.turn) })}
            onClick={() => act({ type: 'claim', side: null })}
          >
            {t('claimNothing')}
          </Button>
        </>
      ),
    };
  }

  if ((game.phase !== 'build' && game.phase !== 'last') || !player) {
    return { ...pursuit, marks: [], panel: null };
  }

  const building = BUILDINGS.find((each) => each === mode);
  const sites = building ? sitesFor(game, game.turn, building) : [];
  const marks = sites.map((key): Mark => {
    const onPick = () => building && act(buildAt(building, key));
    if (building === 'road' || !building) {
      const mark = roadMark(key, onPick);
      return isIdleRoad(game, game.turn, key)
        ? { ...mark, tone: 'theirs' as const, help: t('idleRoad') }
        : mark;
    }
    return {
      ...worth(fromCorner(key)),
      kind: 'corner',
      id: key,
      key,
      builds: building,
      onPick,
    };
  });
  const back = () => setMode(null);
  const { armed } = player;
  return {
    ...pursuit,
    marks,
    above:
      mode === 'trade' ? (
        <Trade game={game} act={act} asking={asking} onBack={back} />
      ) : building && sites.length > 0 ? (
        <p>{t('ask.build')}</p>
      ) : (
        game.phase === 'last' && <p>{t('ask.last')}</p>
      ),
    panel: (
      <div className={styles.build}>
        {BUILDINGS.map((piece) => (
          <PieceButton
            key={piece}
            piece={piece}
            game={game}
            isPossible={sitesFor(game, game.turn, piece).length > 0}
            isChosen={mode === piece}
            onClick={() => setMode(mode === piece ? null : piece)}
          />
        ))}
        <PieceButton
          piece="arms"
          game={game}
          isPossible={tradesToArm(game, game.turn) !== null}
          note={
            armed.length > 0
              ? t('armedWorth', { count: armed.length, worth: mustered(armed) })
              : undefined
          }
          onClick={() => act({ type: 'arm' })}
        />
      </div>
    ),
  };
}

const buildAt = (building: Building, key: string): Action =>
  building === 'road' ? { type: 'road', edge: key } : { type: building, corner: key };

function Sources({ of }: { of: readonly Source[] }) {
  return (
    <span className={styles.sources}>
      {of.map(({ good, number, count }) => {
        const Icon = GOOD_ICONS[good];
        return (
          <span key={`${good}${number}`}>
            <Icon size={20} colored />
            {numberName(number)}
            {count > 1 && <small>×{count}</small>}
          </span>
        );
      })}
    </span>
  );
}

interface PriceProps {
  of: Hand;
  hand: Hand;
  isCounted?: boolean;
}
/** What something costs. What is already at hand is in color, and the rest are only outlines. */
function Price({ of, hand, isCounted = false }: PriceProps) {
  const t = useTranslations('pallas');
  const goods = useGoods();
  const missing = GOODS.reduce<Hand>(
    (lacking, good) => ({ ...lacking, [good]: Math.max(of[good] - hand[good], 0) }),
    EMPTY_HAND,
  );
  const words = [goods(of), total(missing) > 0 && t('missing', { goods: goods(missing) })];
  return (
    <span
      className={styles.price}
      data-counted={isCounted}
      role="img"
      aria-label={words.filter(Boolean).join('. ')}
    >
      {GOODS.flatMap((good) => {
        const Icon = GOOD_ICONS[good];
        if (isCounted) {
          if (of[good] === 0) return [];
          return (
            <span key={good} data-held={missing[good] === 0}>
              <Icon size={15} colored={missing[good] === 0} />
              {of[good]}
            </span>
          );
        }
        return Array.from({ length: of[good] }, (_, index) => (
          <span key={`${good}${index}`} data-held={index < hand[good]}>
            <Icon size={16} colored={index < hand[good]} />
          </span>
        ));
      })}
    </span>
  );
}

interface PieceButtonProps {
  piece: keyof typeof PRICES;
  game: Game;
  isPossible: boolean;
  /** Left out for what is had at once, without choosing a place. */
  isChosen?: boolean;
  /** Said along with how many there are. */
  note?: string;
  onClick: () => void;
}
function PieceButton(props: PieceButtonProps) {
  const { piece, game, isPossible, isChosen, note, onClick } = props;
  const t = useTranslations('pallas');
  const help = t(`help.${piece}`, POINTS);
  const times = timesPrice(game, game.turn, piece);
  const [count, limit] = [countOf(game, game.turn, piece), LIMITS[piece]];
  const title = [t(times > 1 ? 'beyondLimit' : 'withinLimit', { count, limit, times }), note];
  const { handlers, tip } = useTip(title.filter(Boolean).join(' '), help);
  const Icon = PIECE_ICONS[piece];
  return (
    <>
      <button
        type="button"
        disabled={!isPossible}
        aria-pressed={isChosen === undefined ? undefined : isChosen && isPossible}
        onClick={onClick}
        {...handlers}
      >
        <Icon size={24} colored={isPossible} />
        <span>{t(`pieces.${piece}`)}</span>
        <small key={count} aria-hidden="true">
          {count}/{limit}
          {times > 1 && ` ×${times}`}
        </small>
        <Price
          of={priceOf(game, game.turn, piece)}
          hand={game.players[game.turn]?.hand ?? EMPTY_HAND}
          isCounted={times > 1}
        />
      </button>
      {tip}
    </>
  );
}

interface TurnButtonsProps {
  game: Game;
  /** Whoever is looking. */
  player: number;
  /** Whether it is for them to build now. */
  isActive: boolean;
  pursuit: Pursuit;
  onPursue: (pursuit: Pursuit) => void;
  onEnd: () => void;
}
/** Always there and always in the same places, so that nobody ends a turn by mistake. */
export function TurnButtons(props: TurnButtonsProps) {
  const { game, player, isActive, pursuit, onPursue, onEnd } = props;
  const t = useTranslations('pallas');
  const [groups, at] = [groupsOf(game), groupOf(game, player)];
  /** Turns that have ended before the second one of this player, whose lock breaks as it begins. */
  const second = game.players.length + groups.slice(0, at).flat().length;
  const isSecond = game.turns >= second && game.turns < second + (groups[at]?.length ?? 0);
  const isBreaking = isSecond && isActive;
  const isWaiting = isSecond && !isActive && turnsIn(game).includes(player);
  const isLocked = game.turns < second || isWaiting;
  return (
    <div className={styles.slots}>
      <Button
        variant="quiet"
        icon={
          <span className={styles.lockable} data-locked={isLocked} data-breaking={isBreaking}>
            <RULE_ICONS.scales colored={isActive && !isLocked} />
            {(isLocked || isBreaking) && (
              // Two halves, which fall apart.
              <span aria-hidden="true">
                <LockIcon />
                <LockIcon />
              </span>
            )}
          </span>
        }
        help={t(isLocked ? 'help.tradeLocked' : canDeal(game) ? 'help.trade' : 'help.market')}
        disabled={!isActive || isLocked}
        aria-pressed={pursuit === 'trade'}
        onClick={() => onPursue(pursuit === 'trade' ? null : 'trade')}
      >
        {t('trade')}
      </Button>
      <Button
        icon={<RULE_ICONS.hourglass colored={isActive} />}
        disabled={!isActive}
        onClick={onEnd}
      >
        {t('endTurn')}
      </Button>
      <span className={styles.unseen} role="status">
        {isBreaking && t('tradeOpen')}
      </span>
    </div>
  );
}

interface HoplitesProps {
  game: Game;
  player: number;
  /** Null when it is not the time for it. */
  onRecruit: (() => void) | null;
}
/** Those still at hand stand in color, and those out on the land are only outlines. */
export function Hoplites({ game, player, onRecruit }: HoplitesProps) {
  const t = useTranslations('pallas');
  const count = hoplitesLeft(game, player);
  const all = hoplitesOf(game, player);
  const label = t('hoplitesOf', { count, all });
  const { handlers, tip } = useTip(label, t('help.nobody', { all }));
  const more = useTip(t('recruit'), t('help.hoplite'));
  const price = recruitPrice(game, player);
  return (
    <div className={styles.garrison}>
      <span className={styles.hoplites} role="img" aria-label={label} {...handlers}>
        {Array.from({ length: all }, (_, index) => (
          <span key={index} data-away={index >= count}>
            <HopliteIcon size={22} colored={index < count} />
          </span>
        ))}
        {tip}
      </span>
      {price && (
        <button
          type="button"
          disabled={!onRecruit || !canRecruit(game, player)}
          onClick={() => onRecruit?.()}
          {...more.handlers}
        >
          <span className={styles.unseen}>{t('recruit')}</span>
          <Price of={price} hand={game.players[player]?.hand ?? EMPTY_HAND} isCounted />
          <EqualsIcon size={14} />
          <HopliteIcon size={22} colored={onRecruit !== null && canRecruit(game, player)} />
        </button>
      )}
      {more.tip}
    </div>
  );
}

/** The cards of whoever is looking, and what a roll has just added to them. */
export function HandView({ game, player }: { game: Game; player: number }) {
  const t = useTranslations('pallas');
  const hand = game.players[player]?.hand;
  const gained = game.news.find((each) => each.kind === 'gained' && each.player === player);
  return (
    <ul className={styles.hand} aria-label={t('hand')}>
      {hand &&
        GOODS.map((good) => (
          <Card
            key={good}
            good={good}
            count={hand[good]}
            gained={gained?.kind === 'gained' ? gained.goods[good] : 0}
          />
        ))}
    </ul>
  );
}

function Card({ good, count, gained }: { good: Good; count: number; gained: number }) {
  const t = useTranslations('pallas');
  const { handlers, tip } = useTip(t(`goodNames.${good}`), t(`goodsHelp.${good}`));
  const Icon = GOOD_ICONS[good];
  return (
    <li data-none={count === 0} data-gained={gained > 0} {...handlers}>
      <Icon size={26} colored={count > 0} />
      <strong key={count}>{count}</strong>
      <span className={styles.unseen}>{t(`goods.${good}`)}</span>
      {gained > 0 && (
        <small className={styles.plus} aria-hidden="true">
          +{gained}
        </small>
      )}
      {tip}
    </li>
  );
}
