import { useState, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { Slider } from '@colosseum/ui/components/Slider';
import { CloseIcon } from '@colosseum/ui/icons/icons';
import { DieIcon, GOD_ICONS, RULE_ICONS, SignIcon } from '@colosseum/ui/icons/pallasIcons';
import { wantsTruce } from '@/pallas/engine/bot';
import { patronOf, soldiers, type Game, type News, type Zone } from '@/pallas/engine/state';
import type { God } from '@/pallas/engine/tiles';
import {
  aimsOf,
  bestByPoints,
  blessable,
  canTruce,
  castsOf,
  chanceOf,
  conquestsLeft,
  heldBy,
  isCornered,
  isWon,
  landOf,
  marches,
  targets,
  WAR,
  zoneOf,
} from '@/pallas/engine/war';
import { Crest } from '@/pallas/Crest';
import type { Mark } from '@/pallas/LandMap';
import { oddsOf, useNames } from '@/pallas/news';
import styles from '@/pallas/Pallas.module.css';
import { Offer, Waiting } from '@/pallas/Trade';
import { useFresh } from '@/pallas/useFresh';
import type { Dock, DockProps } from '@/pallas/usePeace';

const whole = (value: number) => String(value);

/** What a person can do in the second half. */
export function useWar({ game, act, step, asking }: DockProps): Dock {
  const nameOf = useNames(game);
  const t = useTranslations('pallas');
  /** One and the same from the first attack of a turn to the last. */
  const field = `${game.turn}-${game.war?.round}-${game.phase === 'levy' ? 'levy' : 'attack'}`;
  const [from, setFrom] = useFresh<number | null>(field, null);
  const [to, setTo] = useFresh<number | null>(field, null);
  const [isMarching, setMarching] = useFresh(field, false);
  const [count, setCount] = useFresh<number | null>(step, null);
  const [god, setGod] = useFresh<God | null>(step, null);
  /** Zones chosen for a god who takes more than one, the last of them last. */
  const [blessed, setBlessed] = useFresh<readonly number[]>(`${step}-${god}`, []);
  const [isParleying, setParleying] = useFresh(step, false);
  const { war, phase } = game;
  if (!war) return { marks: [], panel: null };

  const mine = heldBy(war, game.turn);
  const favors = game.players[game.turn]?.favors ?? [];
  const mark = (
    region: number,
    onPick: () => void,
    { note, ...more }: { chosen?: boolean; prey?: boolean; note?: string } = {},
  ) => {
    const zone = zoneOf(game, region);
    const owner = zone?.owner ?? null;
    return {
      kind: 'zone',
      id: `zone-${region}`,
      region,
      onPick,
      ...more,
      label: [
        t('zone', {
          land: t(`lands.${landOf(game, region)}`),
          name: nameOf(owner),
          count: zone ? soldiers(zone) : 0,
        }),
        ...(note ? [note] : []),
      ].join(' · '),
    } satisfies Mark;
  };

  if (phase === 'raid') return { marks: [], panel: <p>{t('ask.raid')}</p> };
  if (phase === 'verdict') {
    return {
      marks: [],
      panel: (
        <>
          <p>{t('verdict', { name: nameOf(bestByPoints(game, war)) })}</p>
          <Contests game={game} />
          <Button
            icon={<RULE_ICONS.swords colored />}
            onClick={() => act({ type: 'march-to-war' })}
          >
            {t('toWar')}
          </Button>
          <Button
            variant="quiet"
            icon={<RULE_ICONS.truce colored />}
            onClick={() => act({ type: 'make-peace' })}
          >
            {t('stopHere')}
          </Button>
        </>
      ),
    };
  }

  const ends = (
    <div className={styles.ends}>
      <Button
        variant={phase === 'attack' && to === null ? 'primary' : 'quiet'}
        icon={<RULE_ICONS.hourglass colored={phase === 'attack'} />}
        disabled={phase !== 'attack'}
        onClick={() => act({ type: 'end' })}
      >
        {t('endTurn')}
      </Button>
    </div>
  );
  const partners = [...game.players.keys()].filter((player) => canTruce(game, game.turn, player));
  const prayers = favors.length + partners.length > 0 && (
    <div className={styles.favors}>
      {partners.length > 0 && (
        <Button
          variant="quiet"
          icon={<RULE_ICONS.truce colored />}
          help={t('truce.help', { turns: WAR.truce })}
          onClick={() => setParleying(true)}
        >
          {t('truce.name')}
        </Button>
      )}
      {favors.map((each) => {
        const Icon = GOD_ICONS[each];
        const isIdle = blessable(game, each)?.length === 0;
        return (
          <Button
            key={each}
            variant="quiet"
            icon={<Icon colored={!isIdle} />}
            help={t(`gods.${each}.power`)}
            disabled={isIdle}
            onClick={() => {
              if (blessable(game, each) === null) act({ type: 'invoke', god: each, regions: [] });
              else setGod(god === each ? null : each);
            }}
          >
            {t(`gods.${each}.name`)}
          </Button>
        );
      })}
    </div>
  );
  if (isParleying) {
    const leave = () => setParleying(false);
    return {
      marks: [],
      ends,
      panel: <Parley game={game} act={act} asking={asking} partners={partners} onBack={leave} />,
    };
  }
  if (god && favors.includes(god)) {
    const choices = blessable(game, god) ?? [];
    const aims = aimsOf(god, choices);
    const isSeveral = god === 'hera';
    // With no more zones than she protects, there is nothing to choose.
    const chosen = aims === choices.length ? choices : blessed;
    const bless = (region: number) => {
      if (!isSeveral) act({ type: 'invoke', god, regions: [region] });
      else if (chosen.includes(region)) setBlessed(chosen.filter((each) => each !== region));
      else setBlessed([...chosen, region].slice(-aims));
    };
    const Icon = GOD_ICONS[god];
    return {
      marks: choices.map((region) =>
        mark(region, () => bless(region), {
          chosen: isSeveral && chosen.includes(region),
        }),
      ),
      ends,
      panel: (
        <>
          <Icon size={30} colored />
          <p>
            <strong>{t(`gods.${god}.name`)}</strong> {t(`gods.${god}.power`)}
          </p>
          {isSeveral && (
            <Button
              icon={<Icon colored={chosen.length === aims} />}
              disabled={chosen.length < aims}
              onClick={() => act({ type: 'invoke', god, regions: [...chosen] })}
            >
              {t('protect', { count: chosen.length, all: aims })}
            </Button>
          )}
          <Cancel onClick={() => setGod(null)} />
        </>
      ),
    };
  }

  if (phase === 'levy') {
    const placed = Math.min(count ?? war.levy, war.levy);
    return {
      marks: mine.map(({ region }) => {
        const isChosen = region === from;
        return mark(region, () => setFrom(isChosen ? null : region), { chosen: isChosen });
      }),
      from,
      ends,
      panel: (
        <>
          <p>{t('ask.levy', { count: war.levy })}</p>
          {from !== null && war.levy > 1 && (
            <Slider
              label={t('howMany')}
              value={placed}
              min={1}
              max={war.levy}
              step={1}
              format={whole}
              onChange={setCount}
            />
          )}
          {from !== null && (
            <Button onClick={() => act({ type: 'levy', region: from, count: placed })}>
              {t('placeSoldiers', { count: placed })}
            </Button>
          )}
          {prayers}
        </>
      ),
    };
  }

  if (phase === 'occupy') {
    const { assault } = war;
    const base = zoneOf(game, assault?.from ?? -1);
    const most = base ? soldiers(base) - 1 : 1;
    const moved = Math.min(count ?? most, most);
    return {
      marks: [],
      ends,
      panel: (
        <>
          <LastStrike news={game.news} />
          <p>{t('ask.occupy')}</p>
          {most > 1 && (
            <Slider
              label={t('howMany')}
              value={moved}
              min={1}
              max={most}
              step={1}
              format={whole}
              onChange={setCount}
            />
          )}
          <Button
            onClick={() => {
              // Whoever moved in goes on from there.
              setFrom(assault?.to ?? null);
              act({ type: 'occupy', count: moved });
            }}
          >
            {t('occupy', { count: moved })}
          </Button>
        </>
      ),
    };
  }
  if (phase !== 'attack') return { marks: [], panel: null };

  const canAct = (region: number) =>
    targets(game, region).length > 0 || marches(game, region).length > 0;
  const armies = mine.map(({ region }) => region).filter(canAct);
  const base = from !== null && armies.includes(from) ? zoneOf(game, from) : undefined;
  const [prey, near] = base ? [targets(game, base.region), marches(game, base.region)] : [[], []];
  const goals = [
    ...prey.flatMap((region) => {
      const zone = zoneOf(game, region);
      return base && zone ? [{ region, chance: chanceOf(game, base, zone) }] : [];
    }),
    ...near.map((region) => ({ region, chance: null })),
  ];
  const aimed = goals.find(({ region }) => region === to);
  const goal = aimed && zoneOf(game, aimed.region);
  const choose = (region: number | null) => {
    setFrom(region);
    setTo(null);
    setCount(null);
    setMarching(false);
  };
  const aim = (region: number) => {
    setTo(region);
    setCount(null);
    setMarching(near.includes(region));
  };

  let choice: ReactNode = <p>{t(armies.length > 0 ? 'ask.attack' : 'ask.spent')}</p>;
  if (base && !goal) {
    choice = (
      <>
        <Side game={game} zone={base}>
          {t('soldiers', { count: soldiers(base) })}
        </Side>
        <p>{t(isMarching ? 'ask.march' : prey.length > 0 ? 'ask.target' : 'ask.noTarget')}</p>
        {near.length > 0 && !isMarching && (
          <Button
            variant="quiet"
            icon={<RULE_ICONS.march colored />}
            onClick={() => setMarching(true)}
          >
            {t('warSteps.march')}
          </Button>
        )}
      </>
    );
  }
  if (base && goal && aimed.chance !== null) {
    const { attack, defence } = castsOf(game, base, goal);
    choice = (
      <>
        <div className={styles.duel} data-kind="strike">
          <Side game={game} zone={base}>
            {t('dice', { count: attack.dice, bonus: attack.bonus })}
          </Side>
          <strong>
            <RULE_ICONS.swords colored />
            {t('chance', { chance: oddsOf(aimed.chance) })}
          </strong>
          <Side game={game} zone={goal}>
            {t('dice', { count: defence.dice, bonus: defence.bonus })}
          </Side>
        </div>
        <Button
          icon={<RULE_ICONS.swords colored />}
          onClick={() => {
            // Whatever comes of it, the next attack is chosen anew.
            setTo(null);
            act({ type: 'strike', from: base.region, to: goal.region });
          }}
        >
          {t('strike')}
        </Button>
      </>
    );
  } else if (base && goal) {
    const most = soldiers(base) - 1;
    const moved = Math.min(count ?? most, most);
    const change = (zone: Zone, by: number) => `${soldiers(zone)} → ${soldiers(zone) + by}`;
    choice = (
      <>
        <div className={styles.duel} data-kind="march">
          <Side game={game} zone={base}>
            {change(base, -moved)}
          </Side>
          <RULE_ICONS.march colored />
          <Side game={game} zone={goal}>
            {change(goal, moved)}
          </Side>
        </div>
        {most > 1 && (
          <Slider
            label={t('howMany')}
            value={moved}
            min={1}
            max={most}
            step={1}
            format={whole}
            onChange={setCount}
          />
        )}
        <Button
          icon={<RULE_ICONS.march colored />}
          onClick={() => {
            choose(null);
            act({ type: 'march', from: base.region, to: goal.region, count: moved });
          }}
        >
          {t('march', { count: moved })}
        </Button>
      </>
    );
  }
  // One of their own zones is always somewhere to act from, unless they said that they will march.
  const shown = goals.filter(({ chance }) => (chance === null) === isMarching);
  return {
    marks: [
      ...(isMarching && base ? [base.region] : armies).map((region) =>
        mark(region, () => choose(region === from ? null : region), { chosen: region === from }),
      ),
      ...shown.map(({ region, chance }) =>
        mark(region, () => aim(region), {
          chosen: region === to,
          prey: chance !== null,
          note: chance === null ? undefined : t('chance', { chance: oddsOf(chance) }),
        }),
      ),
    ],
    from: base?.region ?? null,
    orders: { armies, goals, to: goal?.region ?? null, onLift: choose, onAim: aim },
    ends,
    panel: (
      <>
        {!goal && <LastStrike news={game.news} />}
        {choice}
        {!goal && <p className={styles.note}>{t('conquests', { count: conquestsLeft(war) })}</p>}
        {!goal && isCornered(game, game.turn) && <p className={styles.note}>{t('tireless')}</p>}
        {base && (
          <Cancel
            onClick={() => {
              if (goal) setTo(null);
              else if (isMarching) setMarching(false);
              else choose(null);
            }}
          />
        )}
        {!base && prayers}
      </>
    ),
  };
}

function Cancel({ onClick }: { onClick: () => void }) {
  const t = useTranslations('pallas');
  return (
    <Button variant="quiet" icon={<CloseIcon size={20} />} onClick={onClick}>
      {t('cancel')}
    </Button>
  );
}

/** One end of an order: whose zone it is, what land, and what stands there. */
function Side({ game, zone, children }: { game: Game; zone: Zone; children: ReactNode }) {
  const t = useTranslations('pallas');
  const nameOf = useNames(game);
  return (
    <span className={styles.side}>
      <Crest patron={zone.owner === null ? 'grey' : patronOf(game, zone.owner)} size={16} />
      <span className={styles.unseen}>{nameOf(zone.owner)}</span>
      <span>
        <strong>{t(`lands.${landOf(game, zone.region)}`)}</strong>
        <small>{children}</small>
      </span>
    </span>
  );
}

/** Offers another player a truce. A computer answers at once, and a person on whichever screen. */
function Parley({
  game,
  act,
  asking,
  partners,
  onBack,
}: Pick<DockProps, 'game' | 'act' | 'asking'> & {
  partners: readonly number[];
  onBack: () => void;
}) {
  const t = useTranslations('pallas');
  const nameOf = useNames(game);
  const [asked, setAsked] = useState<{ player: number; refused: boolean } | null>(null);

  function answer(player: number, isAgreed: boolean) {
    if (isAgreed) {
      act({ type: 'truce', with: player });
      onBack();
    } else setAsked({ player, refused: true });
  }
  async function ask(player: number) {
    if (asking?.isComputer(player) ?? game.players[player]?.bot) {
      answer(player, wantsTruce(game, player, game.turn));
      return;
    }
    setAsked({ player, refused: false });
    if (!asking) return;
    const isAgreed = await asking.ask({ type: 'truce', with: player });
    if (isAgreed) onBack();
    else setAsked(isAgreed === null ? null : { player, refused: true });
  }
  if (asked && !asked.refused && asking) {
    return (
      <Waiting
        game={game}
        on={asked.player}
        onCancel={() => {
          asking.withdraw();
          setAsked(null);
        }}
      />
    );
  }
  if (asked && !asked.refused) {
    return (
      <Offer
        game={game}
        offer={{ type: 'truce', with: asked.player }}
        onAnswer={(isAgreed) => answer(asked.player, isAgreed)}
      />
    );
  }
  return (
    <>
      <p role="status">
        {asked ? t('truce.refused', { name: nameOf(asked.player) }) : t('truce.choose')}
      </p>
      <div className={styles.favors}>
        {partners.map((player) => (
          <Button
            key={player}
            variant="quiet"
            icon={<Crest patron={patronOf(game, player)} size={16} />}
            disabled={asked?.player === player}
            onClick={() => void ask(player)}
          >
            {nameOf(player)}
          </Button>
        ))}
      </div>
      <Cancel onClick={onBack} />
    </>
  );
}

/** Dice beyond these are only counted. */
const MOST_DICE = 36;
/** With more dice than this they are drawn small. */
const FEW_DICE = 6;

/** What both sides just threw. */
function LastStrike({ news }: { news: readonly News[] }) {
  const t = useTranslations('pallas');
  const struck = news.find((each) => each.kind === 'struck');
  if (!struck) return null;
  const { attack, defence, totals, victim } = struck;
  const isTaken = isWon(...totals, victim);
  const size = Math.max(attack.length, defence.length) > FEW_DICE ? 16 : 26;
  return (
    <div className={styles.strike}>
      {(
        [
          ['attackDice', attack, totals[0], isTaken],
          ['defenceDice', defence, totals[1], !isTaken],
        ] as const
      ).map(([side, dice, total, isWinner]) => {
        const bonus = total - dice.reduce((sum, value) => sum + value, 0);
        return (
          <div
            key={side}
            role="img"
            aria-label={t(side, { total, dice: dice.join(', ') })}
            data-winner={isWinner}
          >
            <strong>{total}</strong>
            <span className={styles.dice}>
              {dice.slice(0, MOST_DICE).map((value, index) => (
                <DieIcon key={index} value={value} size={size} />
              ))}
              {dice.length > MOST_DICE && <small>… ×{dice.length}</small>}
              {bonus > 0 && <small>+{bonus}</small>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** How land that was shared in peace came to belong to one of them. */
function Contests({ game }: { game: Game }) {
  const nameOf = useNames(game);
  const t = useTranslations('pallas');
  const contests = game.war?.contests ?? [];
  if (contests.length === 0) return null;
  return (
    <ul className={styles.contests} aria-label={t('contests')}>
      {contests.map(({ region, before, after, winner }) => (
        <li key={region}>
          <span>{t(`lands.${landOf(game, region)}`)}</span>
          {before.map(
            (count, player) =>
              count > 0 && (
                <span
                  key={player}
                  data-patron={patronOf(game, player)}
                  data-winner={player === winner}
                >
                  <SignIcon of={patronOf(game, player)} size={16} />
                  {t('fought', {
                    name: nameOf(player),
                    before: count,
                    after: after[player] ?? 0,
                  })}
                </span>
              ),
          )}
        </li>
      ))}
    </ul>
  );
}

/** How it ended. `onAgain` is left out for those who wait for someone else to go on. */
export function Verdict({ game, onAgain }: { game: Game; onAgain?: (() => void) | undefined }) {
  const nameOf = useNames(game);
  const t = useTranslations('pallas');
  const format = useFormatter();
  const { outcome } = game;
  if (!outcome) return null;
  const { winner, reason } = outcome;
  const others = game.players.flatMap((_, player) => (player === winner ? [] : [nameOf(player)]));
  return (
    <>
      <p>
        {winner !== null && <strong>{t('wins', { name: nameOf(winner) })} </strong>}
        {t(`endings.${reason}`, { others: format.list(others) })}
      </p>
      {onAgain && <Button onClick={onAgain}>{t('newGame')}</Button>}
    </>
  );
}
