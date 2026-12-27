'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import type { AppId } from '@colosseum/core/apps';
import { I18nProvider } from '@colosseum/core/i18n';
import { usePreferences } from '@colosseum/core/preferences';
import { QuickAccess } from '@colosseum/ui/components/QuickAccess';
import { RestartContext } from '@colosseum/ui/hooks/useRestart';

/** Which app this is; the hub is the Colosseum itself rather than one of its apps. */
export type ShellApp = AppId | 'hub';

function DocumentTitle({ app }: { app: ShellApp }) {
  const t = useTranslations();
  const title = app === 'hub' ? t('hub.title') : t(`apps.${app}.name`);
  useEffect(() => {
    document.title = title;
  }, [title]);
  return null;
}

/**
 * What every app shares: languages, preferences and quick access. Restarting remounts the app, once
 * whatever `useRestart` says to forget is gone.
 */
export function AppShell({ app, children }: { app: ShellApp; children: ReactNode }) {
  const { theme, vision } = usePreferences();
  const [run, setRun] = useState(0);
  const [forgetting] = useState(() => new Set<() => void>());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.vision = vision;
  }, [theme, vision]);

  function restart() {
    for (const forget of forgetting) forget();
    setRun(run + 1);
  }

  return (
    <I18nProvider>
      <DocumentTitle app={app} />
      <QuickAccess onRestart={restart} />
      <RestartContext value={forgetting}>
        <Fragment key={run}>{children}</Fragment>
      </RestartContext>
    </I18nProvider>
  );
}
