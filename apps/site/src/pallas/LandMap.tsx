import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Vector3 } from 'three';
import { useFormatter, useTranslations } from 'use-intl';
import { usePreferences } from '@colosseum/core/preferences';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { CheckIcon, RotateIcon, TurnLeftIcon, TurnRightIcon } from '@colosseum/ui/icons/icons';
import { useTip } from '@colosseum/ui/hooks/useTip';
import {
  ENDLESS,
  GOOD_ICONS,
  RULE_ICONS,
  Sign,
  type SignOf,
} from '@colosseum/ui/icons/pallasIcons';
import { areaOf, boardOf, endsOf, tileOf } from '@/pallas/engine/board';
import { centreOf, cornerPlace, edgePlace, hexAt, hexKey, type Hex } from '@/pallas/engine/hex';
import { leaders, yieldsOf, type Yield } from '@/pallas/engine/peace';
import {
  patronOf,
  type Building,
  type Game,
  type News,
  type Patron,
  type Zone,
} from '@/pallas/engine/state';
import { isLake, type Land } from '@/pallas/engine/tiles';
import { isCornered, waysFrom } from '@/pallas/engine/war';
import { gainsIn, numberName, oddsOf, useNames } from '@/pallas/news';
import styles from '@/pallas/Pallas.module.css';
import { alongWay, routesOf, SEA_LEVEL } from '@/pallas/scene/channels';
import { placesIn, spread, type Place } from '@/pallas/scene/labels';
import { arrowOf, borderOf, type Point } from '@/pallas/scene/orders';
import { Rig, ZOOM_STEP } from '@/pallas/scene/rig';
import { heartOf, homeOf, postOf, standingAt } from '@/pallas/scene/sites';
import { crownOf, looksIn } from '@/pallas/scene/settlements';
import { RELIEF, Stage, type Colors, type Plan, type Shown } from '@/pallas/scene/stage';
import { HEXAGON, point, scaled, SIZE } from '@/pallas/TileArt';
import { isStill } from '@/pallas/useTally';

interface Choice {
  label: string;
  /** Shown in place of the label to whoever can see it. */
  tip?: ReactNode;
  /** What choosing it would mean, for whoever stays on it for a moment. */
  help?: string;
  onPick: () => void;
}
/** A place that can be chosen. */
export type Mark = Choice & {
  id: string;
  chosen?: boolean;
  /** Good for whoever chooses it, good only for someone else, or neither. */
  tone?: 'mine' | 'theirs' | 'nobody';
  /** Who leads the land that it would add to. */
  leads?: readonly Patron[];
} &
  /** `builds` is shown there, as a thing that is not yet built, while it is pointed at. */
  (
    | { kind: 'corner'; key: string; builds: Exclude<Building, 'road'> }
    | { kind: 'edge'; key: string; builds: 'road' }
    | { kind: 'tile'; hex: Hex }
    /** `side` is an area of the tile, or its middle. */
    | { kind: 'area'; tile: number; side: number | null }
    | { kind: 'zone'; region: number; prey?: boolean }
  );

/** What is shown on the map only for as long as a choice is being made. */
export interface Scene {
  marks: readonly Mark[];
  /** A tile that is being tried somewhere, and what can be done with it. */
  ghost?: {
    place: Hex;
    lands: readonly Land[];
    /** The gaps that would become lakes if it were laid like that. */
    lakes: readonly Hex[];
    /** Null when it can lie in one way only. */
    rotate: Choice | null;
    confirm: Choice;
  } | null;
  /** What has been decided on, but is not yet built. */
  planned?: readonly Plan[];
  /** The zone that was chosen, whose ways across the sea are shown. */
  from?: number | null;
  orders?: Orders | null;
}
/** Where an army can be sent, by dragging it there or by choosing one zone after the other. */
export interface Orders {
  /** Zones whose army can go somewhere. */
  armies: readonly number[];
  /** Where the army that was chosen can go. */
  goals: readonly Goal[];
  /** Which of those was chosen. */
  to: number | null;
  onLift: (from: number) => void;
  onAim: (to: number) => void;
}
export interface Goal {
  region: number;
  /** How likely an attack there is to succeed, or null for a march. */
  chance: number | null;
}

/** Something on the ground, or standing above it and always facing the viewer. */
interface Spot {
  x: number;
  z: number;
  /** How high above the ground. Without it, the thing lies flat. */
  up?: number;
  /** Keeps its size however far away the land is. */
  steady?: boolean;
  /** Stays smaller than the town that it is on, however far away that is. */
  snug?: boolean;
  /** The sign of a zone, which `arrange` moves about on it so that none covers another. */
  zone?: number;
  /** Stands beyond its tile when that is too small on the screen to be seen under it. */
  clear?: boolean;
}

const TURN_STEP = Math.PI / 6;
/** Radians for each pixel dragged. */
const TURN_DRAG = 0.006;
/** A press that moves further than this was a drag, and chooses nothing. */
const DRAG = 6;
/** Signs stay readable however far away the land is, and never cover all of it. */
const SIGN_SIZE = { min: 0.62, max: 1.25 };
/** The same for the badge of a town, which leaves its houses to be seen. */
const SNUG_SIZE = { min: 0.35, max: 1.1, share: 0.013 };
/** Pixels from the middle of a tile to a corner, from which it can hold two buttons. */
const ROOMY = 60;
/** The room that the sign of a zone needs, in pixels. */
const SIGN = { height: 40, down: 3, around: 6 };
const LETTER = 11;
const BADGE = 10;
/** Milliseconds for a sign to get from one place to another. */
const SHIFT = 200;
/** How much the scale can change, as a logarithm, before signs look for other places. */
const RESETTLE = 0.2;
/** Milliseconds for which the window has to keep its size before the land is built anew. */
const CALM = 500;
/** Milliseconds for one sign to come down to its place, and between the first and the last. */
const LANDING = { each: 280, all: 700 };
/** From the middle of a closed region's number to its rim. */
const ESTATE = 14;

