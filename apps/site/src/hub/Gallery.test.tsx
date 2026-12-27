import { readdirSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { IntlProvider } from 'use-intl';
import { expect, it } from 'vitest';
import en from '@colosseum/core/messages/en.json';
import { Gallery } from '@/hub/Gallery';

/** Wrappers around a whole page, which is where they can be seen working. */
/** Shown on every page already, or, like the console, not meant to be found. */
const NOT_PREVIEWED = ['AppHeader', 'AppShell', 'Console', 'QuickAccess', 'RootDocument'];

it('previews every shared component', () => {
  const directory = path.resolve(import.meta.dirname, '../../../../packages/ui/src/components');
  const components = readdirSync(directory)
    .filter((file) => file.endsWith('.tsx') && !file.endsWith('.test.tsx'))
    .map((file) => file.replace('.tsx', ''))
    .filter((name) => !NOT_PREVIEWED.includes(name));

  render(
    <IntlProvider locale="en" messages={en} timeZone="UTC">
      <Gallery />
    </IntlProvider>,
  );
  // Matched by the code in the card's heading, because a sample may carry the component's name too.
  for (const name of components) {
    expect(screen.getByText(name, { selector: 'h3 > code' })).toBeTruthy();
  }
});
