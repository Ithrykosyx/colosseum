import type { Vec } from '@/vulcan/engine/blocks';

export const POWERS = ['bolt', 'moon', 'quake', 'arrows'] as const;
export type Power = (typeof POWERS)[number];
export type Weapon = 'hammer' | Power;

/** What a throw sends flying. A bolt and a quake send nothing. */
export interface Missile {
  radius: number;
  mass: number;
  /** Slowest and fastest, in meters a second. */
  speed: readonly [cold: number, white: number];
  /** How much of the pull downward it feels. */
  gravity: number;
  /** How much harder than its weight it strikes. */
  bite: number;
  /** Where each one goes, in degrees to the side. */
  fan: readonly number[];
}

export const MISSILES: Record<Exclude<Weapon, 'bolt' | 'quake'>, Missile> = {
  hammer: { radius: 0.5, mass: 4.5, speed: [18, 40], gravity: 0.55, bite: 1, fan: [0] },
  moon: { radius: 1.35, mass: 9, speed: [9, 17], gravity: 0.1, bite: 0.25, fan: [0] },
  arrows: {
    radius: 0.24,
    mass: 1.3,
    speed: [28, 60],
    gravity: 0.1,
    bite: 2.2,
    fan: [-4.5, 0, 4.5],
  },
};

export const isMissile = (weapon: Weapon): weapon is keyof typeof MISSILES => weapon in MISSILES;

export interface Shot {
  weapon: Weapon;
  /** Where it is thrown from. */
  from: Vec;
  /** Where it goes at white heat. Any cooler and it drops short of it. */
  to: Vec;
  /** From 0, dull red, to 1, white. */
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
