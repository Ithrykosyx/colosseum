import { useTranslations } from 'use-intl';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { LENGTHS, mostSeats, type Length } from '@/pallas/engine/state';
import { MODES, type Mode } from '@/pallas/engine/tiles';

interface OptionsProps {
  length: Length;
  mode: Mode;
  /** How many have come already. What has too few seats for them cannot be chosen. */
  people?: number;
  onLength: (length: Length) => void;
  onMode: (mode: Mode) => void;
}

/** For how long to play, and with which tiles. */
export function Options({ length, mode, people = 0, onLength, onMode }: OptionsProps) {
  const t = useTranslations('pallas');
  function offer(hint: string | undefined, most: number) {
    const disabled = most < people;
    return { disabled, hint: disabled ? t('upTo', { count: most }) : hint };
  }
  return (
    <>
      <ChoiceGroup
        legend={t('length')}
        options={(['short', 'standard', 'long'] as const).map((value) => ({
          value,
          label: t(`lengths.${value}`),
          ...offer(t('tilesToLay', { count: LENGTHS[value] }), mostSeats(value, mode)),
        }))}
        value={length}
        onChange={onLength}
      />
      <ChoiceGroup
        legend={t('mode')}
        options={MODES.map((value) => ({
          value,
          label: t(`modes.${value}`),
          ...offer(value === 'chaos' ? undefined : t('standardTiles'), mostSeats(length, value)),
        }))}
        value={mode}
        onChange={onMode}
      />
    </>
  );
}