/** The same at both ends of a channel. */
const LETTERS = 'αβγδεζηθικλμνξοπρστυφχψω';
/** Room around the land, and more of it once ships sail there. */
const SHORE = { peace: 1, war: 1.9, letter: 0.35 };

/** An outline lies just above the ground. */
const LIFT = 0.1;

const flat = ({ x, y }: { x: number; y: number }): Spot => ({ x, z: y });

export function LandMap({
  game,
  news,
  moment,
  marks,
  ghost = null,
  planned = [],
  from = null,
  orders = null,
  isHidden = false,
}: Scene & {
  game: Game;
  /** Before the game has begun there is only the sea. */
  isHidden?: boolean;
  news: readonly News[];
  /** Another number for whatever happens next. */
  moment: number;
}) {
  const t = useTranslations('pallas');
  const { theme, vision } = usePreferences();
  const [rig] = useState(() => new Rig());
  const [stage, setStage] = useState<Stage | null>(null);
  const [failed, setFailed] = useState(false);
  const [pointedAt, setPointedAt] = useState<string | null>(null);
  const [sailing, setSailing] = useState<Shown['sailing']>(null);
  const field = useRef<HTMLDivElement>(null);
  const layer = useRef<SVGGElement>(null);
  /** One text, because the players are other objects after every move. */
  const patrons = game.players.map(({ patron }) => patron).join(' ');
  /** The zone that an army is being dragged over, for as long as it is. */
  const [dragged, setDragged] = useState<{ over: number | null } | null>(null);
  const outlines = useRef<SVGGElement>(null);
  const arrows = useRef<SVGGElement>(null);
  const route = useRef<Course>({ outlines: [], from: null, to: null, sea: null });
  const pointer = useRef<Point | null>(null);

  /** What the signs of zones have to know about each other, and where each is now. */
  const signs = useRef<Signs>({ zones: [], towns: [], letters: [] });
  const settled = useRef({ scale: 0, places: new Map<number, number>() });

  /** Brings everything that lies over the land to where the land now is. */
  const arrange = useCallback(() => {
    const { scale, places: before } = settled.current;
    // From much nearer or further away there is other room, so all of them are placed anew.
    const isSimilar = Math.abs(Math.log(rig.scale / scale)) < RESETTLE;
    const places = settle(rig, signs.current, isSimilar ? before : new Map());
    settled.current = { scale: isSimilar ? scale : rig.scale, places };
    drawBorders(rig, outlines.current, route.current);
    drawArrows(rig, arrows.current, route.current, pointer.current, (region) => {
      const sign = signs.current.zones.find((each) => each.region === region);
      const place = sign?.places[places.get(region) ?? 0];
      return place ? onScreen(rig, place) : null;
    });
    for (const each of layer.current?.children ?? []) {
      const { x, z, up, steady, snug, clear, zone } = (each as SVGGElement).dataset;
      const sign = zone && signs.current.zones.find(({ region }) => region === Number(zone));
      if (sign) {
        const [from, to] = [before, places].map((all) => sign.places[all.get(sign.region) ?? 0]);
        if (!to) continue;
        const { x: across, y: down } = onScreen(rig, to);
        each.setAttribute(
          'transform',
          `translate(${across.toFixed(1)} ${down.toFixed(1)}) scale(${fittingFor(rig).toFixed(3)})`,
        );
        if (from && from !== to && before.has(sign.region)) shift(each, rig, from, to);
        continue;
      }
      each.setAttribute(
        'transform',
        transformFor(rig, {
          x: Number(x),
          z: Number(z),
          up: up ? Number(up) : undefined,
          steady: steady === 'true',
          snug: snug === 'true',
          clear: clear === 'true',
        }),
      );
    }
  }, [rig]);

  const attach = useCallback(
    (element: HTMLDivElement) => {
      field.current = element;
      let made: Stage | null = null;
      try {
        made = new Stage(element, rig, colorsIn(element, patrons), arrange);
      } catch (error) {
        console.error('Pallas could not draw the land', error);
        setFailed(true);
      }
      let size = '';
      let waiting: ReturnType<typeof setTimeout> | undefined;
      const comeBack = () => {
        delete element.dataset.resizing;
        land(layer.current);
      };
      const observer = new ResizeObserver(() => {
        const now = `${element.clientWidth} ${element.clientHeight}`;
        if (size && size !== now) {
          element.dataset.resizing = 'true';
          made?.sink();
          clearTimeout(waiting);
          waiting = setTimeout(() => {
            waiting = setTimeout(comeBack, (made?.rebuild() ?? 0) * 1000);
          }, CALM);
        }
        size = now;
        const style = getComputedStyle(element);
        rig.resize(element, {
          top: parseFloat(style.paddingTop) || 0,
          right: parseFloat(style.paddingRight) || 0,
          bottom: parseFloat(style.paddingBottom) || 0,
          left: parseFloat(style.paddingLeft) || 0,
        });
        made?.resize(element.clientWidth, element.clientHeight);
        if (made) return;
        rig.update(0, true);
        arrange();
      });
      observer.observe(element);
      setStage(made);
      return () => {
        observer.disconnect();
        clearTimeout(waiting);
        delete element.dataset.resizing;
        made?.dispose();
      };
    },
    [rig, arrange, patrons],
  );

  useEffect(() => {
    if (field.current) stage?.setColors(colorsIn(field.current, patrons));
  }, [stage, theme, vision, patrons]);

  const board = boardOf(game.tiles);
  useEffect(() => {
    // Room for the next tile, until there is none.
    const places = [...game.tiles, ...(game.war ? [] : board.frontier())].map(centreOf);
    const [xs, zs] = [places.map(({ x }) => x), places.map(({ y }) => y)];
    const shore = game.war ? SHORE.war : SHORE.peace;
    const letters = game.war ? harborsOf(game) : [];
    const [across, along] = [letters.map(({ x }) => x), letters.map(({ z }) => z)];
    rig.frame({
      left: Math.min(Math.min(...xs) - shore, ...across.map((x) => x - SHORE.letter)),
      right: Math.max(Math.max(...xs) + shore, ...across.map((x) => x + SHORE.letter)),
      top: Math.min(Math.min(...zs) - shore, ...along.map((z) => z - SHORE.letter)),
      bottom: Math.max(Math.max(...zs) + shore, ...along.map((z) => z + SHORE.letter)),
    });
  }, [rig, board, game]);

  const plans = [
    ...planned,
    ...marks.flatMap((mark): Plan[] =>
      'builds' in mark && mark.id === pointedAt ? [{ building: mark.builds, key: mark.key }] : [],
    ),
  ];
  const plansKey = plans.map(({ building, key }) => `${building} ${key}`).join();
  const showGame = useEffectEvent((on: Stage) =>
    on.show({ game, news, ghost, plans, from, sailing }),
  );
  const ghostKey = ghost && `${hexKey(ghost.place)} ${ghost.lands.join()}`;
  useEffect(() => {
    if (stage && !isHidden) showGame(stage);
  }, [stage, isHidden, game, ghostKey, plansKey, from, sailing]);
  const isAtWar = game.war !== null && game.outcome?.reason !== 'peace';
  const pointed = orders?.goals.find(({ region }) => `zone-${region}` === pointedAt)?.region;
  const aimedAt = dragged ? dragged.over : (orders?.to ?? pointed ?? null);
  const goal = orders?.goals.find(({ region }) => region === aimedAt);
  const course = from !== null && orders ? courseOf(game, from, goal?.region ?? null) : null;
  // What was just added has no place yet.
  useEffect(() => {
    route.current = course ?? { outlines: [], from: null, to: null, sea: null };
    signs.current = isAtWar ? signsOf(game) : { zones: [], towns: [], letters: [] };
    if (failed) rig.update(0, true);
    arrange();
  });

  /** The zone of the sign that was hit, or else of the land at that point of the page. */
  function zoneAt(hit: EventTarget | null, clientX: number, clientY: number): number | null {
    const sign = hit instanceof Element ? hit.closest<SVGElement>('[data-zone]') : null;
    if (sign) return Number(sign.dataset.zone);
    const ground = rig.ground(clientX, clientY, 0.08);
    if (!ground) return null;
    const { hex, side } = hexAt({ x: ground.x, y: ground.z });
    const tile = board.at.get(hexKey(hex));
    if (tile === undefined || isLake(game.tiles[tile] ?? { lands: [] })) return null;
    return board.province(areaOf(tile, side)).id;
  }
  /** Anywhere on a zone will do, and not only its sign. */
  function pickZone(event: { clientX: number; clientY: number; target: EventTarget }) {
    const isOnMark = event.target instanceof Element && event.target.closest('[role=button]');
    if (isOnMark || !game.war) return;
    const zone = zoneAt(event.target, event.clientX, event.clientY);
    marks.find((mark) => mark.kind === 'zone' && mark.region === zone)?.onPick();
  }
  const { frame, handlers } = usePanning(rig, game.war !== null, {
    /** By its sign, or by any of its land once it was chosen. The rest of the land moves the map. */
    canLift({ clientX, clientY, target }) {
      if (!orders) return null;
      const isOnMark = target instanceof Element && target.closest('[data-zone]') !== null;
      const zone = zoneAt(target, clientX, clientY);
      const isArmy = zone !== null && orders.armies.includes(zone);
      return isArmy && (isOnMark || zone === from) ? zone : null;
    },
    onLift(zone) {
      orders?.onLift(zone);
      setDragged({ over: null });
    },
    onDrag({ clientX, clientY }) {
      const { left = 0, top = 0 } = field.current?.getBoundingClientRect() ?? {};
      pointer.current = { x: clientX - left, y: clientY - top };
      // The pointer is captured, so its events no longer say what is under it.
      const over = zoneAt(document.elementFromPoint(clientX, clientY), clientX, clientY);
      setDragged((now) => (now?.over === over ? now : { over }));
      arrange();
    },
    onDrop(isDone) {
      if (isDone && goal) orders?.onAim(goal.region);
      pointer.current = null;
      setDragged(null);
    },
  });

  const nameOf = useNames(game);
  const holderOf = (region: number) => {
    const { owner = null } = game.war?.zones.find((zone) => zone.region === region) ?? {};
    return `${t(`lands.${board.province(region).land}`)} (${nameOf(owner)})`;
  };
  return (
    // The map moves with the arrow keys, and everything on it that can be chosen is a button.
    <div
      ref={frame}
      className={styles.map}
      role="group"
      aria-label={t('map')}
      data-dragging={dragged !== null}
      {...handlers}
    >
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- each zone also has a mark that is a button. */}
      <div ref={attach} className={styles.field} onClick={pickZone}>
        <svg>
          <g ref={outlines}>
            {course?.outlines.map(({ zone }) => (
              <g
                key={zone}
                className={styles.outline}
                data-kind={zone === from ? 'from' : goal?.chance === null ? 'march' : 'strike'}
                data-motion="shown"
              >
                <path />
                <path />
              </g>
            ))}
          </g>
          <g ref={layer}>
            {Object.entries(game.towns).map(([corner, { player }]) => (
              <Placed key={corner} at={{ ...townSpot(game, corner), snug: true }}>
                <Badge patron={patronOf(game, player)} />
              </Placed>
            ))}
            {!isAtWar &&
              game.hoplites.map(({ player, area, priest }) => {
                const tile = game.tiles[tileOf(area)];
                if (!tile) return null;
                const at = postOf(tile, area % 6, priest);
                return (
                  <Placed key={`${area}-${priest}`} at={{ ...at, up: priest ? 0.45 : 0.7 }}>
                    <Badge patron={patronOf(game, player)} />
                  </Placed>
                );
              })}
            {!isAtWar &&
              game.deeds.map(({ region, shares, number }) => {
                const { x, z } = homeOf(game, region);
                return (
                  // In a new place it is another one, which appears there instead of jumping.
                  <Placed key={`${region} ${x} ${z}`} at={{ x, z, up: 0 }}>
                    <Estate
                      number={number}
                      holders={leaders(shares).map((player) => patronOf(game, player))}
                    />
                  </Placed>
                );
              })}
            {isAtWar &&
              game.war?.zones.map((zone) => (
                <Placed key={zone.region} at={zoneSpot(game, zone.region)}>
                  <Army
                    zone={zone}
                    isTireless={isCornered(game, zone.owner)}
                    sign={zone.owner === null ? 'grey' : patronOf(game, zone.owner)}
                  />
                </Placed>
              ))}
            {isAtWar &&
              harborsOf(game).map(({ route, end, zones, ...at }) => {
                const letter = LETTERS[route] ?? String(route + 1);
                return (
                  <Placed key={`${route}-${end}`} at={at}>
                    <Harbor
                      letter={letter}
                      isNear={sailing?.route === route || (from !== null && zones.includes(from))}
                      name={t('channel', {
                        letter,
                        from: holderOf(zones[end === 0 ? 0 : 1]),
                        to: holderOf(zones[end === 0 ? 1 : 0]),
                      })}
                      onPoint={(isOn) => setSailing(isOn ? { route, end } : null)}
                    />
                  </Placed>
                );
              })}
            {dragged &&
              orders?.goals.map(({ region, chance }) => (
                <Placed key={`goal-${region}`} at={zoneSpot(game, region)}>
                  <g className={styles.goal} data-prey={chance !== null}>
                    <Ring half={halfAt(game, region)} />
                  </g>
                </Placed>
              ))}
            {marks.map((mark) => (
              <Placed key={mark.id} at={spotOf(mark, game)}>
                <MarkButton
                  mark={mark}
                  half={mark.kind === 'zone' ? halfAt(game, mark.region) : 0}
                  isGoal={mark.kind === 'zone' && mark.region === orders?.to}
                  onPoint={setPointedAt}
                />
              </Placed>
            ))}
            {ghost && (
              <Placed
                key="ghost"
                at={{ ...flat(centreOf(ghost.place)), up: 0.4, steady: true, clear: true }}
              >
                {ghost.rotate && <RoundButton {...ghost.rotate} icon={<RotateIcon />} x={-27} />}
                <RoundButton
                  {...ghost.confirm}
                  icon={<CheckIcon />}
                  x={ghost.rotate ? 27 : 0}
                  isMain
                />
              </Placed>
            )}
            {harvestsIn(game, news).map(({ key, at, player, goods }) => (
              <Placed key={`${moment} ${key}`} at={{ ...at, up: 0.5, steady: true }}>
                <Harvest patron={patronOf(game, player)} goods={goods} />
              </Placed>
            ))}
            {gainsIn(news).map(({ player, points, at }, index) => (
              <Placed key={`${moment} ${at}`} at={{ ...whereOf(at, game), up: 0.6, steady: true }}>
                <g
                  className={styles.gain}
                  data-patron={patronOf(game, player)}
                  // When the peace ends there are many, which come one after another.
                  style={{ animationDelay: `${index * 160}ms` }}
                >
                  <rect x="-24" y="-16" width="48" height="32" rx="16" />
                  <text y="6">+{points}</text>
                </g>
              </Placed>
            ))}
          </g>
          {course && (goal ?? dragged) && (
            <g
              ref={arrows}
              className={styles.arrow}
              data-kind={goal ? (goal.chance === null ? 'march' : 'strike') : 'nowhere'}
              aria-hidden="true"
            >
              {(course.sea ? [0, 1] : [0]).map((part) => (
                <g key={part}>
                  <path className={styles.casing} />
                  <path className={styles.shaft} />
                  <path className={styles.head} />
                </g>
              ))}
              {dragged && goal && <Omen chance={goal.chance} />}
            </g>
          )}
        </svg>
      </div>
      {isAtWar && (
        <div className={styles.turning}>
          <IconButton
            variant="quiet"
            label={t('turnLeft')}
            icon={<TurnLeftIcon />}
            onClick={() => rig.turn(-TURN_STEP)}
          />
          <IconButton
            variant="quiet"
            label={t('turnRight')}
            icon={<TurnRightIcon />}
            onClick={() => rig.turn(TURN_STEP)}
          />
        </div>
      )}
      {failed && (
        <div className={styles.noPicture}>
          <StatusMessage tone="danger">{t('noPicture')}</StatusMessage>
        </div>
      )}
    </div>
  );
}

