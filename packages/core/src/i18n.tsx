'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { IntlProvider } from 'use-intl';
import en from '@colosseum/core/messages/en.json';
import type { Locale } from '@colosseum/core/preferenceOptions';
import { usePreferences } from '@colosseum/core/preferences';

export type Messages = typeof en;

declare module 'use-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: Messages;
  }
}

const LOADERS: Record<Locale, () => Promise<Messages>> = {
  en: () => Promise.resolve(en),
  es: () => import('@colosseum/core/messages/es.json').then((module) => module.default),
  fr: () => import('@colosseum/core/messages/fr.json').then((module) => module.default),
  sv: () => import('@colosseum/core/messages/sv.json').then((module) => module.default),
  ja: () => import('@colosseum/core/messages/ja.json').then((module) => module.default),
};

/** Serves strings in the preferred language, keeping the previous one until the next has loaded. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const { locale } = usePreferences();
  const [loaded, setLoaded] = useState<{ locale: Locale; messages: Messages }>({
    locale: 'en',
    messages: en,
  });

  useEffect(() => {
    let cancelled = false;
    LOADERS[locale]()
      .then((messages) => {
        if (!cancelled) setLoaded({ locale, messages });
      })
      .catch((error: unknown) => console.error(`Could not load "${locale}" messages`, error));
    return () => {
      cancelled = true;
    };
  }, [locale]);

  useEffect(() => {
    document.documentElement.lang = loaded.locale;
  }, [loaded.locale]);

  return (
    <IntlProvider locale={loaded.locale} messages={loaded.messages} timeZone="UTC">
      {children}
    </IntlProvider>
  );
}
