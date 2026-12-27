import { Fragment, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { ChevronIcon, LaurelIcon } from '@colosseum/ui/icons/icons';
import {
  GOD_ICONS,
  GOOD_ICONS,
  HopliteIcon,
  LAND_ICONS,
  PIECE_ICONS,
  RULE_ICONS,
  WolfIcon,
} from '@colosseum/ui/icons/pallasIcons';
import { LIMITS, MOST_DRILL, PIECES, POINTS, PRICES } from '@/pallas/engine/state';
import { GODS, GOLDEN, GOODS, HEAD_START, LANDS, RANGES, YIELD } from '@/pallas/engine/tiles';
import { GREY, WAR } from '@/pallas/engine/war';
import { numberName, useGoods } from '@/pallas/news';
import styles from '@/pallas/Pallas.module.css';

type Icon = (props: { size?: number; colored?: boolean }) => ReactNode;

/** What is written on the scroll: rules that belong together, each beside a picture of it. */
const PEACE = {
  land: {
    lay: RULE_ICONS.tile,
    claim: RULE_ICONS.walls,
    fields: RULE_ICONS.field,
    lakes: RULE_ICONS.lake,
  },
  yields: { numbers: RULE_ICONS.dice, estates: RULE_ICONS.estate, temples: RULE_ICONS.temple },
  growth: {
    roads: PIECE_ICONS.road,
    limits: RULE_ICONS.ramp,
    trade: RULE_ICONS.scales,
    soldiers: HopliteIcon,
    last: RULE_ICONS.hourglass,
  },
} as const satisfies Record<string, Record<string, Icon>>;
const WAGED = {
  before: {
    muster: RULE_ICONS.helmet,
    lead: LaurelIcon,
    worth: RULE_ICONS.scales,
    grey: WolfIcon,
    sea: RULE_ICONS.ship,
  },
  turn: {
    levy: HopliteIcon,
    strike: RULE_ICONS.swords,
    ramp: RULE_ICONS.ramp,
    wounds: RULE_ICONS.wounds,
    cornered: RULE_ICONS.endless,
    march: RULE_ICONS.march,
    truce: RULE_ICONS.truce,
  },
  end: { win: RULE_ICONS.flag, back: WolfIcon },
} as const satisfies Record<string, Record<string, Icon>>;

const entries = <T extends object>(from: T) => Object.entries(from) as [keyof T, T[keyof T]][];

/** Each of them in a word. */
const TURN = {
  roll: RULE_ICONS.dice,
  play: RULE_ICONS.tile,
  claim: HopliteIcon,
  build: PIECE_ICONS.town,
} as const;
const WAR_TURN = {
  raise: HopliteIcon,
  strike: RULE_ICONS.swords,
  march: RULE_ICONS.march,
  outlast: LaurelIcon,
} as const;
const CHAPTERS = {
  land: RULE_ICONS.tile,
  yields: GOOD_ICONS.food,
  growth: PIECE_ICONS.city,
  before: RULE_ICONS.helmet,
  turn: RULE_ICONS.hourglass,
  end: LaurelIcon,
} as const;

export function Rules({ atWar }: { atWar: boolean }) {
  const t = useTranslations('pallas');
  const values = {
    ...POINTS,
    more: HEAD_START,
    stamina: WAR.stamina,
    ...WAR.toll,
    edgeTown: WAR.edge.town,
    edgeCity: WAR.edge.city,
    edgeQuarry: WAR.edge.quarry,
    truce: WAR.truce,
    truceFrom: WAR.truceFrom,
    least: Math.round((WAR.lead.least - 1) * 100),
    most: Math.round((WAR.lead.most - 1) * 100),
    zones: WAR.fewestZones,
    perReserve: WAR.pointsPerReserve,
    captures: GREY.mostRaids,
    leastLevy: WAR.leastLevy,
    surge: WAR.surge,
    cornered: WAR.cornered,
    returning: GREY.returning.least,
    drill: MOST_DRILL,
    extra: PIECES.extra,
    roads: LIMITS.road,
    towns: LIMITS.town,
    cities: LIMITS.city,
    armed: LIMITS.arms,
  };
  const pictures: Partial<Record<PeaceRule, ReactNode>> = {
    fields: <Yields />,
    estates: <Ranges />,
    roads: <Prices />,
  };

  const peace = (
    <Scroll key="peace" title={t('rulesPeace')}>
      <Steps of={entries(TURN).map(([step, icon]) => ({ icon, name: t(`steps.${step}`) }))} />
      <div className={styles.chapters}>
        {entries(PEACE).map(([group, rules]) => (
          <Chapter key={group} icon={CHAPTERS[group]} title={t(`chapters.${group}`)}>
            {entries<Record<string, Icon>>(rules).map(([rule, Icon]) => (
              <Fragment key={rule}>
                <Rule
                  icon={<Icon size={28} colored />}
                  title={t(`peace.${rule as PeaceRule}.title`)}
                  text={t(`peace.${rule as PeaceRule}.text`, values)}
                />
                {pictures[rule as PeaceRule]}
              </Fragment>
            ))}
          </Chapter>
        ))}
      </div>
    </Scroll>
  );
  const war = (
    <Scroll key="war" title={t('rulesWar')}>
      <Steps
        of={entries(WAR_TURN).map(([step, icon]) => ({ icon, name: t(`warSteps.${step}`) }))}
      />
      <div className={styles.chapters}>
        {entries(WAGED).map(([group, rules]) => (
          <Chapter key={group} icon={CHAPTERS[group]} title={t(`chapters.${group}`)}>
            {entries<Record<string, Icon>>(rules).map(([rule, Icon]) => (
              <Rule
                key={rule}
                icon={<Icon size={28} colored />}
                title={t(`war.${rule as WarRule}.title`)}
                text={t(`war.${rule as WarRule}.text`, values)}
              />
            ))}
          </Chapter>
        ))}
      </div>
    </Scroll>
  );
  return (
    <div className={styles.scrolls}>
      {atWar ? [war, peace] : [peace, war]}
      <details className={`${styles.scroll} ${styles.folded}`}>
        <summary>
          <RULE_ICONS.temple size={28} colored />
          <strong>{t('godsTitle')}</strong>
          <ChevronIcon size={22} />
        </summary>
        <div className={styles.gods}>
          {GODS.map((god) => {
            const Icon = GOD_ICONS[god];
            return (
              <Rule
                key={god}
                icon={<Icon size={28} colored />}
                title={t(`gods.${god}.name`)}
                text={t(`gods.${god}.power`)}
              />
            );
          })}
        </div>
      </details>
    </div>
  );
}
type KeysOfEach<T> = T extends unknown ? keyof T : never;
type PeaceRule = KeysOfEach<(typeof PEACE)[keyof typeof PEACE]>;
type WarRule = KeysOfEach<(typeof WAGED)[keyof typeof WAGED]>;

function Scroll({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.scroll}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

/** What the whole of it comes down to. */
function Steps({ of }: { of: readonly { icon: Icon; name: string }[] }) {
  return (
    <ol className={styles.steps}>
      {of.map(({ icon: Icon, name }) => (
        <li key={name}>
          <Icon size={30} colored />
          {name}
        </li>
      ))}
    </ol>
  );
}

function Chapter(props: { icon: Icon; title: string; children: ReactNode }) {
  const { icon: Icon, title, children } = props;
  return (
    <section className={styles.chapter}>
      <h4>
        <span aria-hidden="true">
          <Icon size={22} colored />
        </span>
        {title}
      </h4>
      {children}
    </section>
  );
}

function Rule({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className={styles.rule}>
      <span>{icon}</span>
      <div>
        <h5>{title}</h5>
        <p>{text}</p>
      </div>
    </div>
  );
}

function Yields() {
  const t = useTranslations('pallas');
  return (
    <ul className={styles.prices}>
      {LANDS.map((land) => {
        const Icon = LAND_ICONS[land];
        const Good = GOOD_ICONS[YIELD[land]];
        return (
          <li key={land}>
            <Icon size={28} colored />
            <strong>{t(`lands.${land}`)}</strong>
            <span>
              {t(`goods.${YIELD[land]}`)}
              <Good size={20} colored />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** What a closed region's own number can be. */
function Ranges() {
  const t = useTranslations('pallas');
  return (
    <div className={styles.ranges}>
      <table>
        <thead>
          <tr>
            <th scope="col">{t('size')}</th>
            <th scope="col">{t('itsNumber')}</th>
          </tr>
        </thead>
        <tbody>
          {RANGES.toReversed().map(({ tiles, from, to }) => (
            <tr key={tiles}>
              <th scope="row">{t('tilesFrom', { count: tiles })}</th>
              <td>
                <div>
                  {' '}
                  {Array.from({ length: 10 }, (_, index) => index + 2).map((number) => (
                    <span key={number} data-out={number < from || number > to || number === GOLDEN}>
                      {numberName(number)}
                    </span>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>{t('pair', { pair: numberName(2) })}</p>
    </div>
  );
}

function Prices() {
  const t = useTranslations('pallas');
  const goods = useGoods();
  return (
    <ul className={styles.prices}>
      {(['road', 'town', 'city', 'arms'] as const).map((piece) => {
        const Icon = PIECE_ICONS[piece];
        return (
          <li key={piece}>
            <Icon size={28} colored />
            <strong>{t(`pieces.${piece}`)}</strong>
            <span role="img" aria-label={goods(PRICES[piece])}>
              {GOODS.flatMap((good) => {
                const Good = GOOD_ICONS[good];
                return Array.from({ length: PRICES[piece][good] }, (_, index) => (
                  <Good key={`${good}${index}`} size={20} colored />
                ));
              })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
