'use client';

import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import { usePreferences } from '@colosseum/core/preferences';
import { BackLink } from '@colosseum/ui/components/BackLink';
import { Button } from '@colosseum/ui/components/Button';
import { Console } from '@colosseum/ui/components/Console';
import { Slider } from '@colosseum/ui/components/Slider';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { useMedia } from '@colosseum/ui/hooks/useMedia';
import styles from '@/erebus/Erebus.module.css';
import { commandsFor } from '@/erebus/commands';
import { DepthMeter } from '@/erebus/DepthMeter';
import { Game, type MapView, type Outcome, type Status } from '@/erebus/game/game';
import { ITEMS } from '@/erebus/game/items';
import { SCAN_PALETTES, TINTS, tintAt } from '@/erebus/game/palette';
import { START_DEPTH } from '@/erebus/game/terrain';
import { changeSetting, DEFAULTS, endings, rangeOf, settings } from '@/erebus/settings';
import { TactileMap } from '@/erebus/TactileMap';

/** Phones and tablets. The cave needs a keyboard and a mouse, and is not meant for them. */
const TOUCH = '(hover: none) and (pointer: coarse)';

type Screen = 'title' | 'calibration' | 'playing' | 'paused' | 'ending';

const CONTROLS = [
  ['move', 'moveKeys'],
  ['look', 'lookKeys'],
  ['hands', 'handsKeys'],
  ['lidar', 'lidarKeys'],
  ['scan', 'scanKeys'],
  ['tint', 'tintKeys'],
  ['clear', 'clearKeys'],
  ['pickUp', 'pickUpKeys'],
  ['dim', 'dimKeys'],
  ['pause', 'pauseKeys'],
] as const;

const EMPTY_HANDED: Status = {
  equipment: 'hands',
  carried: [],
  glassesOn: false,
  boxesReady: 0,
  inReach: null,
  notice: null,
  bearing: 'ahead',
  depth: START_DEPTH,
  tint: 0,
};