/** The colors are kept in the styles, where the rest of the page uses them too. */
function colorsIn(element: HTMLElement, patrons: string): Colors {
  const read = (from: Element, name: string) =>
    getComputedStyle(from).getPropertyValue(name).trim();
  const probe = document.createElement('span');
  element.append(probe);
  const seats = patrons.split(' ').map((patron) => {
    probe.dataset.patron = patron;
    return read(probe, '--own');
  });
  probe.remove();
  return {
    seats,
    sea: read(element, '--sea'),
    numerals: read(element, '--font-display'),
    lands: {
      forest: read(element, '--forest'),
      quarry: read(element, '--quarry'),
      pasture: read(element, '--pasture'),
      farm: read(element, '--farm'),
    },
  };
}

interface Signs {
  zones: { region: number; width: number; places: readonly Place[] }[];
  /** What stays where it is. Letters must be read, while a town can do without its badge. */
  towns: Spot[];
  letters: Spot[];
}
function signsOf(game: Game): Signs {
  return {
    zones: (game.war?.zones ?? []).map(({ region, fit, hurt }) => ({
      region,
      width: halfOf(fit, hurt) * 2 + SIGN.around,
      places: placesIn(game, region),
    })),
    towns: Object.keys(game.towns).map((corner) => townSpot(game, corner)),
    letters: harborsOf(game),
  };
}
/** Finds a place for the sign of every zone, as things are seen now. */
function settle(rig: Rig, { zones, towns, letters }: Signs, kept: ReadonlyMap<number, number>) {
  const size = fittingFor(rig);
  const boxAt = ({ x, z, up = 0 }: Spot, reach: number) => ({
    ...rig.project(new Vector3(x, up, z)),
    width: reach * 2,
    height: reach * 2,
  });
  // A letter is a label with only one place to be.
  const fixed = letters.map((spot, index) => {
    const { x, y, width, height } = boxAt(spot, (LETTER + SIGN.around) * size);
    return { id: -1 - index, width, height, places: [{ x, y }] };
  });
  const moving = zones.map(({ region, width, places }) => ({
    id: region,
    width: width * size,
    height: SIGN.height * size,
    places: places.map((place) => {
      const { x, y } = onScreen(rig, place);
      return { x, y: y + SIGN.down * size, isAside: place.aside !== undefined };
    }),
  }));
  return spread(
    [...moving, ...fixed],
    towns.map((spot) => boxAt(spot, BADGE * snugFor(rig))),
    kept,
  );
}
function onScreen(rig: Rig, { x, z, up, aside = { x: 0, y: 0 } }: Place) {
  const at = rig.project(new Vector3(x, up, z));
  const size = fittingFor(rig);
  return { x: at.x + aside.x * size, y: at.y + aside.y * size };
}
/** Slides what is in a placed element to where it now belongs. */
function shift(placed: Element, rig: Rig, from: Place, to: Place): void {
  if (isStill()) return;
  const [a, b] = [onScreen(rig, from), onScreen(rig, to)];
  const size = fittingFor(rig);
  const start = `translate(${(a.x - b.x) / size}px, ${(a.y - b.y) / size}px)`;
  placed.firstElementChild?.animate([{ transform: start }, { transform: 'none' }], {
    duration: SHIFT,
    easing: 'ease-out',
  });
}

