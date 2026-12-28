'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { APPS } from '@colosseum/core/apps';
import { AiKeyForm } from '@colosseum/ui/components/AiKeyForm';
import { AppIcon } from '@colosseum/ui/components/AppIcon';
import { BackLink } from '@colosseum/ui/components/BackLink';
import { Badge } from '@colosseum/ui/components/Badge';
import { Button } from '@colosseum/ui/components/Button';
import { Calendar } from '@colosseum/ui/components/Calendar';
import { Card } from '@colosseum/ui/components/Card';
import { Checkbox } from '@colosseum/ui/components/Checkbox';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { ColorField } from '@colosseum/ui/components/ColorField';
import { ConfirmButton } from '@colosseum/ui/components/ConfirmButton';
import { Disclosure } from '@colosseum/ui/components/Disclosure';
import { Drawer } from '@colosseum/ui/components/Drawer';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { Invitation } from '@colosseum/ui/components/Invitation';
import { ListRow } from '@colosseum/ui/components/ListRow';
import { Meander } from '@colosseum/ui/components/Meander';
import { NumberField } from '@colosseum/ui/components/NumberField';
import { Panel } from '@colosseum/ui/components/Panel';
import { RoomEntry } from '@colosseum/ui/components/RoomEntry';
import { RoomStatus } from '@colosseum/ui/components/RoomStatus';
import { FoldedScroll, Rule, Scroll, Scrolls } from '@colosseum/ui/components/Scroll';
import { Seats } from '@colosseum/ui/components/Seats';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { Slider } from '@colosseum/ui/components/Slider';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { TimeField } from '@colosseum/ui/components/TimeField';
import { ToggleGroup } from '@colosseum/ui/components/ToggleGroup';
import { Unfold } from '@colosseum/ui/components/Unfold';
import { ArtemisLogo } from '@colosseum/ui/icons/ArtemisLogo';
import {
  ColumnIcon,
  ICONS,
  LaurelIcon,
  MoonIcon,
  NikeIcon,
  SunIcon,
} from '@colosseum/ui/icons/icons';
import { GOD_ICONS, GOOD_ICONS, LAND_ICONS, PIECE_ICONS } from '@colosseum/ui/icons/pallasIcons';
import { SIGIL_ICONS, TRIVIA_ICONS } from '@colosseum/ui/icons/triviaIcons';
import { BLOCK_ICONS, FORGE_ICONS, POWER_ICONS } from '@colosseum/ui/icons/vulcanIcons';
import styles from '@/hub/Gallery.module.css';
import { Shore } from '@/pallas/Shore';

const ROOM = 'BCDFGH';
const GODS = ['artemis', 'apollo', 'athena'] as const;

