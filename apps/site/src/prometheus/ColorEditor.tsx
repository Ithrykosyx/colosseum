import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { ColorField } from '@colosseum/ui/components/ColorField';
import { ConfirmButton } from '@colosseum/ui/components/ConfirmButton';
import { IconButton } from '@colosseum/ui/components/IconButton';
import { NumberField } from '@colosseum/ui/components/NumberField';
import { SelectField } from '@colosseum/ui/components/SelectField';
import { StatusMessage } from '@colosseum/ui/components/StatusMessage';
import { TextField } from '@colosseum/ui/components/TextField';
import { RemoveIcon } from '@colosseum/ui/icons/icons';
import { DIRECTIONS, type Flag, type Stripe } from '@/prometheus/engine/paint';
import { Swatch } from '@/prometheus/FlagPicker';
import {
  deleteOwnFlag,
  flagGradient,
  flagSchema,
  MAX_NAME,
  MAX_STRIPES,
  saveOwnFlag,
} from '@/prometheus/flags';
import styles from '@/prometheus/Prometheus.module.css';

interface ColorEditorProps {
  value: Flag;
  /** Those kept in this browser. */
  saved: readonly Flag[];
  onChange: (value: Flag) => void;
}

const round = (percent: number) => Number(percent.toFixed(2));

export function ColorEditor({ value, saved, onChange }: ColorEditorProps) {
  const t = useTranslations('prometheus');
  const [notice, setNotice] = useState<'colorsSaved' | 'colorsInvalid' | 'colorsFull' | null>(null);
  const { stripes } = value;
  const isSaved = saved.some(({ name }) => name === value.name);

  function edit(patch: Partial<Flag>) {
    onChange({ ...value, ...patch });
    setNotice(null);
  }
  const editStripe = (index: number, patch: Partial<Stripe>) =>
    edit({ stripes: stripes.map((s, i) => (i === index ? { ...s, ...patch } : s)) });

  function save() {
    const flag = flagSchema.safeParse(value).data;
    const kept = flag !== undefined && saveOwnFlag(flag);
    if (kept) onChange(flag);
    setNotice(kept ? 'colorsSaved' : flag ? 'colorsFull' : 'colorsInvalid');
  }

  return (
    <>
      {saved.length > 0 && (
        <SelectField
          label={t('savedColors')}
          placeholder={t('chooseSaved')}
          value={isSaved ? value.name : null}
          options={saved.map((flag) => ({
            value: flag.name,
            label: flag.name,
            icon: <Swatch flag={flag} />,
          }))}
          onChange={(name) => edit(saved.find((flag) => flag.name === name) ?? value)}
        />
      )}
      <div className={styles.cloth} style={{ background: flagGradient(value) }} />
      <ol className={styles.stripes}>
        {stripes.map((stripe, index) => (
          <li key={index} className={styles.stripe} data-motion="shown">
            <ColorField
              label={t('stripe', { number: index + 1 })}
              value={stripe.color}
              onChange={(color) => editStripe(index, { color })}
            />
            <NumberField
              label={t('share')}
              min={0}
              max={1000}
              decimals={2}
              value={round(stripe.percent)}
              onChange={(percent) => editStripe(index, { percent })}
            />
            {stripes.length > 1 && (
              <IconButton
                label={t('removeStripe', { number: index + 1 })}
                icon={<RemoveIcon />}
                onClick={() => edit({ stripes: stripes.filter((_, i) => i !== index) })}
              />
            )}
          </li>
        ))}
      </ol>
      <div className={styles.row}>
        <Button
          variant="quiet"
          disabled={stripes.length >= MAX_STRIPES}
          onClick={() => {
            const color = stripes.at(-1)?.color ?? '#888888';
            const percent = round(100 / (stripes.length + 1));
            edit({ stripes: [...stripes, { color, percent }] });
          }}
        >
          {t('addStripe')}
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            const percent = round(100 / stripes.length);
            edit({ stripes: stripes.map((stripe) => ({ ...stripe, percent })) });
          }}
        >
          {t('equalShares')}
        </Button>
      </div>
      <SelectField
        label={t('direction')}
        value={value.direction}
        options={DIRECTIONS.map((each) => ({ value: each, label: t(`directions.${each}`) }))}
        onChange={(direction) => edit({ direction })}
      />
      <TextField
        label={t('name')}
        hint={t('nameHint')}
        value={value.name}
        maxLength={MAX_NAME}
        onChange={(name) => edit({ name })}
      />
      <div className={styles.row}>
        <Button variant="quiet" onClick={save}>
          {t('saveColors')}
        </Button>
        {isSaved && (
          <ConfirmButton
            label={t('deleteColors')}
            question={t('deleteColorsSure')}
            cancel={t('cancel')}
            onConfirm={() => {
              deleteOwnFlag(value.name);
              edit({ name: '' });
            }}
          />
        )}
      </div>
      {notice && (
        <StatusMessage tone={notice === 'colorsSaved' ? 'success' : 'danger'}>
          {t(notice, { name: value.name })}
        </StatusMessage>
      )}
    </>
  );
}