/** Lets all signs come down to their places, one after another. */
function land(layer: SVGGElement | null): void {
  if (!layer || isStill()) return;
  const signs = [...layer.children];
  signs.forEach((sign, index) =>
    sign.animate(
      [
        { opacity: 0, translate: '0 -18px' },
        { opacity: 1, translate: '0 0' },
      ],
      {
        duration: LANDING.each,
        delay: (index / signs.length) * LANDING.all,
        easing: 'ease-out',
        fill: 'backwards',
      },
    ),
  );
}

/** On top of a town or a city. */
function townSpot(game: Game, corner: string): Spot {
  const { player = 0, city = false } = game.towns[corner] ?? {};
  const looks = looksIn(game, corner, player);
  const { x, z, up } = crownOf(looks, city, looks.stage);
  const middle = cornerPlace(corner);
  const isAtWar = game.war !== null && game.outcome?.reason !== 'peace';
  return { x: middle.x + x, z: middle.y + z, up: up * RELIEF[isAtWar ? 'war' : 'peace'] };
}
const zoneSpot = (game: Game, zone: number): Spot => ({ ...heartOf(game, zone), up: 0, zone });
/** Both ends of every channel, out at sea. */
const harborsOf = ({ tiles }: Game) =>
  routesOf(tiles).flatMap(({ zones, ways }, route) =>
    ways.map((way, end) => ({ ...alongWay(way, way.reach), up: SEA_LEVEL, route, end, zones })),
  );

