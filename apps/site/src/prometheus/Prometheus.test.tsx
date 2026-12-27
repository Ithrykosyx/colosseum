import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { deleteCookie } from '@colosseum/core/cookies';
import { I18nProvider } from '@colosseum/core/i18n';
import { Prometheus } from '@/prometheus/Prometheus';

beforeEach(() => {
  // jsdom cannot draw; the engine has its own tests.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  render(
    <I18nProvider>
      <Prometheus />
    </I18nProvider>,
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  deleteCookie('prometheus.flags', { shared: false });
});

const custom = (legend: string) =>
  within(screen.getByRole('group', { name: legend })).getByRole('radio', { name: 'Custom' });

async function choose(user: ReturnType<typeof userEvent.setup>, field: string, name: string) {
  await user.click(screen.getByRole('combobox', { name: field }));
  await user.type(screen.getByRole('combobox', { name: 'Search' }), `${name}{Enter}`);
}

it('starts with a palette, and shows no flag until one is chosen', async () => {
  const user = userEvent.setup();
  screen.getByRole('img', { name: 'Faceted wallpaper: Dusk' });
  await user.click(screen.getByRole('radio', { name: 'One flag' }));
  screen.getByRole('img', { name: 'Choose a flag to see it here.' });
  const save = screen.getByRole<HTMLButtonElement>('button', { name: 'Save image' });
  expect(save.disabled).toBe(true);
  await choose(user, 'Flag', 'bisexual');
  await screen.findByRole('img', { name: 'Faceted wallpaper: Bisexual' });
});

it('mixes two flags', async () => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('radio', { name: 'Two flags' }));
  await choose(user, 'Left flag', 'lesbian');
  await choose(user, 'Right flag', 'agender');
  await screen.findByRole('img', { name: 'Faceted wallpaper: Lesbian + Agender' });
});

it('keeps the sliders behind “Custom”, and never lets the last shape be switched off', async () => {
  const user = userEvent.setup();
  expect(screen.queryByRole('checkbox', { name: 'Triangles' })).toBeNull();
  await user.click(custom('Cut'));
  await user.click(screen.getByRole('checkbox', { name: 'Triangles' }));
  await user.click(screen.getByRole('checkbox', { name: 'Pentagons' }));
  const last = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Heptagons' });
  expect(last.checked && last.disabled).toBe(true);
});

it('saves colors of one’s own as a flag, and lets them go again', async () => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Change these colors' }));
  await user.type(screen.getByLabelText('Name'), 'Embers');
  await user.click(screen.getByRole('button', { name: 'Save these colors' }));
  await screen.findByText(/Embers is saved/);
  screen.getByRole('img', { name: 'Faceted wallpaper: Embers' });

  await user.click(screen.getByRole('button', { name: 'Delete these colors' }));
  await user.click(screen.getByRole('button', { name: 'Really delete them?' }));
  expect(screen.queryByRole('combobox', { name: 'Saved colors' })).toBeNull();
  // They are still being worked on, only without a name.
  screen.getByRole('img', { name: 'Faceted wallpaper: Your own' });
});

it('does not save colors that have no name, and says why', async () => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('radio', { name: 'Your own' }));
  await user.click(screen.getByRole('button', { name: 'Save these colors' }));
  await screen.findByText(/Give these colors a name/);
});

it('finds a country by typing part of its name, without the accent', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status: 404 })));
  const user = userEvent.setup();
  await user.click(screen.getByRole('radio', { name: 'One flag' }));
  await choose(user, 'Flag', 'reunion');
  await screen.findByRole('img', { name: 'Faceted wallpaper: Réunion' });
  // The network failed here, which has to be said plainly.
  await screen.findByText('This flag could not be loaded. Choose it again to retry.');
});

it('takes a size in pixels that no device has', async () => {
  const user = userEvent.setup();
  await user.click(custom('Made for'));
  for (const side of ['Width in pixels', 'Height in pixels']) {
    await user.clear(screen.getByLabelText(side));
    await user.type(screen.getByLabelText(side), '255{Enter}');
  }
  const { style } = screen.getByRole('img', { name: 'Faceted wallpaper: Dusk' });
  expect(style.maxWidth).toBe('255px');
  expect(style.getPropertyValue('--shape')).toBe('1');
});

it('explains a formula it cannot read, and keeps the last one that worked', async () => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('radio', { name: /^Formula/ }));
  const field = screen.getByRole('textbox', { name: 'Formula' });
  await user.clear(field);
  screen.getByText('Write a formula to see it.');
  await user.type(field, 'sin(x');
  screen.getByText('The formula stops too soon. Is a bracket still open?');
  await user.type(field, ')');
  expect(screen.queryByText('The formula stops too soon. Is a bracket still open?')).toBeNull();
  screen.getByRole('img', { name: 'Formula wallpaper: Dusk' });
});