function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function Erebus() {
  const t = useTranslations('erebus');
  const tApp = useTranslations('apps.erebus');
  const { vision } = usePreferences();
  const isTouch = useMedia(TOUCH);
  const saved = settings.useValue();
  const { brightness, sensitivity } = saved ?? DEFAULTS;
  const seen = endings.useValue();
  const format = useFormatter();
  const [game, setGame] = useState<Game | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const [screen, setScreen] = useState<Screen>('title');
  const [status, setStatus] = useState(EMPTY_HANDED);
  const [map, setMap] = useState<MapView | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [lockFailed, setLockFailed] = useState(false);
  /** Whether opening the console is what paused the game, so that closing it goes on. */
  const [interrupted, setInterrupted] = useState(false);

  const attach = useCallback((container: HTMLDivElement) => {
    // The page arrives before it knows what it is on.
    if (window.matchMedia(TOUCH).matches) return;
    let created: Game;
    try {
      created = new Game(container, {
        onPause: () => setScreen('paused'),
        onStatus: setStatus,
        onMap: setMap,
        onBrightnessStep: (step) => {
          changeSetting('brightness', (settings.get() ?? DEFAULTS).brightness + step);
        },
        onEnding: (reached) => {
          setOutcome(reached);
          setScreen('ending');
          endings.set([...new Set([...endings.get(), reached.ending])]);
        },
      });
    } catch (error) {
      console.error('Erebus could not start', error);
      setUnsupported(true);
      return;
    }
    setGame(created);
    return () => created.dispose();
  }, []);

  useEffect(() => game?.setBrightness(brightness), [game, brightness]);
  useEffect(() => game?.setSensitivity(sensitivity), [game, sensitivity]);
  useEffect(() => game?.setVision(vision), [game, vision]);

  async function play(begin: (game: Game) => Promise<boolean>) {
    if (!game) return;
    const captured = await begin(game);
    setLockFailed(!captured);
    if (captured) setScreen('playing');
  }

  const start = () => play((current) => current.start());
  const resume = () => play((current) => current.resume());

  function onConsole(open: boolean) {
    if (open) {
      setInterrupted(screen === 'playing');
      if (screen === 'playing') game?.release();
    } else if (interrupted && screen === 'paused') void resume();
  }

  function calibrate() {
    game?.showCalibration();
    setScreen('calibration');
  }

  function leave() {
    game?.showTitle();
    setMap(null);
    setStatus(EMPTY_HANDED);
    setLockFailed(false);
    setScreen('title');
  }

  const controls = (
    <section className={styles.controls}>
      <h2>{t('controls')}</h2>
      <dl>
        {CONTROLS.map(([action, keys]) => (
          <div key={action}>
            <dt>{t(action)}</dt>
            <dd>{t(keys)}</dd>
          </div>
        ))}
        {ITEMS.filter((id) => status.carried.includes(id)).map((id) => (
          <div key={id}>
            <dt>{t(`items.${id}.use`)}</dt>
            <dd>{t(`items.${id}.keys`)}</dd>
          </div>
        ))}
      </dl>
      {status.carried.length < ITEMS.length && <p className={styles.fine}>{t('moreToFind')}</p>}
    </section>
  );
  const adjustments = (['brightness', 'sensitivity'] as const).map((name) => (
    <Slider
      key={name}
      label={t(name)}
      value={name === 'brightness' ? brightness : sensitivity}
      {...rangeOf(name)}
      onChange={(value) => changeSetting(name, value)}
    />
  ));
  const color = tintAt(SCAN_PALETTES[vision], status.tint);
  const lockWarning = lockFailed && <StatusMessage tone="danger">{t('lockFailed')}</StatusMessage>;

  if (isTouch) {
    return (
      <main className={styles.stage} data-theme="dark" data-vision={vision}>
        <div className={styles.closed}>
          <h1>{tApp('name')}</h1>
          <StatusMessage tone="info">{t('notOnMobile')}</StatusMessage>
          <BackLink whole />
        </div>
      </main>
    );
  }
  return (
    <main className={styles.stage} data-theme="dark" data-vision={vision}>
      <div ref={attach} className={styles.view} role="img" aria-label={t('view')} />

      {screen === 'title' && (
        <div className={styles.menu}>
          <h1>{tApp('name')}</h1>
          <p>{tApp('tagline')}</p>
          <p>{t('goal')}</p>
          {seen.length > 0 && (
            <p className={styles.fine}>
              {t('seen', { endings: format.list(seen.map((id) => t(`endings.${id}.name`))) })}
            </p>
          )}
          {unsupported ? (
            <StatusMessage tone="danger">{t('unsupported')}</StatusMessage>
          ) : (
            <>
              <div className={styles.actions}>
                <Button disabled={!game} onClick={() => (saved ? void start() : calibrate())}>
                  {t('begin')}
                </Button>
                {saved && (
                  <Button variant="quiet" disabled={!game} onClick={calibrate}>
                    {t('calibrate')}
                  </Button>
                )}
              </div>
              {lockWarning}
            </>
          )}
          {controls}
          <p className={styles.fine}>{t('warning')}</p>
        </div>
      )}

      {screen === 'calibration' && (
        <div className={styles.menu}>
          <h1>{t('calibrateTitle')}</h1>
          <p>{t('calibrateText')}</p>
          {adjustments}
          <div className={styles.actions}>
            <Button
              onClick={() => {
                changeSetting('brightness', brightness);
                void start();
              }}
            >
              {t('ready')}
            </Button>
            <Button variant="quiet" onClick={leave}>
              {t('leave')}
            </Button>
          </div>
          {lockWarning}
        </div>
      )}

      {screen === 'paused' && (
        <div className={styles.menu}>
          <h1>{t('paused')}</h1>
          <div className={styles.actions}>
            <Button onClick={() => void resume()}>{t('resume')}</Button>
            <Button variant="quiet" onClick={leave}>
              {t('leave')}
            </Button>
          </div>
          {lockWarning}
          {adjustments}
          {controls}
        </div>
      )}

      {screen === 'ending' && outcome && (
        <div className={styles.menu} data-ending={outcome.ending}>
          <h1>{t(`endings.${outcome.ending}.title`)}</h1>
          <p>{t(`endings.${outcome.ending}.text`)}</p>
          <dl className={styles.outcome}>
            {(
              [
                ['timeBelow', clock(outcome.time)],
                [
                  outcome.ending === 'asphodel' ? 'climbed' : 'sank',
                  t('fathoms', { count: START_DEPTH }),
                ],
                ['walked', t('fathoms', { count: Math.round(outcome.walked) })],
                ['carriedOut', format.number(outcome.found)],
                ['endedCount', format.number(outcome.ended)],
              ] as const
            ).map(([name, value]) => (
              <div key={name}>
                <dt>{t(name)}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className={styles.actions}>
            <Button onClick={() => void start()}>{t('again')}</Button>
            <Button variant="quiet" onClick={leave}>
              {t('leave')}
            </Button>
          </div>
          {lockWarning}
        </div>
      )}

      {screen === 'playing' && <DepthMeter depth={status.depth} />}
      {screen === 'playing' && (
        <div className={styles.hud}>
          {map && <TactileMap {...map} />}
          <div className={styles.notice} role="status">
            {status.notice && (
              <p key={status.notice}>
                {t(`notices.${status.notice}`, { bearing: status.bearing })}
              </p>
            )}
            {status.inReach && <p>{t('take', { item: t(`items.${status.inReach}.name`) })}</p>}
          </div>
          <ul className={styles.belt} aria-label={t('equipped')}>
            <li data-active={status.equipment === 'hands'}>1 {t('handsName')}</li>
            <li data-active={status.equipment === 'lidar'}>
              2 {t('lidarName')}
              <i
                className={styles.tint}
                style={{ '--tint': color.map((part) => part * 255).join(' ') } as CSSProperties}
              />
              {(Math.round(status.tint) % TINTS) + 1}/{TINTS}
            </li>
            {ITEMS.map(
              (id, index) =>
                status.carried.includes(id) && (
                  <li
                    key={id}
                    data-active={(id === 'glasses' && status.glassesOn) || (id === 'map' && !!map)}
                  >
                    {index + 3} {t(`items.${id}.name`)}
                    {id === 'boxes' && ` × ${status.boxesReady}`}
                  </li>
                ),
            )}
          </ul>
        </div>
      )}
      <Console commands={commandsFor(game)} onToggle={onConsole} />
    </main>
  );
}