const fittingFor = (rig: Rig) => Math.min(Math.max(rig.scale / SIZE, SIGN_SIZE.min), SIGN_SIZE.max);
const snugFor = (rig: Rig) =>
  Math.min(Math.max(rig.scale * SNUG_SIZE.share, SNUG_SIZE.min), SNUG_SIZE.max);
/** Lies on the ground as the ground is seen, or stands upright above it. */
function transformFor(rig: Rig, { x, z, up, steady, snug, clear }: Spot): string {
  const at = rig.project(new Vector3(x, up ?? 0.12, z));
  if (up !== undefined) {
    const size = steady ? 1 : snug ? snugFor(rig) : fittingFor(rig);
    const above = clear && rig.scale < ROOMY ? rig.scale * 0.8 + 26 : 0;
    return `translate(${at.x.toFixed(1)} ${(at.y - above).toFixed(1)}) scale(${size.toFixed(3)})`;
  }
  const step = 0.25;
  const [right, down] = [
    rig.project(new Vector3(x + step, 0.12, z)),
    rig.project(new Vector3(x, 0.12, z + step)),
  ];
  const parts = [right, down].flatMap((end) => [end.x - at.x, end.y - at.y]);
  const slopes = parts.map((part) => (part / step / SIZE).toFixed(4));
  return `matrix(${slopes.join(' ')} ${at.x.toFixed(1)} ${at.y.toFixed(1)})`;
}

/** The middle of a region, or a corner. */
const whereOf = (at: number | string, game: Game): Spot =>
  typeof at === 'number' ? homeOf(game, at) : flat(cornerPlace(at));

function spotOf(mark: Mark, game: Game): Spot {
  const board = boardOf(game.tiles);
  switch (mark.kind) {
    case 'corner':
      // A town that can become a city is chosen by its sign.
      return mark.builds === 'city' ? townSpot(game, mark.key) : flat(cornerPlace(mark.key));
    case 'edge':
      return flat(edgePlace(mark.key));
    case 'tile':
      return flat(centreOf(mark.hex));
    case 'area': {
      const tile = board.tiles[mark.tile];
      return tile
        ? tile.temple && mark.side !== null
          ? postOf(tile, mark.side, false)
          : standingAt(tile, mark.side ?? 0, mark.side === null ? 0 : 0.68)
        : { x: 0, z: 0 };
    }
    case 'zone':
      return zoneSpot(game, mark.region);
  }
}

