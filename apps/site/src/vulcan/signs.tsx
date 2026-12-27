import type { ReactNode } from 'react';
import { GOD_ICONS } from '@colosseum/ui/icons/pallasIcons';
import { FORGE_ICONS } from '@colosseum/ui/icons/vulcanIcons';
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
] as const;

export const WEAPON_ICONS: Record<Weapon, ReactNode> = {
  hammer: <FORGE_ICONS.hammer colored />,
  bolt: <GOD_ICONS.zeus colored />,
  moon: <FORGE_ICONS.moon colored />,
  quake: <GOD_ICONS.poseidon colored />,
  arrows: <FORGE_ICONS.arrows colored />,
};
