'use client';

import { useDeferredValue, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { saveFile } from '@colosseum/core/saveFile';
import { AppHeader } from '@colosseum/ui/components/AppHeader';
import { Card } from '@colosseum/ui/components/Card';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { SaveIcon, ShuffleIcon } from '@colosseum/ui/icons/icons';
import { ColorControls, SLOTS, type Slot } from '@/prometheus/ColorControls';
import { FacetControls, OutputControls } from '@/prometheus/Controls';
import { countryNames } from '@/prometheus/countries';
import { buildMesh } from '@/prometheus/engine/mesh';
import type { Flag } from '@/prometheus/engine/paint';
import { encodeCanvas } from '@/prometheus/encode';
import { toPlane } from '@/prometheus/engine/pattern';
import {
  equalStripes,
  colorsOf,
  toLibrary,
  unpackFlags,
  useOwnFlags,
  type Country,
} from '@/prometheus/flags';
import { PatternControls } from '@/prometheus/PatternControls';
import styles from '@/prometheus/Prometheus.module.css';
import { PALETTES } from '@/prometheus/palettes';
import {
  DEFAULT_SETTINGS,
  fileName,
  shuffled,
  STYLES,
  withFirstScene,
  type Settings,
} from '@/prometheus/settings';
import { useCover } from '@/prometheus/useCover';
import { useFileSize } from '@/prometheus/useFileSize';
import { compose, PREVIEW_PIXELS, render } from '@/prometheus/wallpaper';

export function Prometheus() {
  const t = useTranslations('prometheus');
  const locale = useLocale();
  const fileSize = useFileSize();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<
    { saved: string; bytes: number } | 'failed' | 'tooLarge' | null
  >(null);

  const packed = useOwnFlags();
  const saved = useMemo(() => unpackFlags(packed), [packed]);
  const library = useMemo(
    () =>
      toLibrary(
        saved,
        (id) => t(`flagNames.${id}`),
        countryNames(locale, (code) => t(`nations.${code}`)),
        locale,
      ),
    [saved, locale, t],
  );

  const { source, own, palette } = settings;
  // One object for as long as the choice stands, so that nothing is drawn again without need.
  const paletteFlag = useMemo<Flag>(
    () => ({
      name: t(`palettes.${palette}`),
      direction: 'horizontal',
      stripes: PALETTES[palette],
    }),
    [palette, t],
  );
  function flagIn(slot: Slot): Flag | Country | null {
    if (source === 'one' || source === 'two') {
      const id = slot === 'first' || source === 'two' ? settings[slot] : null;
      return (id && library.get(id)) ?? null;
    }
    if (slot === 'second') return null;
    return source === 'own' ? own : paletteFlag;
  }
  const flags = { first: flagIn('first'), second: flagIn('second') };
  const chosen = SLOTS.filter((slot) => flags[slot]);
  const names = chosen.map((slot) => {
    const name = flags[slot]?.name.trim() ?? '';
    return name === '' ? t('sources.own') : name;
  });
  const covers = { first: useCover(flags.first), second: useCover(flags.second) };
  const ready = chosen.flatMap((slot) => covers[slot].cover ?? []);

  // Drawing follows at its own pace, so the controls stay smooth while a slider moves.
  const shown = useDeferredValue(settings);
  const first = useDeferredValue(ready.length === chosen.length ? (ready[0] ?? null) : null);
  const second = useDeferredValue(ready[1] ?? null);
  const { geometry } = shown;
  const isCut = shown.style === 'facets' || shown.cut;
  const mesh = useMemo(() => (isCut ? buildMesh(geometry) : null), [isCut, geometry]);
  const wallpaper = useMemo(
    // Until a flag arrives, the last picture stays up.
    () => (first ? compose(shown, mesh, first, second) : null),
    [shown, mesh, first, second],
  );

  useEffect(() => {
    if (!canvasRef.current || !wallpaper) return;
    let stale = false;
    void render(canvasRef.current, wallpaper, PREVIEW_PIXELS, () => stale);
    return () => {
      stale = true;
    };
  }, [wallpaper]);

  function change(next: Settings) {
    setSettings(next);
    setOutcome(null);
  }

  function customize() {
    const [cover] = ready;
    if (!cover) return;
    const stripes = 'pixels' in cover ? equalStripes(...colorsOf(cover)) : cover.stripes;
    const direction = 'pixels' in cover ? 'horizontal' : cover.direction;
    change({ ...settings, source: 'own', own: { name: '', direction, stripes } });
  }

  async function save() {
    if (!wallpaper) return;
    setSaving(true);
    const canvas = document.createElement('canvas');
    const drawn = await render(canvas, wallpaper, Infinity, () => false);
    const { format, limit, style } = settings;
    const result = drawn
      ? await encodeCanvas(canvas, format, limit === null ? Infinity : limit * 1024)
      : ({ problem: 'failed' } as const);
    setSaving(false);
    if ('problem' in result) {
      setOutcome(result.problem);
      return;
    }
    const name = fileName(names, style, geometry.seed, format);
    saveFile(result.blob, name);
    setOutcome({ saved: name, bytes: result.blob.size });
  }

  const { view } = settings.pattern;

  function lookAt(event: MouseEvent<HTMLCanvasElement>) {
    if (settings.style === 'facets') return;
    const box = event.currentTarget.getBoundingClientRect();
    const u = (event.clientX - box.left) / box.width;
    const v = (event.clientY - box.top) / box.height;
    const aspect = settings.geometry.width / settings.geometry.height;
    const center = toPlane(settings.style, view, aspect, u, v);
    change({
      ...settings,
      pattern: { ...settings.pattern, view: { ...view, ...center } },
    });
  }

  const { width, height } = geometry;
  const isPattern = settings.style !== 'facets';
  return (
    <div className={styles.page}>
      <AppHeader app="prometheus" />
      <main className={styles.workshop}>
        <section className={styles.stage} aria-label={t('preview')}>
          <div
            role="img"
            aria-label={
              names.length > 0
                ? t(`images.${settings.style}`, { colors: names.join(' + ') })
                : t(`waiting.${source === 'two' ? 'two' : 'one'}`)
            }
            className={styles.frame}
            style={{ '--shape': width / height, maxWidth: width } as React.CSSProperties}
          >
            {/* The fields under "View" do the same by keyboard. */}
            <canvas
              ref={canvasRef}
              className={styles.canvas}
              data-pattern={isPattern}
              data-empty={names.length === 0}
              width={DEFAULT_SETTINGS.geometry.width}
              height={DEFAULT_SETTINGS.geometry.height}
              onClick={lookAt}
            />
            {names.length === 0 && (
              <p data-motion="shown" className={styles.waiting}>
                {t(`waiting.${source === 'two' ? 'two' : 'one'}`)}
              </p>
            )}
          </div>
          <div className={styles.actions}>
            <IconButton
              variant="primary"
              label={t(saving ? 'saving' : 'save')}
              icon={<SaveIcon />}
              disabled={saving || !wallpaper || names.length === 0}
              onClick={() => void save()}
            />
            <IconButton
              variant="quiet"
              label={t('shuffle')}
              icon={<ShuffleIcon />}
              onClick={() => change(shuffled(settings, Math.random))}
            />
          </div>
          {wallpaper && 'mesh' in wallpaper && (
            <p className={styles.hint}>{t('count', { count: wallpaper.facets.length })}</p>
          )}
          {outcome && (
            <StatusMessage tone={typeof outcome === 'object' ? 'success' : 'danger'}>
              {typeof outcome === 'object'
                ? t('saved', { file: outcome.saved, size: fileSize(outcome.bytes) })
                : t(outcome === 'failed' ? 'saveFailed' : `tooLarge.${settings.format}`)}
            </StatusMessage>
          )}
        </section>
        <div className={styles.controls}>
          <Card title={t('style')}>
            <ChoiceGroup
              legend={t('styleLegend')}
              layout="columns"
              options={STYLES.map((value) => ({
                value,
                label: t(`styles.${value}`),
                hint: t(`styleHints.${value}`),
              }))}
              value={settings.style}
              onChange={(style) => change(withFirstScene({ ...settings, style }))}
            />
          </Card>
          <ColorControls
            settings={settings}
            library={library}
            saved={saved}
            failed={SLOTS.filter((slot) => covers[slot].failed)}
            onChange={change}
            onCustomize={ready.length > 0 ? customize : null}
          />
          {isPattern && <PatternControls settings={settings} onChange={change} />}
          {(!isPattern || settings.cut) && <FacetControls settings={settings} onChange={change} />}
          <OutputControls settings={settings} onChange={change} />
        </div>
      </main>
    </div>
  );
}
