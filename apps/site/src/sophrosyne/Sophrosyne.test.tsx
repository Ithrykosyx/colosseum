import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addDays, todayKey } from '@colosseum/core/dates';
import { I18nProvider } from '@colosseum/core/i18n';
import { EMPTY, journalStore, type Goal } from '@/sophrosyne/journal';
import { Sophrosyne } from '@/sophrosyne/Sophrosyne';

const goal = (id: string, name: string): Goal => ({
  id,
  name,
  kind: 'resist',
  why: '',
  days: [0, 1, 2, 3, 4, 5, 6],
  created: todayKey(),
  ended: null,
});

function open() {
  render(
    <I18nProvider>
      <Sophrosyne />
    </I18nProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  // jsdom has neither.
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  journalStore.clear();
});

it('adds a first goal, marks today, and takes the mark back', async () => {
  const user = open();
  await user.click(screen.getByRole('button', { name: 'Add goal' }));
  screen.getByText('Give it a name and at least one day.');
  await user.type(screen.getByLabelText('Goal'), 'Less sugar');
  await user.click(screen.getByRole('button', { name: 'Add goal' }));

  const card = screen.getByRole('region', { name: 'Less sugar' });
  await user.click(screen.getByRole('checkbox', { name: 'Struggled but held' }));
  within(card).getByText('1 of 1');
  await user.click(screen.getByRole('checkbox', { name: 'Struggled but held' }));
  within(card).getByText('0 of 0');
});

it('keeps several goals apart on the same day', async () => {
  journalStore.set({ ...EMPTY, goals: [goal('a', 'Sugar'), goal('b', 'Phone')] });
  const user = open();
  const sugar = screen.getByRole('group', { name: 'Sugar' });
  await user.click(within(sugar).getByRole('checkbox', { name: 'Slipped' }));
  screen.getByText(/information, not a verdict/);
  const marks = journalStore.get().days[todayKey()]?.marks;
  expect(marks).toEqual({ a: { outcome: 'slipped', urge: null } });
  screen.getByRole('button', { name: /Sugar: Slipped/ });
});

it('does not let a day that has not come be marked, but takes events for it', async () => {
  journalStore.set({ ...EMPTY, goals: [goal('a', 'Sugar')] });
  const user = open();
  const today = todayKey();
  document.querySelector<HTMLElement>(`[data-day="${today}"]`)?.focus();
  await user.keyboard('{ArrowRight}');
  const tomorrow = addDays(today, 1);
  expect(document.activeElement?.getAttribute('data-day')).toBe(tomorrow);

  const held = screen.getByRole('checkbox', { name: 'Held strong' });
  expect(held.matches(':disabled')).toBe(true);
  await user.type(screen.getByLabelText('New event'), 'Dinner{Enter}');
  expect(journalStore.get().days[tomorrow]?.events).toMatchObject([{ name: 'Dinner' }]);
});

it('shows a recurring check-in on the day, with room for thoughts', async () => {
  journalStore.set({ ...EMPTY, goals: [goal('a', 'Sugar')] });
  const user = open();
  await user.click(screen.getByText('Recurring check-ins'));
  await user.click(screen.getByRole('button', { name: 'Add “Evening reflection”' }));
  await user.click(screen.getByRole('checkbox', { name: /Evening reflection/ }));
  await user.type(screen.getByLabelText('Thoughts on this check-in'), 'Quiet day');
  const kept = Object.values(journalStore.get().days[todayKey()]?.checkIns ?? {});
  expect(kept).toEqual([{ done: true, thoughts: 'Quiet day' }]);
});

it('uses the trigger that already exists when it is typed again', async () => {
  const user = open();
  await user.type(screen.getByLabelText('Something else'), 'STRESS{Enter}');
  expect(journalStore.get().days[todayKey()]?.triggers).toEqual(['stress']);
});

it('refuses a file it cannot read, and changes nothing', async () => {
  journalStore.set({ ...EMPTY, goals: [goal('a', 'Sugar')] });
  const user = open();
  const input = document.querySelector<HTMLInputElement>('input[type=file]');
  if (!input) throw new Error('No file input');
  await user.upload(input, new File(['{}'], 'other.json', { type: 'application/json' }));
  await screen.findByText(/not a backup this app can read/);
  expect(journalStore.get().goals).toHaveLength(1);
});
