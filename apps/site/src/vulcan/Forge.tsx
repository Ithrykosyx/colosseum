import type { ReactNode, RefObject } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@colosseum/ui/components/Button';
import { useTip } from '@colosseum/ui/hooks/useTip';
import { QuestionIcon } from '@colosseum/ui/icons/icons';
import { FORGE_ICONS } from '@colosseum/ui/icons/vulcanIcons';
import type { Snapshot } from '@/vulcan/bout';
import { nth } from '@/vulcan/engine/lists';
import { isCharged, volleysOf, type Weapon } from '@/vulcan/engine/weapons';
import { Gauge } from '@/vulcan/Gauge';
import { WeaponIcon } from '@/vulcan/signs';
import styles from '@/vulcan/Vulcan.module.css';

interface ForgeProps {
  state: Snapshot;
  name: string;
  /** Its `--heat` is set for every frame, without going through React. */
  gauge: RefObject<HTMLDivElement | null>;
  /** Where the last throw left it, to do better by. */
  lastHeat: number | null;
  onChoose: (weapon: Weapon) => void;
  onPress: () => void;
  onLift: () => void;
}

/** What to throw, how far it is charged and the button that throws it. */
export function Forge(props: ForgeProps) {
  const { state, name, gauge, lastHeat, onChoose, onPress, onLift } = props;
  const t = useTranslations('vulcan');
  const { phase, match, weapon, held } = state;
  const { bot } = nth(match.players, match.turn);
  const volleys = volleysOf(weapon);
  const loosed = state.volley + (phase === 'flying' ? 1 : 0);
  const isTongs = match.rules.goal === 'tongs';
  const powers = nth(match.left, match.turn);
  const isBusy = phase === 'heating' || phase === 'pulling';
  const canAct = !bot && (isBusy || (phase === 'aiming' && (!isTongs || held !== null)));

  return (
    <section className={styles.forge} aria-label={t('weapon')} data-idle={phase === 'over'}>
      {!isTongs && (
        <div className={styles.weapons} role="group" aria-label={t('weapon')}>
          {(['hammer', ...powers] as const).map((each) => (
            <WeaponButton
              key={each}
              weapon={each}
              label={t(`weapons.${each}`)}
              help={t(`weaponHints.${each}`)}
              chosen={each === weapon}
              disabled={bot || phase !== 'aiming' || (state.volley > 0 && each !== weapon)}
              onChoose={() => onChoose(each)}
            />
          ))}
        </div>
      )}
      {!isTongs && (
        <div className={styles.charge}>
          {powers.length > 0 && (
            <div className={styles.lender}>
              <strong aria-hidden="true">{t(`weapons.${weapon}`)}</strong>
              {weapon === 'arrows' && (
                <Left
                  of={volleys}
                  gone={loosed}
                  label={t('volleysLeft', { count: volleys - loosed })}
                  icon={<FORGE_ICONS.volley size={24} />}
                />
              )}
            </div>
          )}
          {isCharged(weapon) ? (
            <Gauge weapon={weapon} label={t(`charge.${weapon}`)} gauge={gauge} last={lastHeat} />
          ) : (
            <div className={styles.embers}>
              <Left
                of={volleys}
                gone={loosed}
                label={t('embersLeft', { count: volleys - loosed })}
                icon={<WeaponIcon of={weapon} size={46} />}
              />
            </div>
          )}
        </div>
      )}
      <div className={styles.trigger}>
        <Button
          icon={isTongs ? <FORGE_ICONS.tongs /> : <WeaponIcon of={weapon} colored={false} />}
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
              : isCharged(weapon) && phase !== 'heating'
                ? t(`charge.${weapon}`)
                : t(`release.${weapon}`)}
        </Button>
      </div>
    </section>
  );
}

/** How often something can still be thrown for the same throw. */
function Left(props: { of: number; gone: number; label: string; icon: ReactNode }) {
  const { of, gone, label, icon } = props;
  return (
    <span className={styles.volleys} role="img" aria-label={label}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} data-loosed={i < gone}>
          {icon}
        </span>
      ))}
    </span>
  );
}

interface WeaponButtonProps {
  weapon: Weapon;
  label: string;
  help: string;
  chosen: boolean;
  disabled: boolean;
  onChoose: () => void;
}

function WeaponButton(props: WeaponButtonProps) {
  const { weapon, label, help, chosen, disabled, onChoose } = props;
  const t = useTranslations('vulcan');
  const { handlers, tip } = useTip(label);
  const about = useTip(label, help, { atOnce: true, clearOf: 'section' });
  return (
    <div>
      <button
        type="button"
        className={styles.weapon}
        aria-label={label}
        aria-pressed={chosen}
        data-lent={weapon !== 'hammer'}
        disabled={disabled}
        onClick={onChoose}
        {...handlers}
      >
        <WeaponIcon of={weapon} size={30} />
      </button>
      {tip}
      <button
        type="button"
        className={styles.about}
        aria-label={t('about', { weapon: label })}
        {...about.handlers}
      >
        <span>
          <QuestionIcon size={15} />
        </span>
      </button>
      {about.tip}
    </div>
  );
}
