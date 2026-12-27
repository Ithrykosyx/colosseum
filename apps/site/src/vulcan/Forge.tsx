import type { ReactNode, RefObject } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { useTip } from '@colosseum/ui/hooks/useTip';
import { FORGE_ICONS } from '@colosseum/ui/icons/vulcanIcons';
import type { Snapshot } from '@/vulcan/bout';
import { nth } from '@/vulcan/engine/lists';
import type { Weapon } from '@/vulcan/engine/weapons';
import { HEAT_GRADIENT } from '@/vulcan/scene/heat';
import { WEAPON_ICONS } from '@/vulcan/signs';
import styles from '@/vulcan/Vulcan.module.css';

interface ForgeProps {
  state: Snapshot;
  name: string;
  /** Its `--heat` is set for every frame, without going through React. */
  gauge: RefObject<HTMLDivElement | null>;
  /** Where the heat was at the last throw, to do better by. */
  lastHeat: number | null;
  onChoose: (weapon: Weapon) => void;
  onPress: () => void;
  onLift: () => void;
}

/** What to throw, how hot it is and the button that throws it. */
export function Forge(props: ForgeProps) {
  const { state, name, gauge, lastHeat, onChoose, onPress, onLift } = props;
  const t = useTranslations('vulcan');
  const { phase, match, weapon, held } = state;
  const { bot } = nth(match.players, match.turn);
  const isTongs = match.rules.goal === 'tongs';
  const powers = nth(match.left, match.turn);
  const isBusy = phase === 'heating' || phase === 'pulling';
  const canAct = !bot && (isBusy || (phase === 'aiming' && (!isTongs || held !== null)));

  return (
    <section className={styles.forge} aria-label={t('weapon')} data-idle={phase === 'over'}>
      {powers.length > 0 && (
        <div className={styles.weapons} role="group" aria-label={t('weapon')}>
          {(['hammer', ...powers] as const).map((each) => (
            <WeaponButton
              key={each}
              icon={WEAPON_ICONS[each]}
              label={t(`weapons.${each}`)}
              help={t(`weaponHints.${each}`)}
              chosen={each === weapon}
              disabled={bot || phase !== 'aiming'}
              onChoose={() => onChoose(each)}
            />
          ))}
        </div>
      )}
      {!isTongs && (
        <div
          ref={gauge}
          className={styles.gauge}
          role="meter"
          aria-label={t('heatLevel')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
        >
          {/* A hammer lying on its side, which glows from the handle to the head. */}
          <div className={styles.iron}>
            <div className={styles.scale} style={{ backgroundImage: HEAT_GRADIENT }} />
            <div className={styles.glow} style={{ backgroundImage: HEAT_GRADIENT }} />
          </div>
          {lastHeat !== null && (
            <span className={styles.last} style={{ left: `${lastHeat * 100}%` }} />
          )}
        </div>
      )}
      <div className={styles.trigger}>
        <Button
          icon={isTongs ? <FORGE_ICONS.tongs /> : <FORGE_ICONS.hammer />}
          disabled={!canAct}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            onPress();
          }}
          onPointerUp={onLift}
          onPointerCancel={onLift}
          // From a keyboard, one press begins and the next one ends.
          onClick={(event) => {
            if (event.detail === 0) onPress();
          }}
        >
          {bot && phase === 'thinking'
            ? t('thinking', { name })
            : isTongs
              ? t(phase === 'pulling' ? 'letGo' : 'grip')
              : t(phase === 'heating' ? 'throw' : 'heat')}
        </Button>
      </div>
    </section>
  );
}

interface WeaponButtonProps {
  icon: ReactNode;
  label: string;
  help: string;
  chosen: boolean;
  disabled: boolean;
  onChoose: () => void;
}

function WeaponButton({ icon, label, help, chosen, disabled, onChoose }: WeaponButtonProps) {
  const { handlers, tip } = useTip(label, help);
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-pressed={chosen}
        disabled={disabled}
        onClick={onChoose}
        {...handlers}
      >
        {icon}
      </button>
      {tip}
    </>
  );
}
