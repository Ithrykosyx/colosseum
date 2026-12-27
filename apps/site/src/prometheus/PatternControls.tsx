import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';
import { Card } from '@colosseum/ui/components/Card';
import { Checkbox } from '@colosseum/ui/components/Checkbox';
import { NumberField } from '@colosseum/ui/components/NumberField';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { Slider } from '@colosseum/ui/components/Slider';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { Unfold } from '@colosseum/ui/components/Unfold';
import {
  FUNCTION_NAMES,
  MAX_FORMULA,
  readFormula,
  type FormulaResult,
} from '@/prometheus/engine/formula';
import {
  FRACTALS,
  maxZoom,
  MIN_ZOOM,
  type PatternSettings,
  type View,
} from '@/prometheus/engine/pattern';
import { PresetField } from '@/prometheus/PresetField';
import { BANDS, JULIA_SETS, MOVEMENTS, namesOf, presetOf, scenesOf } from '@/prometheus/presets';
import styles from '@/prometheus/Prometheus.module.css';
import {
  EXAMPLE_IDS,
  EXAMPLES,
  withFirstScene,
  type ExampleId,
  type Settings,
  type Style,
} from '@/prometheus/settings';
import { usePercent } from '@/prometheus/usePercent';

interface PatternControlsProps {
  settings: Settings;
  onChange: (settings: Settings) => void;
}

/** Deep in a fractal, neighbours differ only this far along. */
const COORDINATE = { min: -1000, max: 1000, decimals: 14 };

/** The styles that are pulled out of shape. */
const MOVING: ReadonlySet<Style> = new Set(['flow', 'dunes', 'cells']);

function FormulaField({ value, onChange }: { value: string; onChange: (formula: string) => void }) {
  const t = useTranslations('prometheus');
  const [draft, setDraft] = useState<{
    text: string;
    result: FormulaResult;
    /** The formula in use when this was typed. */
    over: string;
  } | null>(null);
  // Anything else that changes the formula, such as an example, replaces what was typed.
  const typing = draft && [draft.over, draft.text].includes(value) ? draft : null;
  const text = typing?.text ?? value;
  const example = EXAMPLE_IDS.find((id) => EXAMPLES[id] === text);
  return (
    <>
      <SelectField<ExampleId | 'own'>
        label={t('example')}
        value={example ?? 'own'}
        options={[
          { value: 'own', label: t('examples.own') },
          ...EXAMPLE_IDS.map((id) => ({ value: id, label: t(`examples.${id}`) })),
        ]}
        onChange={(id) => {
          if (id !== 'own') onChange(EXAMPLES[id]);
        }}
      />
      <TextField
        label={t('formula')}
        hint={t('formulaHint', { functions: FUNCTION_NAMES.join(', ') })}
        value={text}
        maxLength={MAX_FORMULA}
        onChange={(typed) => {
          const result = readFormula(typed);
          setDraft({ text: typed, result, over: value });
          if (result.formula) onChange(typed);
        }}
      />
      {typing?.result.problem && (
        <StatusMessage tone="danger">
          {t(`problems.${typing.result.problem}`, { near: typing.result.near })}
        </StatusMessage>
      )}
    </>
  );
}

