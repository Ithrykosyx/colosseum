import { z } from 'zod';
import { createCookieStore } from '@colosseum/core/cookieStore';
import { ENDINGS, type Ending } from '@/erebus/game/endings';

const RANGES = {
  brightness: { min: 0.1, max: 3, step: 0.1 },
  sensitivity: { min: 0.2, max: 3, step: 0.1 },
} as const;
export type SettingName = keyof typeof RANGES;
export type Settings = Record<SettingName, number>;

export const DEFAULTS: Settings = { brightness: 1, sensitivity: 1 };

const within = ({ min, max }: { min: number; max: number }) => z.number().min(min).max(max);

/** Null until the player has calibrated, which is how a first visit is recognised. */
export const settings = createCookieStore<Settings | null>({
  name: 'erebus.settings',
  schema: z.object({
    brightness: within(RANGES.brightness),
    sensitivity: within(RANGES.sensitivity).default(DEFAULTS.sensitivity),
  }),
  fallback: null,
});

export function changeSetting(name: SettingName, value: number): void {
  const { min, max } = RANGES[name];
  const clamped = Math.round(Math.min(Math.max(value, min), max) * 10) / 10;
  settings.set({ ...(settings.get() ?? DEFAULTS), [name]: clamped });
}

export const rangeOf = (name: SettingName) => RANGES[name];

/** Which ways out have ever been found. */
export const endings = createCookieStore<readonly Ending[]>({
  name: 'erebus.endings',
  schema: z.array(z.enum(ENDINGS)),
  fallback: [],
});
