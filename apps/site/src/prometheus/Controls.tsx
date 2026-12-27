import { useTranslations } from 'use-intl';
import { Card } from '@colosseum/ui/components/Card';
import { Checkbox } from '@colosseum/ui/components/Checkbox';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { NumberField } from '@colosseum/ui/components/NumberField';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { Slider } from '@colosseum/ui/components/Slider';
import { FORMATS } from '@/prometheus/encode';
import { SHAPES, type Geometry } from '@/prometheus/engine/mesh';
import type { Look } from '@/prometheus/engine/paint';
import { PresetField } from '@/prometheus/PresetField';
import { CUTS, FINISHES, namesOf, presetOf } from '@/prometheus/presets';
import styles from '@/prometheus/Prometheus.module.css';
import {
  DEVICE_IDS,
  DEVICES,
  MAX_SEED,
  SIDE,
  sizeOf,
  type Device,
  type Settings,
} from '@/prometheus/settings';
import { useFileSize } from '@/prometheus/useFileSize';
import { usePercent } from '@/prometheus/usePercent';

interface ControlsProps {
  settings: Settings;
  onChange: (settings: Settings) => void;
}

/** Shape and light: for colors laid out as they are, and for any pattern that is cut. */
export function FacetControls({ settings, onChange }: ControlsProps) {
  const t = useTranslations('prometheus');
  const fraction = usePercent();
  const { style, geometry, look } = settings;
  const setGeometry = (patch: Partial<Geometry>) =>
    onChange({ ...settings, geometry: { ...geometry, ...patch } });
  const setLook = (patch: Partial<Look>) => onChange({ ...settings, look: { ...look, ...patch } });
  const enabledShapes = SHAPES.filter((shape) => geometry.shapes[shape]);
  const lights =
    style === 'facets'
      ? (['colorVariation', 'edgeMixing', 'gradient', 'waviness'] as const)
      : (['colorVariation'] as const);

  return (
    <Card title={t('styles.facets')}>
      <PresetField
        legend={t('cutStyle')}
        options={namesOf(CUTS).map((value) => ({ value, label: t(`cuts.${value}`) }))}
        value={presetOf(CUTS, geometry)}
        onChange={(name) => setGeometry(CUTS[name])}
      >
        <div className={styles.tiles}>
          {SHAPES.map((shape) => (
            <Checkbox
              key={shape}
              label={t(shape)}
              checked={geometry.shapes[shape]}
              disabled={geometry.shapes[shape] && enabledShapes.length === 1}
              onChange={(on) => setGeometry({ shapes: { ...geometry.shapes, [shape]: on } })}
            />
          ))}
        </div>
        <p className={styles.hint}>{t('shapesHint')}</p>
        {(geometry.shapes.pent || geometry.shapes.hept) && (
          <Slider
            {...fraction}
            label={t('largeShare')}
            value={geometry.share}
            onChange={(share) => setGeometry({ share })}
          />
        )}
        <Slider
          label={t('detail')}
          value={geometry.detail}
          min={1}
          max={10}
          step={1}
          format={String}
          onChange={(detail) => setGeometry({ detail })}
        />
        {(['variety', 'irregularity'] as const).map((key) => (
          <Slider
            key={key}
            {...fraction}
            label={t(key)}
            value={geometry[key]}
            onChange={(value) => setGeometry({ [key]: value })}
          />
        ))}
      </PresetField>
      <PresetField
        legend={t('finish')}
        options={namesOf(FINISHES).map((value) => ({ value, label: t(`finishes.${value}`) }))}
        value={presetOf(FINISHES, look)}
        onChange={(name) => setLook(FINISHES[name])}
      >
        <Slider
          {...fraction}
          max={2}
          label={t('contrast')}
          value={look.contrast}
          onChange={(contrast) => setLook({ contrast })}
        />
        {lights.map((key) => (
          <Slider
            key={key}
            {...fraction}
            label={t(key)}
            value={look[key]}
            onChange={(value) => setLook({ [key]: value })}
          />
        ))}
      </PresetField>
    </Card>
  );
}

const LIMITS = [null, 256, 512, 1024, 2048, 5120] as const;
const nameLimit = (limit: number | null) => String(limit ?? 'none');

export function OutputControls({ settings, onChange }: ControlsProps) {
  const t = useTranslations('prometheus');
  const fileSize = useFileSize();
  const { geometry, limit } = settings;
  const { width, height } = geometry;
  const size = `${width}x${height}`;
  const device = DEVICE_IDS.find((id) => DEVICES[id].some((each) => each === size)) ?? null;
  const setGeometry = (patch: Partial<Geometry>) =>
    onChange({ ...settings, geometry: { ...geometry, ...patch } });

  return (
    <Card title={t('output')}>
      <PresetField<Device>
        legend={t('device')}
        options={DEVICE_IDS.map((value) => ({ value, label: t(`devices.${value}`) }))}
        value={device}
        onChange={(id) => setGeometry(sizeOf(DEVICES[id][0]))}
        named={
          device && (
            <SelectField<string>
              label={t('size')}
              value={size}
              options={DEVICES[device].map((value) => ({
                value,
                label: value.replace('x', ' × '),
              }))}
              onChange={(value) => setGeometry(sizeOf(value))}
            />
          )
        }
      >
        <div className={styles.pair}>
          <NumberField
            label={t('width')}
            {...SIDE}
            value={width}
            onChange={(value) => setGeometry({ width: value })}
          />
          <NumberField
            label={t('height')}
            {...SIDE}
            value={height}
            onChange={(value) => setGeometry({ height: value })}
          />
        </div>
      </PresetField>
      <ChoiceGroup
        legend={t('format')}
        layout="columns"
        options={FORMATS.map((value) => ({
          value,
          label: value.toUpperCase(),
          hint: t(`formatHints.${value}`),
        }))}
        value={settings.format}
        onChange={(value) => onChange({ ...settings, format: value })}
      />
      <PresetField
        legend={t('limit')}
        options={LIMITS.map((value) => ({
          value: nameLimit(value),
          label: value === null ? t('noLimit') : fileSize(value * 1024),
        }))}
        value={LIMITS.some((each) => each === limit) ? nameLimit(limit) : null}
        onChange={(name) =>
          onChange({ ...settings, limit: LIMITS.find((each) => nameLimit(each) === name) ?? null })
        }
      >
        <NumberField
          label={t('limitKilobytes')}
          min={5}
          max={100_000}
          value={limit ?? 1024}
          onChange={(value) => onChange({ ...settings, limit: value })}
        />
      </PresetField>
      <NumberField
        label={t('seed')}
        hint={t('seedHint')}
        min={1}
        max={MAX_SEED}
        value={geometry.seed}
        onChange={(seed) => setGeometry({ seed })}
      />
    </Card>
  );
}