export function PatternControls({ settings, onChange }: PatternControlsProps) {
  const t = useTranslations('prometheus');
  const format = useFormatter();
  const fraction = usePercent();
  const { style, cut, pattern } = settings;
  const { view, shading, fractal, julia } = pattern;
  if (style === 'facets') return null;

  const set = (patch: Partial<PatternSettings>) =>
    onChange({ ...settings, pattern: { ...pattern, ...patch } });
  const setView = (patch: Partial<View>) => set({ view: { ...view, ...patch } });
  const setShading = (patch: Partial<typeof shading>) => set({ shading: { ...shading, ...patch } });
  const oneDecimal = (value: number) => format.number(value, { maximumFractionDigits: 1 });
  const scenes = scenesOf(style, fractal);

  return (
    <>
      <Card title={t(`styles.${style}`)}>
        {style === 'fractal' && (
          <SelectField
            label={t('fractal')}
            value={fractal}
            options={FRACTALS.map((value) => ({ value, label: t(`fractals.${value}`) }))}
            onChange={(value) =>
              onChange(withFirstScene({ ...settings, pattern: { ...pattern, fractal: value } }))
            }
          />
        )}
        <Unfold show={style === 'fractal' && fractal === 'julia'}>
          <PresetField
            legend={t('shape')}
            options={namesOf(JULIA_SETS).map((value) => ({
              value,
              label: t(`juliaSets.${value}`),
            }))}
            value={presetOf(JULIA_SETS, julia)}
            onChange={(name) => set({ julia: JULIA_SETS[name] })}
          >
            {(['x', 'y'] as const).map((part) => (
              <Slider
                key={part}
                label={t(part === 'x' ? 'juliaX' : 'juliaY')}
                min={-1.5}
                max={1.5}
                step={0.005}
                format={(value) => format.number(value, { minimumFractionDigits: 3 })}
                value={julia[part]}
                onChange={(value) => set({ julia: { ...julia, [part]: value } })}
              />
            ))}
          </PresetField>
        </Unfold>
        {MOVING.has(style) && (
          <PresetField
            legend={t('movement')}
            options={namesOf(MOVEMENTS).map((value) => ({ value, label: t(`movements.${value}`) }))}
            value={presetOf(MOVEMENTS, pattern)}
            onChange={(name) => set(MOVEMENTS[name])}
          >
            <Slider
              {...fraction}
              label={t('warp')}
              value={pattern.warp}
              onChange={(warp) => set({ warp })}
            />
          </PresetField>
        )}
        {style === 'formula' && (
          <>
            <FormulaField value={pattern.formula} onChange={(formula) => set({ formula })} />
            <Slider
              label={t('free')}
              min={-10}
              max={10}
              step={0.1}
              format={oneDecimal}
              value={pattern.k}
              onChange={(k) => set({ k })}
            />
          </>
        )}
        <PresetField
          legend={t('bands')}
          options={namesOf(BANDS).map((value) => ({ value, label: t(`bandNames.${value}`) }))}
          value={presetOf(BANDS, shading)}
          onChange={(name) => setShading(BANDS[name])}
        >
          <Slider
            label={t('cycles')}
            min={0.1}
            max={8}
            step={0.1}
            format={oneDecimal}
            value={shading.cycles}
            onChange={(cycles) => setShading({ cycles })}
          />
          <Slider
            {...fraction}
            label={t('smoothness')}
            value={shading.smoothness}
            onChange={(smoothness) => setShading({ smoothness })}
          />
          <Slider
            {...fraction}
            label={t('shift')}
            value={shading.shift}
            onChange={(shift) => setShading({ shift })}
          />
        </PresetField>
        <Checkbox
          label={t('cut')}
          checked={cut}
          onChange={(on) => onChange({ ...settings, cut: on })}
        />
      </Card>

      <Card title={t('view')}>
        <PresetField
          legend={t('scene')}
          options={namesOf(scenes).map((value) => ({ value, label: t(`scenes.${value}`) }))}
          value={presetOf(scenes, view)}
          onChange={(name) => setView({ turn: 0, ...scenes[name] })}
        >
          <Slider
            label={t('zoom')}
            min={MIN_ZOOM}
            max={maxZoom(style, fractal)}
            step={0.25}
            format={(zoom) =>
              t('times', { number: format.number(2 ** zoom, { maximumSignificantDigits: 3 }) })
            }
            value={view.zoom}
            onChange={(zoom) => setView({ zoom })}
          />
          <Slider
            label={t('turn')}
            min={-180}
            max={180}
            step={5}
            format={(turn) => `${turn}°`}
            value={view.turn}
            onChange={(turn) => setView({ turn })}
          />
          <div className={styles.pair}>
            {(['x', 'y'] as const).map((part) => (
              <NumberField
                key={part}
                {...COORDINATE}
                label={t(part === 'x' ? 'centerX' : 'centerY')}
                value={view[part]}
                onChange={(value) => setView({ [part]: value })}
              />
            ))}
          </div>
          {style === 'fractal' && (
            <Slider
              label={t('depth')}
              min={1}
              max={10}
              step={1}
              format={String}
              value={pattern.depth}
              onChange={(depth) => set({ depth })}
            />
          )}
        </PresetField>
        <p className={styles.hint}>{t('viewHint')}</p>
      </Card>
    </>
  );
}