/** What the map draws for an order. */
interface Course {
  outlines: { zone: number; border: [Point, Point][] }[];
  from: number | null;
  to: number | null;
  /** The two ends of the channel that it goes by, if there is no way over land. */
  sea: [Spot, Spot] | null;
}
function courseOf(game: Game, from: number, to: number | null): Course {
  const board = boardOf(game.tiles);
  const { land, sea } = waysFrom(game, from);
  const isBySea = to !== null && sea.includes(to) && !land.includes(to);
  const ends = isBySea ? harborsOf(game).filter(({ zones }) => zones.includes(to)) : [];
  const mine = ends.filter(({ zones }) => zones.includes(from));
  const [out, back] = [from, to].map((zone) => mine.find((each) => each.zones[each.end] === zone));
  return {
    // The line around where it comes from lies on top, and so is never broken.
    outlines: [...(to === null ? [] : [to]), from].map((zone) => ({
      zone,
      border: borderOf(board, zone),
    })),
    from,
    to,
    sea: out && back ? [out, back] : null,
  };
}
function drawBorders(rig: Rig, layer: SVGGElement | null, { outlines }: Course): void {
  const at = ({ x, y }: Point) => point(rig.project(new Vector3(x, LIFT, y)));
  outlines.forEach(({ border }, index) => {
    const line = border.map(([from, to]) => `M${at(from)}L${at(to)}`).join('');
    for (const path of layer?.children[index]?.children ?? []) path.setAttribute('d', line);
  });
}
/** From sign to sign, to the pointer while there is no goal, and in two parts across the sea. */
function drawArrows(
  rig: Rig,
  layer: SVGGElement | null,
  { from, to, sea }: Course,
  pointer: Point | null,
  signAt: (zone: number) => Point | null,
): void {
  const [start, end] = [from, to].map((zone) => (zone === null ? null : signAt(zone)));
  const goal = end ?? pointer;
  if (!layer || !start || !goal) return;
  const [out, back] = (sea ?? []).map(({ x, z, up = 0 }) => rig.project(new Vector3(x, up, z)));
  const parts = out && back ? [arrowOf(start, out), arrowOf(back, goal)] : [arrowOf(start, goal)];
  parts.forEach(({ line, head }, index) => {
    const [casing, shaft, tip] = layer.children[index]?.children ?? [];
    casing?.setAttribute('d', `${line}${head}`);
    shaft?.setAttribute('d', line);
    tip?.setAttribute('d', head);
  });
  const { beside } = parts.at(-1) ?? {};
  const omen = layer.children[parts.length];
  if (beside) omen?.setAttribute('transform', `translate(${point(beside)})`);
}

/** What may come of an order, beside its arrow until the army is let go. */
function Omen({ chance }: Pick<Goal, 'chance'>) {
  const format = useFormatter();
  const Icon = chance === null ? RULE_ICONS.march : RULE_ICONS.swords;
  const half = chance === null ? 17 : 38;
  return (
    <g className={styles.omen}>
      <rect x={-half} y="-16" width={half * 2} height="32" rx="16" />
      <g transform={`translate(${chance === null ? -11 : -half + 8} -11)`}>
        <Icon size={22} />
      </g>
      {chance !== null && (
        <text x="13" y="5.5">
          {format.number(oddsOf(chance), { style: 'percent' })}
        </text>
      )}
    </g>
  );
}

/** Dragging an army, which goes before moving the map. */
interface Dragging {
  /** The zone whose army is under the pointer, or null if there is nothing to drag. */
  canLift: (event: PointerEvent) => number | null;
  onLift: (zone: number) => void;
  onDrag: (event: PointerEvent) => void;
  /** `isDone` is false when it was broken off. */
  onDrop: (isDone: boolean) => void;
}

function usePanning(rig: Rig, canTurn: boolean, dragging: Dragging) {
  const frame = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const travelled = useRef(0);
  /** The army that would be dragged, and whether it has been lifted. */
  const held = useRef<{ zone: number; isLifted: boolean } | null>(null);

  // React listens passively, which would let a pinch zoom the whole page.
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const { x, y } = rig.fromMiddle(event.clientX, event.clientY);
      rig.zoom(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.002)), x, y);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [rig]);

  function letGo(isDone: boolean) {
    if (held.current?.isLifted) dragging.onDrop(isDone);
    held.current = null;
  }
  function release(event: PointerEvent, isDone: boolean) {
    letGo(isDone);
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) setMoving(false);
  }

  const handlers = {
    onPointerDown(event: PointerEvent) {
      if (pointers.current.size === 0) {
        travelled.current = 0;
        const zone = event.button === 0 && !event.shiftKey ? dragging.canLift(event) : null;
        held.current = zone === null ? null : { zone, isLifted: false };
      } else letGo(false);
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    },
    onPointerMove(event: PointerEvent) {
      const before = pointers.current.get(event.pointerId);
      if (!before) return;
      const now = { x: event.clientX, y: event.clientY };
      travelled.current += Math.hypot(now.x - before.x, now.y - before.y);
      if (travelled.current < DRAG) return;
      if (!moving) {
        setMoving(true);
        // Only now: capturing sooner would take the click away from what was pressed.
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      if (held.current) {
        if (!held.current.isLifted) dragging.onLift(held.current.zone);
        held.current.isLifted = true;
        dragging.onDrag(event);
        return;
      }
      const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
      pointers.current.set(event.pointerId, now);
      if (!other) {
        // With the right button, or Shift held, the map turns instead.
        const isTurning = canTurn && (event.buttons === 2 || event.shiftKey);
        if (isTurning) rig.turn((before.x - now.x) * TURN_DRAG);
        else rig.pan(now.x - before.x, now.y - before.y);
        return;
      }
      const apart = (one: { x: number; y: number }) => Math.hypot(one.x - other.x, one.y - other.y);
      const angle = (one: { x: number; y: number }) => Math.atan2(one.y - other.y, one.x - other.x);
      const middle = rig.fromMiddle((now.x + other.x) / 2, (now.y + other.y) / 2);
      rig.zoom(apart(now) / Math.max(apart(before), 1), middle.x, middle.y);
      const twist = angle(now) - angle(before);
      if (canTurn) rig.turn(Math.atan2(Math.sin(twist), Math.cos(twist)));
    },
    onPointerUp: (event: PointerEvent) => release(event, true),
    onPointerCancel: (event: PointerEvent) => release(event, false),
    onContextMenu(event: { preventDefault: () => void }) {
      if (canTurn) event.preventDefault();
    },
    onClickCapture(event: { stopPropagation: () => void }) {
      if (travelled.current >= DRAG) event.stopPropagation();
      travelled.current = 0;
    },
    onKeyDown(event: KeyboardEvent) {
      if (event.key === '+' || event.key === '=') rig.zoom(ZOOM_STEP);
      else if (event.key === '-') rig.zoom(1 / ZOOM_STEP);
      else if (event.key === '0') rig.reset();
      const steps = {
        ArrowLeft: [60, 0],
        ArrowRight: [-60, 0],
        ArrowUp: [0, 60],
        ArrowDown: [0, -60],
      };
      const step = Object.hasOwn(steps, event.key) ? steps[event.key as keyof typeof steps] : null;
      if (!step) return;
      event.preventDefault();
      rig.pan(step[0] ?? 0, step[1] ?? 0);
    },
  };
  return { frame, handlers };
}

