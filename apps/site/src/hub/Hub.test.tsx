import { render, screen, within } from '@testing-library/react';
import { IntlProvider } from 'use-intl';
import { expect, it } from 'vitest';
import { APPS, appUrl } from '@colosseum/core/apps';
import en from '@colosseum/core/messages/en.json';
import { Hub } from '@/hub/Hub';

it('shows each app as a name and a tag, and links the whole card when it can be opened', () => {
  render(
    <IntlProvider locale="en" messages={en} timeZone="UTC">
      <Hub />
    </IntlProvider>,
  );
  const cards = within(screen.getByRole('region', { name: 'Apps' })).getAllByRole('listitem');
  expect(cards).toHaveLength(APPS.length);
  APPS.forEach((app, index) => {
    const card = cards[index];
    if (!card) throw new Error(`${app.id} has no card`);
    const { name, tag } = en.apps[app.id];
    const link = within(card).queryByRole<HTMLAnchorElement>('link');
    expect(card.textContent).toBe(name + tag + (app.status === 'live' ? '' : en.hub.planned));
    expect(link?.href).toBe(app.status === 'live' ? appUrl(app) : undefined);
    expect(link?.textContent).toBe(app.status === 'live' ? name + tag : undefined);
  });
});