export function Gallery() {
  const t = useTranslations('gallery');
  const tAccess = useTranslations('quickAccess');
  const [name, setName] = useState('');
  const [level, setLevel] = useState(1);
  const [god, setGod] = useState<(typeof GODS)[number]>('artemis');
  const [night, setNight] = useState(true);
  const [columns, setColumns] = useState(80);
  const [color, setColor] = useState('#e0b252');
  const [chosen, setChosen] = useState<(typeof GODS)[number][]>(['artemis', 'athena']);
  const [seats, setSeats] = useState<{ god: (typeof GODS)[number]; bot: boolean }[]>([
    { god: 'artemis', bot: false },
    { god: 'apollo', bot: true },
  ]);
  const [day, setDay] = useState('2026-12-24');
  const [time, setTime] = useState('21:30');
  const [unfolded, setUnfolded] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(true);

  /** Keyed by file name in packages/ui/src/components; a test fails if one is left out. */
  const previews: Record<string, ReactNode> = {
    Button: (
      <>
        <Button>{t('sampleAction')}</Button>
        <Button variant="quiet">{t('sampleQuiet')}</Button>
        <Button disabled>{t('sampleDisabled')}</Button>
        <Button variant="grand" icon={<ColumnIcon />}>
          {t('sampleGrand')}
        </Button>
      </>
    ),
    IconButton: (
      <>
        {(['plain', 'round', 'quiet'] as const).map((variant) => (
          <IconButton
            key={variant}
            variant={variant}
            label={night ? tAccess('useLight') : tAccess('useDark')}
            icon={night ? <SunIcon size={20} /> : <MoonIcon size={20} />}
            onClick={() => setNight(!night)}
          />
        ))}
      </>
    ),
    BackLink: <BackLink />,
    Card: (
      <Card title={t('samplePanel')}>
        <p>{t('sampleCardText')}</p>
      </Card>
    ),
    Disclosure: (
      <Disclosure title={t('sampleDisclosure')}>
        <p>{t('sampleCardText')}</p>
      </Disclosure>
    ),
    Badge: <Badge>{t('sampleDisabled')}</Badge>,
    StatusMessage: (
      <>
        <StatusMessage tone="info">{t('info')}</StatusMessage>
        <StatusMessage tone="success">{t('success')}</StatusMessage>
        <StatusMessage tone="danger">{t('danger')}</StatusMessage>
      </>
    ),
    TextField: (
      <TextField
        label={t('sampleField')}
        hint={t('sampleFieldHint')}
        value={name}
        onChange={setName}
      />
    ),
    NumberField: (
      <NumberField
        label={t('sampleNumber')}
        value={columns}
        min={1}
        max={240}
        onChange={setColumns}
      />
    ),
    ColorField: <ColorField label={t('sampleColor')} value={color} onChange={setColor} />,
    TimeField: <TimeField label={t('sampleTime')} value={time} onChange={setTime} />,
    Slider: (
      <Slider
        label={t('sampleSlider')}
        value={level}
        min={0}
        max={3}
        step={0.1}
        onChange={setLevel}
      />
    ),
    ChoiceGroup: (
      <ChoiceGroup
        legend={t('sampleChoice')}
        options={GODS.map((value) => ({ value, label: t(value) }))}
        value={god}
        onChange={setGod}
      />
    ),
    SelectField: (
      <SelectField
        label={t('sampleChoice')}
        options={GODS.map((value) => ({ value, label: t(value) }))}
        value={god}
        onChange={setGod}
      />
    ),
    Invitation: <Invitation app="pallas" code={ROOM} url={() => location.href} art={<Shore />} />,
    RoomEntry: <RoomEntry onEnter={() => undefined} />,
    RoomStatus: <RoomStatus code={ROOM} link="lost" />,
    Seats: (
      <Seats
        seats={seats}
        keyOf={(seat) => seat.god}
        nameOf={(seat) => t(seat.god)}
        show={(seat) => t(seat.god)}
        least={1}
        most={GODS.length}
        onChange={setSeats}
        onAdd={() =>
          setSeats([
            ...seats,
            ...GODS.filter((each) => !seats.some((seat) => seat.god === each))
              .slice(0, 1)
              .map((each) => ({ god: each, bot: true })),
          ])
        }
      />
    ),
    ToggleGroup: (
      <ToggleGroup
        legend={t('sampleToggles')}
        options={GODS.map((value) => ({ value, label: t(value) }))}
        selected={chosen}
        onToggle={(value) =>
          setChosen(
            chosen.includes(value) ? chosen.filter((each) => each !== value) : [...chosen, value],
          )
        }
      />
    ),
    ConfirmButton: (
      <ConfirmButton
        label={t('sampleConfirm')}
        question={t('sampleConfirmSure')}
        cancel={t('sampleConfirmCancel')}
        onConfirm={() => setChosen([])}
      />
    ),
    Calendar: <Calendar today="2026-12-24" selected={day} onSelect={setDay} />,
    Checkbox: <Checkbox label={t('sampleCheckbox')} checked={night} onChange={setNight} />,
    Unfold: (
      <>
        <Checkbox label={t('sampleUnfold')} checked={unfolded} onChange={setUnfolded} />
        <Unfold show={unfolded}>
          <p>{t('sampleCardText')}</p>
        </Unfold>
      </>
    ),
    ListRow: (
      <ListRow
        icon={<LaurelIcon size={40} />}
        title={t('sampleField')}
        text={t('sampleRowText')}
        action={<Badge>{t('sampleDisabled')}</Badge>}
      />
    ),
    AppIcon: APPS.map((app) => <AppIcon key={app.id} app={app.id} />),
    Meander: <Meander />,
    Panel: panelOpen ? (
      <Panel
        title={t('samplePanel')}
        closeLabel={tAccess('closePanel')}
        onClose={() => setPanelOpen(false)}
      >
        <p>{t('samplePanelText')}</p>
      </Panel>
    ) : (
      <Button variant="quiet" onClick={() => setPanelOpen(true)}>
        {t('samplePanel')}
      </Button>
    ),
    Drawer: (
      <div className={styles.frame}>
        <Drawer
          side="left"
          title={t('samplePanel')}
          icon={<NikeIcon />}
          open={drawerOpen}
          onToggle={() => setDrawerOpen(!drawerOpen)}
        >
          <p>{t('sampleCardText')}</p>
        </Drawer>
      </div>
    ),
    Scroll: (
      <Scrolls>
        <Scroll title={t('samplePanel')}>
          <Rule icon={LaurelIcon} title={t('sampleAction')} text={t('sampleCardText')} />
        </Scroll>
        <FoldedScroll icon={LaurelIcon} title={t('sampleDisclosure')}>
          <Rule icon={ColumnIcon} title={t('sampleAction')} text={t('sampleCardText')} />
        </FoldedScroll>
      </Scrolls>
    ),
    AiKeyForm: <AiKeyForm />,
  };

  return (
    <main className={styles.page}>
      <BackLink />
      <h1>{t('title')}</h1>
      <p className={styles.intro}>{t('intro')}</p>

      <h2>{t('components')}</h2>
      <div className={styles.grid}>
        {Object.entries(previews).map(([component, preview]) => (
          <section key={component} className={styles.card} aria-label={component}>
            <h3>
              <code>{component}</code>
            </h3>
            <div className={styles.sample}>{preview}</div>
          </section>
        ))}
      </div>

      <h2>{t('icons')}</h2>
      <ul className={styles.icons}>
        {Object.entries({
          ArtemisLogo,
          ...ICONS,
          ...GOOD_ICONS,
          ...LAND_ICONS,
          ...PIECE_ICONS,
          ...GOD_ICONS,
          ...BLOCK_ICONS,
          ...FORGE_ICONS,
          ...POWER_ICONS,
          ...TRIVIA_ICONS,
          ...Object.fromEntries(SIGIL_ICONS.map((Sigil, i) => [`sigil${i}`, Sigil])),
        }).map(([icon, Icon]) => (
          <li key={icon}>
            <Icon size={36} />
            <code>{icon}</code>
          </li>
        ))}
      </ul>
    </main>
  );
}