/** Kept in place by `arrange`, which reads where it belongs. */
function Placed({ at, children }: { at: Spot; children: ReactNode }) {
  return (
    <g
      data-x={at.x}
      data-z={at.z}
      data-up={at.up}
      data-steady={at.steady}
      data-snug={at.snug}
      data-clear={at.clear}
      data-zone={at.zone}
    >
      {children}
    </g>
  );
}

/** Whose it is, for those who cannot tell by its color. */
function Badge({ patron }: { patron: Patron }) {
  return (
    <g className={styles.badge} data-patron={patron} data-motion="shown">
      <circle r={BADGE} />
      <Sign of={patron} scale={0.62} />
    </g>
  );
}

/** The number that a closed region has of its own, on the colors and signs of those whose it is. */
function Estate({ number, holders }: { number: number; holders: readonly Patron[] }) {
  const name = numberName(number);
  const share = (Math.PI * 2) / holders.length;
  const around = (angle: number, far: number) => ({
    x: Math.sin(angle) * far,
    y: -Math.cos(angle) * far,
  });
  return (
    <g className={styles.estate} data-motion="shown">
      {holders.map((patron, index) => {
        const middle = around((index + 0.5) * share, holders.length === 1 ? 0 : ESTATE * 0.55);
        const [from, to] = [index, index + 1].map((each) => around(each * share, ESTATE));
        return (
          <g key={patron} data-patron={patron}>
            {holders.length === 1 || !from || !to ? (
              <circle r={ESTATE} />
            ) : (
              <path d={`M0 0L${point(from)}A${ESTATE} ${ESTATE} 0 0 1 ${point(to)}Z`} />
            )}
            <g className={styles.faint} transform={`translate(${point(middle)})`}>
              <Sign of={patron} scale={holders.length === 1 ? 0.95 : 0.5} />
            </g>
          </g>
        );
      })}
      <circle r={ESTATE} />
      <text y="5" data-long={name.length > 2}>
        {name}
      </text>
    </g>
  );
}

/** Where a channel is lost from sight, with the same letter as its other end. */
function Harbor({
  letter,
  name,
  isNear,
  onPoint,
}: {
  letter: string;
  name: string;
  /** Whether it is the one that is pointed at, or leads to the zone that was chosen. */
  isNear: boolean;
  onPoint: (isOn: boolean) => void;
}) {
  const { handlers, tip } = useTip(name);
  return (
    <g>
      <g
        role="img"
        aria-label={name}
        className={styles.harbor}
        data-near={isNear}
        {...handlers}
        onPointerEnter={(event) => {
          handlers.onPointerEnter(event);
          onPoint(true);
        }}
        onPointerLeave={() => {
          handlers.onPointerLeave();
          onPoint(false);
        }}
      >
        <circle r="18" className={styles.reach} />
        <circle r={LETTER} />
        <text y="4.5">{letter}</text>
      </g>
      {tip}
    </g>
  );
}

