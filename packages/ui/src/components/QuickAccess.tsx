'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { HUB_URL } from '@colosseum/core/apps';
import { LOCALES, VISION_MODES, type Locale } from '@colosseum/core/preferenceOptions';
import { updatePreferences, usePreferences } from '@colosseum/core/preferences';
import { AiKeyForm } from '@colosseum/ui/components/AiKeyForm';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { IconButton, IconLink } from '@colosseum/ui/components/IconButton';
import { Panel } from '@colosseum/ui/components/Panel';
import styles from '@colosseum/ui/components/QuickAccess.module.css';
import { useLinger } from '@colosseum/ui/hooks/useLinger';
import { ArtemisLogo } from '@colosseum/ui/icons/ArtemisLogo';
import {
  ColosseumIcon,
  KeyIcon,
  LanguageIcon,
  MoonIcon,
  RestartIcon,
  SunIcon,
  VisionIcon,
} from '@colosseum/ui/icons/icons';

const PANELS = ['vision', 'language', 'ai'] as const;
type PanelName = (typeof PANELS)[number];

const PANEL_ICONS: Record<PanelName, ReactNode> = {
  vision: <VisionIcon />,
  language: <LanguageIcon />,
  ai: <KeyIcon />,
};

/** Each language is named in itself, so it can be found by someone who reads no other. */
const LANGUAGE_NAMES: Record<Locale, string> = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  sv: 'Svenska',
  ja: '日本語',
};

const HOVER_CLOSE_DELAY_MS = 300;

/** Hovering peeks at the bar; clicking, tapping or opening a panel pins it until dismissed. */
type BarState = 'closed' | 'peeking' | 'pinned';

export function QuickAccess({ onRestart }: { onRestart: () => void }) {
  const t = useTranslations('quickAccess');
  const tVision = useTranslations('vision');
  const { theme, vision, locale } = usePreferences();
  const [bar, setBar] = useState<BarState>('closed');
  const [panel, setPanel] = useState<PanelName | null>(null);
  // What the panel shows while it fades out, once `panel` is gone.
  const [latestPanel, setLatestPanel] = useState<PanelName>('vision');
  const isOpen = bar !== 'closed';
  const items = useLinger(isOpen);
  const side = useLinger(panel !== null);
  const id = useId();
  const rootRef = useRef<HTMLElement>(null);
  const logoRef = useRef<HTMLButtonElement>(null);
  const panelButtons = useRef<Partial<Record<PanelName, HTMLButtonElement | null>>>({});
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function close() {
    setBar('closed');
    setPanel(null);
  }

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (bar !== 'pinned') return;
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) close();
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [bar]);

  function closePanel() {
    if (panel) panelButtons.current[panel]?.focus();
    setPanel(null);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || bar === 'closed') return;
    event.stopPropagation();
    if (panel) {
      closePanel();
    } else {
      logoRef.current?.focus();
      close();
    }
  }

  function togglePanel(name: PanelName) {
    setBar('pinned');
    setPanel(panel === name ? null : name);
    setLatestPanel(name);
  }

  const panels: Record<PanelName, ReactNode> = {
    vision: (
      <>
        <p>{tVision('hint')}</p>
        <ChoiceGroup
          legend={t('vision')}
          options={VISION_MODES.map((value) => ({ value, label: tVision(value) }))}
          value={vision}
          onChange={(value) => updatePreferences({ vision: value })}
        />
      </>
    ),
    language: (
      <ChoiceGroup
        legend={t('language')}
        options={LOCALES.map((value) => ({ value, label: LANGUAGE_NAMES[value], lang: value }))}
        value={locale}
        onChange={(value) => updatePreferences({ locale: value })}
      />
    ),
    ai: <AiKeyForm />,
  };

  return (
    // The handlers below only add to what the buttons inside already do by click and keyboard.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <nav
      ref={rootRef}
      className={styles.root}
      aria-label={t('label')}
      onKeyDown={onKeyDown}
      onPointerEnter={(event) => {
        clearTimeout(closeTimer.current);
        if (event.pointerType === 'mouse' && bar === 'closed') setBar('peeking');
      }}
      onPointerLeave={() => {
        if (bar !== 'peeking') return;
        closeTimer.current = setTimeout(() => {
          setBar((current) => (current === 'peeking' ? 'closed' : current));
        }, HOVER_CLOSE_DELAY_MS);
      }}
    >
      <div className={styles.rail} data-open={isOpen}>
        <button
          ref={logoRef}
          type="button"
          className={styles.logo}
          aria-label={isOpen ? t('close') : t('open')}
          aria-expanded={isOpen}
          aria-controls={isOpen ? id : undefined}
          onClick={() => (bar === 'pinned' ? close() : setBar('pinned'))}
        >
          <ArtemisLogo />
        </button>
        {items.present && (
          <div {...items.motion} id={id} className={styles.fold}>
            <div className={styles.items}>
              <IconLink label={t('home')} icon={<ColosseumIcon />} href={HUB_URL} />
              <IconButton
                label={t('restart')}
                icon={<RestartIcon />}
                onClick={() => {
                  close();
                  onRestart();
                }}
              />
              <IconButton
                label={theme === 'dark' ? t('useLight') : t('useDark')}
                icon={theme === 'dark' ? <SunIcon /> : <MoonIcon />}
                onClick={() => updatePreferences({ theme: theme === 'dark' ? 'light' : 'dark' })}
              />
              {PANELS.map((name) => (
                <IconButton
                  key={name}
                  ref={(element) => {
                    panelButtons.current[name] = element;
                  }}
                  label={t(name)}
                  icon={PANEL_ICONS[name]}
                  expanded={panel === name}
                  controls={`${id}-panel`}
                  onClick={() => togglePanel(name)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
      {side.present && (
        <Panel
          key={latestPanel}
          motion={side.motion}
          id={`${id}-panel`}
          title={t(latestPanel)}
          closeLabel={t('closePanel')}
          onClose={closePanel}
        >
          {panels[latestPanel]}
        </Panel>
      )}
    </nav>
  );
}
