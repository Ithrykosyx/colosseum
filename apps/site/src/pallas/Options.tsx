import { useTranslations } from 'use-intl';
import { ChoiceGroup } from '@colosseum/ui/components/ChoiceGroup';
import { LENGTHS, type Length } from '@/pallas/engine/state';
import { MODES, type Mode } from '@/pallas/engine/tiles';

interface OptionsProps {
  length: Length;
  mode: Mode;
  onLength: (length: Length) => void;
  onMode: (mode: Mode) => void;
}

/** For how long to play, and with which tiles. */
export function Options({ length, mode, onLength, onMode }: OptionsProps) {
  const t = useTranslations('pallas');
  return (
    <>
      <ChoiceGroup
        legend={t('length')}
        options={(['short', 'standard', 'long'] as const).map((value) => ({
          value,
          label: t(`lengths.${value}`),
          hint: t('tilesToLay', { count: LENGTHS[value] }),
        }))}
        value={length}
        onChange={onLength}
      />
      <ChoiceGroup
        legend={t('mode')}
        options={MODES.map((value) => ({
          value,
          label: t(`modes.${value}`),
          hint: t(`modeHints.${value}`),
        }))}
        value={mode}
        onChange={onMode}
      />
    </>
  );
}
