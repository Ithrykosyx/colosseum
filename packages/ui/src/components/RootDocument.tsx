import type { ReactNode } from 'react';
import '@fontsource-variable/cinzel/index.css';
import { DEFAULT_PREFERENCES, PREFERENCES_SCRIPT } from '@colosseum/core/preferenceOptions';
import { AppShell, type ShellApp } from '@colosseum/ui/components/AppShell';
import '@colosseum/ui/styles/global.css';
import { TOKENS_CSS } from '@colosseum/ui/styles/tokens';

/** The <html> of every app. Hydration warnings are off because the script edits its attributes. */
export function RootDocument({ app, children }: { app: ShellApp; children: ReactNode }) {
  return (
    <html
      lang={DEFAULT_PREFERENCES.locale}
      data-theme={DEFAULT_PREFERENCES.theme}
      data-vision={DEFAULT_PREFERENCES.vision}
      suppressHydrationWarning
    >
      <head>
        <style dangerouslySetInnerHTML={{ __html: TOKENS_CSS }} />
        <script dangerouslySetInnerHTML={{ __html: PREFERENCES_SCRIPT }} />
      </head>
      <body>
        <AppShell app={app}>{children}</AppShell>
      </body>
    </html>
  );
}
