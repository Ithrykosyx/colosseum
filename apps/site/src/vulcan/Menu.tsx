import { useState, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { AppHeader } from '@colosseum/ui/components/AppHeader';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { LockIcon } from '@colosseum/ui/icons/icons';
import { FORGE_ICONS, MedalIcon } from '@colosseum/ui/icons/vulcanIcons';
import { MOST_PLAYERS, type Challenge } from '@/vulcan/challenge';
import { PLANS, STUFFS, type Stuff } from '@/vulcan/engine/castles';
import { HARDNESSES, type Hardness } from '@/vulcan/engine/chaos';
import { LEVEL_IDS } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import { POWERS, type Power } from '@/vulcan/engine/weapons';
import { CONTESTS, isOpen, honorsStore, type Contest } from '@/vulcan/save';
import { NUMERALS, WEAPON_ICONS } from '@/vulcan/signs';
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
        <div key={tab} className={styles.chosen} data-motion="shown">
          <p>{t(`modeHints.${tab}`)}</p>
          <Chosen onPlay={onPlay} />
        </div>
      </main>
    </div>
  );
}

function Campaign({ onPlay }: { onPlay: Play }) {
  const t = useTranslations('vulcan');
  const honors = honorsStore.useValue();
  return (
    <>
      <button type="button" className={styles.lesson} onClick={() => onPlay({ mode: 'lesson' })}>
        <FORGE_ICONS.anvil colored size={40} />
        <span>
          <strong>{t('lesson')}</strong>
          <small>{t('lessonHint')}</small>
        </span>
      </button>
      <ol className={styles.levels}>
        {LEVEL_IDS.map((id, level) => {
          const medal = honors.medals[id];
          const open = isOpen(honors, level);
          return (
            <li key={id}>
              <button
                type="button"
                disabled={!open}
                onClick={() => onPlay({ mode: 'campaign', level })}
              >
                <span className={styles.numeral} aria-hidden="true">
                  {NUMERALS[level]}
                </span>
                <strong>{t(`levels.${id}`)}</strong>
                {open ? (
                  <MedalIcon place={medal ?? 1} won={medal !== undefined} size={30} />
                ) : (
                  <LockIcon size={26} />
                )}
                <span className={styles.unseen}>
                  {!open ? t('locked') : medal ? t(`medals.${medal}`) : t('noMedal')}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </>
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
                legend={t('playedBy')}
                layout="columns"
                options={(['person', 'computer'] as const).map((value) => ({
                  value,
                  label: t(value),
                }))}
                value={bots[index] ? 'computer' : 'person'}
                onChange={(kind) => setBots(swap(bots, index, kind === 'computer'))}
              />
              <SelectField
                hideLabel
                label={t('powerOf', { name })}
                value={powers[index]}
                options={POWERS.map((value) => ({
                  value,
                  label: t(`weapons.${value}`),
                  icon: WEAPON_ICONS[value],
                }))}
                onChange={(power) => setPowers(swap(powers, index, power))}
              />
              <p>{t(`weaponHints.${powers[index]}`)}</p>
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
      <SelectField
        label={t('castle')}
        value={plan}
        options={[
          { value: ANY, label: t('anyCastle') },
          ...Array.from({ length: PLANS }, (_, index) => ({
            value: String(index),
            label: t('castleNumber', { number: nth(NUMERALS, index) }),
          })),
        ]}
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

/** How many people and computers, with room for four in all. */
function useSeats() {
  const t = useTranslations('vulcan');
  const [people, setPeople] = useState(1);
  const [computers, setComputers] = useState(0);
  const numbers = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, index) => {
      const value = String(from + index);
      return { value, label: value };
    });
  const fields = (
    <div className={styles.seats}>
      <SelectField
        label={t('people')}
        value={String(people)}
        options={numbers(1, MOST_PLAYERS)}
        onChange={(value) => {
          setPeople(Number(value));
          setComputers(Math.min(computers, MOST_PLAYERS - Number(value)));
        }}
      />
      <SelectField
        label={t('computers')}
        value={String(computers)}
        options={numbers(0, MOST_PLAYERS - people)}
        onChange={(value) => setComputers(Number(value))}
      />
    </div>
  );
  return { people, computers, fields };
}

function Contests({ onPlay }: { onPlay: Play }) {
  const t = useTranslations('vulcan');
  const { best } = honorsStore.useValue();
  const [contest, setContest] = useState<Contest>('spoils');
  const { people, computers, fields } = useSeats();
  const most = best[contest];
  return (
    <div className={styles.form}>
      <ChoiceGroup
        legend={t('game')}
        options={CONTESTS.map((value) => ({
          value,
          label: t(`games.${value}`),
          hint: t(`gameHints.${value}`),
        }))}
        value={contest}
        onChange={setContest}
      />
      {fields}
      {most !== undefined && people + computers === 1 && <p>{t('best', { count: most })}</p>}
      <Begin onBegin={() => onPlay({ mode: 'games', contest, people, computers })} />
    </div>
  );
}

function Chaos({ onPlay }: { onPlay: Play }) {
  const t = useTranslations('vulcan');
  const [hardness, setHardness] = useState<Hardness>('ember');
  const { people, computers, fields } = useSeats();
  return (
    <div className={styles.form}>
      <ChoiceGroup
        legend={t('hardness')}
        options={HARDNESSES.map((value) => ({
          value,
          label: t(`hardnesses.${value}`),
          hint: t(`hardnessHints.${value}`),
        }))}
        value={hardness}
        onChange={setHardness}
      />
      {fields}
      <Begin onBegin={() => onPlay({ mode: 'chaos', hardness, people, computers })} />
    </div>
  );
}
