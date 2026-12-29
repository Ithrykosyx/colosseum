import { useId, useState, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { AppHeader } from '@colosseum/ui/components/AppHeader';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { Seats } from '@colosseum/ui/components/Seats';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { LockIcon } from '@colosseum/ui/icons/icons';
import { FORGE_ICONS, MedalIcon } from '@colosseum/ui/icons/vulcanIcons';
import type { Challenge, Seat } from '@/vulcan/challenge';
import type { Block } from '@/vulcan/engine/blocks';
import { castle, PLANS, STUFFS, type Stuff } from '@/vulcan/engine/castles';
import { HARDNESSES, sketch, type Hardness } from '@/vulcan/engine/chaos';
import { CHAPTERS, LEVELS, sanctuary, stack, treasury } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import { CYCLOPES, type Medal } from '@/vulcan/engine/match';
import { POWERS, type Power } from '@/vulcan/engine/weapons';
import { Elevation } from '@/vulcan/Elevation';
import { Mountain } from '@/vulcan/Mountain';
import { CONTESTS, isOpen, honorsStore, type Contest } from '@/vulcan/save';
import { NUMERALS, WeaponIcon } from '@/vulcan/signs';
import styles from '@/vulcan/Vulcan.module.css';

const TABS = ['campaign', 'duel', 'games', 'chaos'] as const;
export type Tab = (typeof TABS)[number];

const TAB_ICONS: Record<Tab, ReactNode> = {
  campaign: <FORGE_ICONS.orders colored size={34} />,
  duel: <FORGE_ICONS.castles colored size={34} />,
  games: <FORGE_ICONS.games colored size={34} />,
  chaos: <FORGE_ICONS.chaos colored size={34} />,
};

type Play = (challenge: Challenge) => void;
type Make = () => readonly Block[];

const CONTEST_BLOCKS: Record<Contest, Make> = { spoils: treasury, vigil: sanctuary, tongs: stack };
/** One of the many that each could be. */
const CHAOS_BLOCKS: Record<Hardness, Make> = {
  ember: () => sketch(3, 'ember'),
  flame: () => sketch(5, 'flame'),
  inferno: () => sketch(8, 'inferno'),
};
const CASTLE_BLOCKS: Record<Stuff, readonly Make[]> = {
  timber: Array.from({ length: PLANS }, (_, plan) => () => castle(plan, 'timber')),
  marble: Array.from({ length: PLANS }, (_, plan) => () => castle(plan, 'marble')),
};

interface MenuProps {
  tab: Tab;
  onTab: (tab: Tab) => void;
  onPlay: Play;
}

export function Menu({ tab, onTab, onPlay }: MenuProps) {
  const t = useTranslations('vulcan');
  const Chosen = { campaign: Campaign, duel: Duel, games: Contests, chaos: Chaos }[tab];
  return (
    <div className={styles.page}>
      <AppHeader app="vulcan" />
      <main className={styles.menu}>
        <div className={styles.front}>
          <Mountain />
          <p key={tab} data-motion="shown">
            {t(`modeHints.${tab}`)}
          </p>
          <nav className={styles.tabs} aria-label={t('modes')}>
            {TABS.map((each) => (
              <button
                key={each}
                type="button"
                aria-current={each === tab ? 'page' : undefined}
                onClick={() => onTab(each)}
              >
                {TAB_ICONS[each]}
                {t(`mode.${each}`)}
              </button>
            ))}
          </nav>
        </div>
        <div key={tab} className={styles.chosen} data-motion="shown">
          <Chosen onPlay={onPlay} />
        </div>
      </main>
    </div>
  );
}

function Campaign({ onPlay }: { onPlay: Play }) {
  const t = useTranslations('vulcan');
  return (
    <>
      <button type="button" className={styles.lesson} onClick={() => onPlay({ mode: 'lesson' })}>
        <FORGE_ICONS.anvil colored size={40} />
        <span>
          <strong>{t('lesson')}</strong>
          <small>{t('lessonHint')}</small>
        </span>
      </button>
      <Chapter place="greece" first={0} ids={CHAPTERS[0]} onPlay={onPlay} />
      <Chapter place="rome" first={CHAPTERS[0].length} ids={CHAPTERS[1]} onPlay={onPlay} />
    </>
  );
}

interface ChapterProps {
  place: 'greece' | 'rome';
  /** How many levels there are before it. */
  first: number;
  ids: (typeof CHAPTERS)[number];
  onPlay: Play;
}

function Chapter({ place, first, ids, onPlay }: ChapterProps) {
  const t = useTranslations('vulcan');
  const id = useId();
  const honors = honorsStore.useValue();
  // A better medal counts as every lesser one, too.
  const won = (medal: Medal) => ids.filter((each) => (honors.medals[each] ?? 0) >= medal).length;
  const counted = ([1, 2, 3] as const).filter((medal) => medal === 3 || won(medal) < ids.length);
  return (
    <section className={styles.chapter} aria-labelledby={id}>
      <header>
        <h2 id={id}>
          <span>{t('chapter', { number: place === 'greece' ? 'I' : 'II' })}</span>{' '}
          {t(`chapters.${place}`)}
        </h2>
        <ul className={styles.won}>
          {counted.map((medal) => (
            <li key={medal}>
              <MedalIcon place={medal} size={26} />
              {t('medalCount', {
                count: won(medal),
                all: ids.length,
                medal: t(`medals.${medal}`),
              })}
            </li>
          ))}
        </ul>
      </header>
      <ol className={styles.levels} data-place={place}>
        {ids.map((each, index) => {
          const level = first + index;
          const { blocks, powers = [] } = nth(LEVELS, level);
          const medal = honors.medals[each];
          const open = isOpen(honors, level);
          return (
            <li key={each}>
              <button
                type="button"
                disabled={!open}
                onClick={() => onPlay({ mode: 'campaign', level })}
              >
                <span className={styles.view}>
                  <Elevation make={blocks} />
                  <span className={styles.numeral} aria-hidden="true">
                    {NUMERALS[index]}
                  </span>
                  {powers.length > 0 && (
                    <span className={styles.powers}>
                      {powers.map((power) =>
                        open ? (
                          <WeaponIcon key={power} of={power} size={22} />
                        ) : (
                          <FORGE_ICONS.secret key={power} colored size={22} />
                        ),
                      )}
                    </span>
                  )}
                </span>
                <strong>{t(`levels.${each}`)}</strong>
                {open ? (
                  <MedalIcon place={medal ?? 1} won={medal !== undefined} size={30} />
                ) : (
                  <LockIcon size={24} />
                )}
                <span className={styles.unseen}>
                  {!open ? t('locked') : medal ? t(`medals.${medal}`) : t('noMedal')}
                  {powers.length > 0 &&
                    `. ${
                      open
                        ? t('lent', {
                            names: powers.map((power) => t(`weapons.${power}`)).join(', '),
                          })
                        : t('lentSecret', { count: powers.length })
                    }`}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** A picture to choose something by. */
function Scene({ make }: { make: Make }) {
  return (
    <span className={styles.scene}>
      <Elevation make={make} />
    </span>
  );
}

function Begin({ onBegin }: { onBegin: () => void }) {
  const t = useTranslations('vulcan');
  return (
    <Button variant="grand" icon={<FORGE_ICONS.hammer />} onClick={onBegin}>
      {t('begin')}
    </Button>
  );
}

const ANY = 'any';

function Duel({ onPlay }: { onPlay: Play }) {
  const t = useTranslations('vulcan');
  const tSeats = useTranslations('seats');
  const [bots, setBots] = useState<readonly [boolean, boolean]>([false, true]);
  const [powers, setPowers] = useState<readonly [Power, Power]>(['bolt', 'moon']);
  const [stuff, setStuff] = useState<Stuff>('timber');
  const [plan, setPlan] = useState(ANY);

  const swap = <T,>([one, two]: readonly [T, T], index: number, to: T): [T, T] =>
    index === 0 ? [to, two] : [one, to];

  return (
    <div className={styles.form}>
      <div className={styles.sides}>
        {([0, 1] as const).map((index) => {
          const name = t(`players.${index}`);
          return (
            <Card key={index} title={name}>
              <ChoiceGroup
                hideLegend
                legend={tSeats('playedBy', { name })}
                layout="columns"
                options={(['person', 'homunculus'] as const).map((value) => ({
                  value,
                  label: tSeats(value),
                }))}
                value={bots[index] ? 'homunculus' : 'person'}
                onChange={(kind) => setBots(swap(bots, index, kind === 'homunculus'))}
              />
              <div className={styles.power}>
                <WeaponIcon of={powers[index]} size={56} />
                <p>{t(`weaponHints.${powers[index]}`)}</p>
              </div>
              <SelectField
                hideLabel
                label={t('powerOf', { name })}
                value={powers[index]}
                options={POWERS.map((value) => ({
                  value,
                  label: t(`weapons.${value}`),
                  icon: <WeaponIcon of={value} />,
                }))}
                onChange={(power) => setPowers(swap(powers, index, power))}
              />
            </Card>
          );
        })}
      </div>
      <ChoiceGroup
        legend={t('stuff')}
        layout="columns"
        options={STUFFS.map((value) => ({
          value,
          label: t(`stuffs.${value}`),
          hint: t(`stuffHints.${value}`),
        }))}
        value={stuff}
        onChange={setStuff}
      />
      <ChoiceGroup
        legend={t('castle')}
        layout="columns"
        options={[
          {
            value: ANY,
            label: t('anyCastle'),
            picture: (
              <span className={styles.scene}>
                <FORGE_ICONS.chaos colored size={64} />
              </span>
            ),
          },
          ...CASTLE_BLOCKS[stuff].map((make, index) => ({
            value: String(index),
            label: t('castleNumber', { number: nth(NUMERALS, index) }),
            picture: <Scene make={make} />,
          })),
        ]}
        value={plan}
        onChange={setPlan}
      />
      <Begin
        onBegin={() =>
          onPlay({
            mode: 'duel',
            stuff,
            plan: plan === ANY ? Math.floor(Math.random() * PLANS) : Number(plan),
            players: [
              { bot: bots[0], powers: [powers[0]] },
              { bot: bots[1], powers: [powers[1]] },
            ],
          })
        }
      />
    </div>
  );
}

interface PartyProps {
  seats: readonly Seat[];
  onSeats: (seats: Seat[]) => void;
  onBegin: () => void;
  /** What there is to choose besides. */
  children: ReactNode;
}

/** Who takes part, beside what they are going to play. */
function Party({ seats, onSeats, onBegin, children }: PartyProps) {
  const t = useTranslations('vulcan');
  const nameOf = ({ cyclops }: Seat) => t(`players.${cyclops}`);

  function add() {
    const cyclops = CYCLOPES.find((each) => !seats.some((seat) => seat.cyclops === each));
    if (cyclops !== undefined) onSeats([...seats, { cyclops, bot: true }]);
  }

  return (
    <div className={styles.party}>
      <Seats
        seats={seats}
        keyOf={({ cyclops }) => cyclops}
        nameOf={nameOf}
        show={(seat) => (
          <span className={styles.seat} data-player={seat.cyclops}>
            <span className={styles.crest} aria-hidden="true">
              {NUMERALS[seat.cyclops]}
            </span>
            {nameOf(seat)}
          </span>
        )}
        least={1}
        most={CYCLOPES.length}
        onChange={onSeats}
        onAdd={add}
      />
      <Card>
        <div className={styles.form}>
          {children}
          <Begin onBegin={onBegin} />
        </div>
      </Card>
    </div>
  );
}

const ALONE: readonly Seat[] = [{ cyclops: 0, bot: false }];

function Contests({ onPlay }: { onPlay: Play }) {
  const t = useTranslations('vulcan');
  const { best } = honorsStore.useValue();
  const [contest, setContest] = useState<Contest>('spoils');
  const [seats, setSeats] = useState(ALONE);
  const most = best[contest];
  const isAlone = seats.length === 1 && !nth(seats, 0).bot;
  return (
    <Party
      seats={seats}
      onSeats={setSeats}
      onBegin={() => onPlay({ mode: 'games', contest, seats })}
    >
      <ChoiceGroup
        legend={t('game')}
        options={CONTESTS.map((value) => ({
          value,
          label: t(`games.${value}`),
          hint: t(`gameHints.${value}`),
          picture: <Scene make={CONTEST_BLOCKS[value]} />,
        }))}
        value={contest}
        onChange={setContest}
      />
      {most !== undefined && isAlone && <p>{t('best', { count: most })}</p>}
    </Party>
  );
}

function Chaos({ onPlay }: { onPlay: Play }) {
  const t = useTranslations('vulcan');
  const [hardness, setHardness] = useState<Hardness>('ember');
  const [seats, setSeats] = useState(ALONE);
  return (
    <Party
      seats={seats}
      onSeats={setSeats}
      onBegin={() => onPlay({ mode: 'chaos', hardness, seats })}
    >
      <ChoiceGroup
        legend={t('hardness')}
        options={HARDNESSES.map((value) => ({
          value,
          label: t(`hardnesses.${value}`),
          hint: t(`hardnessHints.${value}`),
          picture: <Scene make={CHAOS_BLOCKS[value]} />,
        }))}
        value={hardness}
        onChange={setHardness}
      />
    </Party>
  );
}
