'use client';

import { z } from 'zod';
import { createCookieStore } from '@colosseum/core/cookieStore';
import {
  DEFAULT_PREFERENCES,
  LOCALES,
  PREFERENCES_COOKIE,
  THEMES,
  VISION_MODES,
  type Locale,
  type Preferences,
} from '@colosseum/core/preferenceOptions';

const preferencesSchema: z.ZodType<Preferences> = z.object({
  theme: z.enum(THEMES).catch(DEFAULT_PREFERENCES.theme),
  vision: z.enum(VISION_MODES).catch(DEFAULT_PREFERENCES.vision),
  locale: z.enum(LOCALES).catch(DEFAULT_PREFERENCES.locale),
});

export function matchLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const base = language.toLowerCase().split('-')[0];
    const match = LOCALES.find((locale) => locale === base);
    if (match) return match;
  }
  return DEFAULT_PREFERENCES.locale;
}

const store = createCookieStore<Preferences>({
  name: PREFERENCES_COOKIE,
  schema: preferencesSchema,
  fallback: DEFAULT_PREFERENCES,
  browserFallback: () => ({ ...DEFAULT_PREFERENCES, locale: matchLocale(navigator.languages) }),
  shared: true,
});

export const usePreferences = store.useValue;

export function updatePreferences(patch: Partial<Preferences>): void {
  store.set({ ...store.get(), ...patch });
}
