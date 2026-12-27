import type { ReactNode } from 'react';
import { FORGE_ICONS, POWER_ICONS } from '@colosseum/ui/icons/vulcanIcons';
import type { Weapon } from '@/vulcan/engine/weapons';

export const NUMERALS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
] as const;

/** What a weapon looks like as a sign, in its own colors or in those of what is around it. */
export function WeaponIcon({
  of,
  colored = true,
  size,
}: {
  of: Weapon;
  colored?: boolean;
  size?: number;
}): ReactNode {
  const Icon = of === 'hammer' ? FORGE_ICONS.hammer : POWER_ICONS[of];
  return <Icon colored={colored} size={size} />;
}
