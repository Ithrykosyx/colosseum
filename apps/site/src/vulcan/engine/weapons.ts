import type { Vec } from '@/vulcan/engine/blocks';

/** In the order the gods come in: three brothers, the twins, and then those of the second chapter. */
export const POWERS = [
  'bolt',
  'arrows',
  'quake',
  'abyss',
  'moon',
  'spear',
  'feathers',
  'ember',
  'winter',
] as const;
export type Power = (typeof POWERS)[number];
export type Weapon = 'hammer' | Power;

/** What a throw sends flying. A bolt, a quake and the abyss send nothing. */
export interface Missile {
  radius: number;
  mass: number;
  /** Slowest and fastest, in meters a second. */
  speed: readonly [cold: number, white: number];
  /** How much of the pull downward it feels, and how much once it has struck. */
  gravity: number;
  spent: number;
  /** How much harder than its weight it strikes. */
  bite: number;
  /** Where each one goes, in degrees to the side. */
  fan: readonly number[];
}

export const MISSILES: Record<Exclude<Weapon, 'bolt' | 'quake' | 'abyss'>, Missile> = {
  hammer: { radius: 0.5, mass: 4.5, speed: [18, 40], gravity: 0.55, spent: 1, bite: 1, fan: [0] },
  moon: { radius: 1.5, mass: 50, speed: [12, 22], gravity: 0.1, spent: 0.5, bite: 0.2, fan: [0] },
  arrows: {
    radius: 0.24,
    mass: 1.3,
    speed: [28, 60],
    gravity: 0.1,
    spent: 1,
    bite: 2.2,
    fan: [-4.5, 0, 4.5],
  },
  spear: { radius: 0.2, mass: 3, speed: [40, 62], gravity: 0, spent: 1, bite: 1, fan: [0] },
  feathers: {
    radius: 0.24,
    mass: 2.4,
    speed: [24, 24],
    gravity: 0,
    spent: 1,
    bite: 1,
    fan: [0, -30, 30, -60, 60],
  },
  ember: { radius: 0.42, mass: 0.2, speed: [34, 34], gravity: 0, spent: 1, bite: 0.8, fan: [0] },
  winter: { radius: 0.5, mass: 0.2, speed: [18, 34], gravity: 0.4, spent: 1, bite: 0.3, fan: [0] },
};

export const isMissile = (weapon: Weapon): weapon is keyof typeof MISSILES => weapon in MISSILES;

export interface Shot {
  weapon: Weapon;
  /** Where it is thrown from. */
  from: Vec;
  /** Where it goes at white heat. Any cooler and it drops short of it. */
  to: Vec;
  /** From 0, dull red, to 1, white. The gods call it something else, but it works alike. */
  heat: number;
}

export const GRAVITY = 22;

const speedAt = ({ speed: [cold, white] }: Missile, heat: number) => cold + (white - cold) * heat;

/** The way each missile of a shot sets off, aimed so that it meets the mark at white heat. */
export function velocitiesOf({ from, to, heat }: Shot, missile: Missile): Vec[] {
  const [x, y, z] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const time = Math.hypot(x, y, z) / missile.speed[1];
  const rise = y + (GRAVITY * missile.gravity * time ** 2) / 2;
  const scale = speedAt(missile, heat) / (Math.hypot(x, rise, z) || 1);
  return missile.fan.map((degrees) => {
    const angle = (degrees * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return [(x * cos - z * sin) * scale, rise * scale, (x * sin + z * cos) * scale];
  });
}

/** What more heat buys, for the powers it does not only throw further. */
export const spearDepth = (heat: number) => 3 + Math.round(heat * 4);
export const featherCount = (heat: number) => 1 + Math.round(heat * 4);
export const frostRadius = (heat: number) => 1.8 + heat * 1.7;
export const abyssRadius = (heat: number) => 3 + heat * 2;
export const abyssHunger = (heat: number) => 3 + Math.round(heat * 6);
export const QUAKE_RADIUS = 9;
/** How many blocks a thunderbolt bores through, and how far it bursts from where it ends. */
export const boltDepth = (heat: number) => 4 + Math.round(heat * 6);
export const thunderRadius = (heat: number) => 2.4 + heat * 1.4;
/** How often each weapon is drawn for one throw. */
export const volleysOf = (weapon: Weapon) => (weapon === 'arrows' || weapon === 'ember' ? 2 : 1);
/** An ember burns already. Everything else has to be charged before it is thrown. */
export const isCharged = (weapon: Weapon): weapon is Exclude<Weapon, 'ember'> => weapon !== 'ember';
