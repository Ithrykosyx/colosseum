import { useTranslations } from 'use-intl';
import { FoldedScroll, Rule, Scroll, Scrolls, Steps } from '@colosseum/ui/components/Scroll';
import { BLOCK_ICONS, FORGE_ICONS, POWER_ICONS } from '@colosseum/ui/icons/vulcanIcons';
import { KINDS } from '@/vulcan/engine/blocks';
import { POWERS } from '@/vulcan/engine/weapons';

/** Each of them in a word. */
const STEPS = {
  aim: FORGE_ICONS.aim,
  charge: FORGE_ICONS.anvil,
  throw: FORGE_ICONS.hammer,
  topple: FORGE_ICONS.topple,
} as const;
const CONTROLS = {
  aim: FORGE_ICONS.aim,
  turn: FORGE_ICONS.around,
  zoom: FORGE_ICONS.closer,
  throw: FORGE_ICONS.hammer,
  height: FORGE_ICONS.topple,
} as const;

const entries = <T extends object>(from: T) => Object.entries(from) as [keyof T, T[keyof T]][];

export function Help() {
  const t = useTranslations('vulcan');
  return (
    <Scrolls>
      <Scroll title={t('controls')}>
        <Steps
          of={entries(STEPS).map(([step, icon]) => ({ icon, name: t(`ruleSteps.${step}`) }))}
        />
        {entries(CONTROLS).map(([each, icon]) => (
          <Rule
            key={each}
            icon={icon}
            title={t(`controlNames.${each}`)}
            text={t(`control.${each}`)}
          />
        ))}
      </Scroll>
      <Scroll title={t('blocks')}>
        {KINDS.map((kind) => (
          <Rule
            key={kind}
            icon={BLOCK_ICONS[kind]}
            title={t(`block.${kind}`)}
            text={t(`blockHints.${kind}`)}
          />
        ))}
      </Scroll>
      <FoldedScroll icon={POWER_ICONS.bolt} title={t('powersTitle')}>
        {POWERS.map((power) => (
          <Rule
            key={power}
            icon={POWER_ICONS[power]}
            title={t(`weapons.${power}`)}
            text={t(`weaponHints.${power}`)}
          />
        ))}
      </FoldedScroll>
    </Scrolls>
  );
}
