import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '@colosseum/core/i18n';
import { startMatch, type Result } from '@/vulcan/engine/match';
import { honorsStore, keepMedal } from '@/vulcan/save';
import { Verdict } from '@/vulcan/Verdict';
import { Vulcan } from '@/vulcan/Vulcan';

const user = userEvent.setup();

const open = () =>
  render(
    <I18nProvider>
      <Vulcan />
    </I18nProvider>,
  );

/** Shows how the first level of the campaign ended. */
function finish(result: Result, onPlay = vi.fn()) {
  const rules = { goal: 'gold', rounds: 6, medals: [2, 3, 6] } as const;
  const match = { ...startMatch(rules, [{ bot: false, powers: [] }]), taken: [3], result };
  render(
    <I18nProvider>
      <Verdict
        challenge={{ mode: 'campaign', level: 0 }}
        match={match}
        onAgain={vi.fn()}
        onPlay={onPlay}
        onLeave={vi.fn()}
      />
    </I18nProvider>,
  );
  return onPlay;
}

beforeEach(() => {
  // jsdom has no matchMedia.
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  honorsStore.clear();
});

it('opens the next level once there is a medal', () => {
  keepMedal('kindling', 2);
  open();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /Kindling.*Silver/ }).disabled).toBe(
    false,
  );
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /The colonnade/ }).disabled).toBe(
    false,
  );
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /Greek fire/ }).disabled).toBe(true);
});

it('shows each way to play', async () => {
  open();
  const modes = within(screen.getByRole('navigation', { name: 'Ways to play' }));
  await user.click(modes.getByRole('button', { name: 'Castles' }));
  expect(screen.getByRole<HTMLInputElement>('radio', { name: /Timber/ }).checked).toBe(true);
  await user.click(modes.getByRole('button', { name: 'Games' }));
  screen.getByRole('radio', { name: /Tongs/ });
  await user.click(modes.getByRole('button', { name: 'Chaos' }));
  screen.getByRole('radio', { name: /Inferno/ });
});

it('says so when there is no WebGL, and leads back', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  open();
  await user.click(screen.getByRole('button', { name: /The apprentice/ }));
  await screen.findByText(/lacks WebGL 2/, undefined, { timeout: 4000 });
  await user.click(screen.getByRole('button', { name: 'Leave' }));
  screen.getByRole('button', { name: /The apprentice/ });
});

it('keeps the medal of a level that was won, and goes on to the next', async () => {
  const onPlay = finish({ winners: [0], medal: 2, hearth: false });
  expect(honorsStore.get().medals.kindling).toBe(2);
  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(onPlay).toHaveBeenCalledWith({ mode: 'campaign', level: 1 });
});

it('says that the sacred fire fell, and not that the throws ran out', () => {
  finish({ winners: [], medal: null, hearth: true });
  screen.getByText('The sacred fire fell');
  expect(screen.queryByText(/Out of throws/)).toBeNull();
});

it('keeps nothing of a level that was lost', () => {
  finish({ winners: [], medal: null, hearth: false });
  screen.getByText('Still standing');
  expect(honorsStore.get().medals).toEqual({});
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
});
