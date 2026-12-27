import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { Card } from '@colosseum/ui/components/Card';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { Slider } from '@colosseum/ui/components/Slider';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { Unfold } from '@colosseum/ui/components/Unfold';
import { ColorEditor } from '@/prometheus/ColorEditor';
import { FITS, type Flag, type Look } from '@/prometheus/engine/paint';
import { FlagPicker, Swatch } from '@/prometheus/FlagPicker';
import type { FlagLibrary } from '@/prometheus/flags';
import { PALETTE_IDS, PALETTES } from '@/prometheus/palettes';
import { PresetField } from '@/prometheus/PresetField';
import { BLENDS, namesOf, presetOf } from '@/prometheus/presets';
import styles from '@/prometheus/Prometheus.module.css';
import { SOURCES, type Settings } from '@/prometheus/settings';
import { usePercent } from '@/prometheus/usePercent';

export const SLOTS = ['first', 'second'] as const;
export type Slot = (typeof SLOTS)[number];

interface ColorControlsProps {
  settings: Settings;
  library: FlagLibrary;
  saved: readonly Flag[];
  /** The flags that could not be fetched. */
  failed: readonly Slot[];
  onChange: (settings: Settings) => void;
  /** Starts a set of one's own from the colors in use, or null if there are none yet. */
  onCustomize: (() => void) | null;
}

export function ColorControls(props: ColorControlsProps) {
  const { settings, library, saved, failed, onChange, onCustomize } = props;
  const t = useTranslations('prometheus');
  const fraction = usePercent();
  const { style, source, look } = settings;
  const setLook = (patch: Partial<Look>) => onChange({ ...settings, look: { ...look, ...patch } });

  const nameOf = (slot: Slot) => {
    if (source === 'one') return t('flag');
    if (style !== 'facets') return t(`${slot}Flag`);
    if (look.axis === 'x') return t(slot === 'first' ? 'left' : 'right');
    return t(slot === 'first' ? 'top' : 'bottom');
  };
  const slots = source === 'two' ? SLOTS : source === 'one' ? (['first'] as const) : [];
  const pictured = slots.some((slot) => settings[slot]?.startsWith('country:'));

  return (
    <Card title={t('colors')}>
      <ChoiceGroup
        legend={t('source')}
        layout="columns"
        options={SOURCES.map((value) => ({ value, label: t(`sources.${value}`) }))}
        value={source}
        onChange={(value) => onChange({ ...settings, source: value })}
      />
      {source === 'palette' && (
        <SelectField
          label={t('palette')}
          value={settings.palette}
          options={PALETTE_IDS.map((id) => ({
            value: id,
            label: t(`palettes.${id}`),
            icon: <Swatch flag={{ name: id, direction: 'vertical', stripes: PALETTES[id] }} />,
          }))}
          onChange={(palette) => onChange({ ...settings, palette })}
        />
      )}
      {source === 'own' && (
        <ColorEditor
          value={settings.own}
          saved={saved}
          onChange={(own) => onChange({ ...settings, own })}
        />
      )}
      {slots.map((slot) => (
        <div key={slot} className={styles.picker} data-motion="shown">
          <FlagPicker
            label={nameOf(slot)}
            library={library}
            value={settings[slot]}
            onChange={(id) => onChange({ ...settings, [slot]: id })}
          />
          {failed.includes(slot) && <StatusMessage tone="danger">{t('flagFailed')}</StatusMessage>}
        </div>
      ))}
      <Unfold show={onCustomize !== null && (source === 'palette' || source === 'one')}>
        <div className={styles.row}>
          <Button variant="quiet" onClick={() => onCustomize?.()}>
            {t('customize')}
          </Button>
        </div>
      </Unfold>
      <Unfold show={style === 'facets' && pictured}>
        <ChoiceGroup
          legend={t('fit')}
          options={FITS.map((value) => ({ value, label: t(`fits.${value}`) }))}
          value={look.fit}
          onChange={(fit) => setLook({ fit })}
        />
      </Unfold>
      <Unfold show={style === 'facets' && source === 'two'}>
        <ChoiceGroup
          legend={t('axis')}
          layout="columns"
          options={[
            { value: 'x', label: t('axisX') },
            { value: 'y', label: t('axisY') },
          ]}
          value={look.axis}
          onChange={(axis) => setLook({ axis })}
        />
        <PresetField
          legend={t('blend')}
          options={namesOf(BLENDS).map((value) => ({ value, label: t(`blends.${value}`) }))}
          value={presetOf(BLENDS, look)}
          onChange={(name) => setLook(BLENDS[name])}
        >
          <Slider
            {...fraction}
            label={t('blendAmount')}
            value={look.blend}
            onChange={(blend) => setLook({ blend })}
          />
        </PresetField>
      </Unfold>
    </Card>
  );
}