interface HarvestAt {
  key: string;
  at: { x: number; z: number };
  player: number;
  goods: Pick<Yield, 'good' | 'count'>[];
}
/** What the last roll brought, put together for each place it came from. */
function harvestsIn(game: Game, news: readonly News[]): HarvestAt[] {
  const rolled = news.find((each) => each.kind === 'rolled');
  if (!rolled) return [];
  const harvests = new Map<string, HarvestAt>();
  for (const { player, good, count, from } of yieldsOf(game, rolled.dice[0] + rolled.dice[1])) {
    if (!from) continue;
    const place =
      'corner' in from
        ? { key: from.corner, at: flat(cornerPlace(from.corner)) }
        : 'edge' in from
          ? { key: from.edge, at: flat(edgePlace(from.edge)) }
          : { key: `area ${from.area}`, at: homeOf(game, from.area) };
    const key = `${place.key} ${player}`;
    const harvest = harvests.get(key) ?? { key, at: place.at, player, goods: [] };
    const known = harvest.goods.find((each) => each.good === good);
    if (known) known.count += count;
    else harvest.goods.push({ good, count });
    harvests.set(key, harvest);
  }
  return [...harvests.values()];
}
function Harvest({ patron, goods }: { patron: Patron } & Pick<HarvestAt, 'goods'>) {
  const slot = goods.some(({ count }) => count > 1) ? 40 : 26;
  const width = 12 + goods.length * slot;
  return (
    <g className={styles.harvest} data-patron={patron}>
      <rect x={-width / 2} y="-16" width={width} height="32" rx="16" />
      {goods.map(({ good, count }, index) => {
        const Icon = GOOD_ICONS[good];
        return (
          <g key={good} transform={`translate(${6 - width / 2 + index * slot} 0)`}>
            <g transform="translate(1 -12)">
              <Icon />
            </g>
            {count > 1 && (
              <text x="26" y="5">
                {count}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Something to do with the tile it lies over. */
function RoundButton({
  icon,
  x,
  isMain = false,
  label,
  help,
  onPick,
}: Choice & { icon: ReactNode; x: number; isMain?: boolean }) {
  const { handlers, tip } = useTip(label, help);
  return (
    <g transform={`translate(${x} 0)`}>
      <g
        role="button"
        tabIndex={0}
        aria-label={label}
        className={styles.round}
        data-main={isMain}
        data-motion="shown"
        {...pressed(onPick)}
        {...handlers}
      >
        <circle r="23" />
        <g transform="translate(-12 -12)">{icon}</g>
      </g>
      {tip}
    </g>
  );
}
const pressed = (onPick: () => void) => ({
  onClick: onPick,
  onKeyDown: (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onPick();
  },
});

const woundedOf = (hurt: number) => (hurt > 0 ? `+${hurt}` : '');
/** Half as wide as the sign of an army is. */
const halfOf = (fit: number, hurt: number) =>
  Math.max((10.5 * String(fit).length + 8 * woundedOf(hurt).length + 20) / 2 + 9, 22);
function halfAt({ war }: Game, region: number): number {
  const zone = war?.zones.find((each) => each.region === region);
  return halfOf(zone?.fit ?? 0, zone?.hurt ?? 0);
}
function Army({
  zone: { fit, hurt, stamina },
  isTireless,
  sign,
}: {
  zone: Zone;
  /** Its stamina never ends, which the sign for infinity says better than any number of dots. */
  isTireless: boolean;
  sign: SignOf;
}) {
  const wounded = woundedOf(hurt);
  const width = 10.5 * String(fit).length + 8 * wounded.length + 20;
  const half = halfOf(fit, hurt);
  return (
    <g className={styles.army} data-patron={sign}>
      <rect x={-half} y="-13" width={half * 2} height="26" rx="13" />
      <g transform={`translate(${8 - width / 2} 0)`}>
        <Sign of={sign} scale={0.72} />
      </g>
      <text x="10" y="5.5">
        {fit}
        {wounded && <tspan className={styles.hurt}>{wounded}</tspan>}
      </text>
      {isTireless ? (
        <g className={styles.tireless} transform="translate(0 18)">
          <path d={ENDLESS} />
          <path d={ENDLESS} />
        </g>
      ) : (
        [0, 1, 2].map((breath) => (
          <circle
            key={breath}
            className={styles.breath}
            data-spent={breath >= stamina}
            cx={(breath - 1) * 8}
            cy="17"
            r="2.8"
          />
        ))
      )}
    </g>
  );
}

/** Around the sign of a zone. */
const Ring = ({ half }: { half: number }) => (
  <rect x={-half - 8} y="-19" width={half * 2 + 16} height="42" rx="19" className={styles.ring} />
);

function MarkButton({
  mark,
  half,
  isGoal,
  onPoint,
}: {
  mark: Mark;
  /** Half as wide as the sign that it goes around, if it is a zone. */
  half: number;
  /** Whether an order was given to go there, which says more than its label does. */
  isGoal: boolean;
  /** Called with the mark that is pointed at or has focus, and with null when it no longer is. */
  onPoint: (id: string | null) => void;
}) {
  const { label, tip: shown, help, chosen = false, tone, leads = [], onPick } = mark;
  const { handlers, tip } = useTip(shown ?? label, help);
  let shape: ReactNode;
  if (mark.kind === 'corner') {
    /** It goes around the sign of the town that is there. */
    const isSign = mark.builds === 'city';
    shape = (
      <>
        <circle r="24" className={styles.reach} />
        <circle r={isSign ? BADGE + 4 : 11} className={styles.ring} />
        {!isSign && <circle r="4" className={styles.dot} />}
      </>
    );
  } else if (mark.kind === 'area') {
    shape = (
      <>
        <circle r="24" className={styles.reach} />
        <circle r="15" className={styles.ring} />
      </>
    );
  } else if (mark.kind === 'tile') {
    shape = (
      <>
        <path d={HEXAGON} transform="scale(.9)" className={styles.ring} />
        {!chosen &&
          leads.map((patron, index) => (
            <g
              key={patron}
              className={styles.badge}
              data-patron={patron}
              transform={`translate(${(index - (leads.length - 1) / 2) * 26} 0)`}
            >
              <circle r="11" />
              <Sign of={patron} scale={0.68} />
            </g>
          ))}
      </>
    );
  } else if (mark.kind === 'zone') {
    shape = <Ring half={half} />;
  } else {
    const place = scaled(edgePlace(mark.key));
    const [a, b] = endsOf(mark.key).map((end) => {
      const { x, y } = scaled(cornerPlace(end));
      return { x: (x - place.x) * 0.62, y: (y - place.y) * 0.62 };
    });
    const line = a && b && `M${point(a)}L${point(b)}`;
    shape = (
      <>
        <path d={line} className={styles.reach} />
        <path d={line} className={styles.edgeMark} />
      </>
    );
  }
  return (
    <g
      onPointerEnter={() => onPoint(mark.id)}
      onPointerLeave={() => onPoint(null)}
      onFocus={() => onPoint(mark.id)}
      onBlur={() => onPoint(null)}
    >
      <g
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-pressed={chosen}
        data-motion="shown"
        data-builds={'builds' in mark}
        data-tone={tone}
        data-prey={mark.kind === 'zone' && mark.prey}
        data-goal={isGoal}
        className={styles.mark}
        {...pressed(onPick)}
        {...handlers}
      >
        {shape}
      </g>
      {!isGoal && tip}
    </g>
  );
}
