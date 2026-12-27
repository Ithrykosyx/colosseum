import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'use-intl';
import { afterEach, expect, it, vi } from 'vitest';
import en from '@colosseum/core/messages/en.json';
import { Console } from '@colosseum/ui/components/Console';

afterEach(cleanup);

function setUp() {
  const run = vi.fn(() => true);
  const onToggle = vi.fn();
  render(
    <IntlProvider locale="en" messages={en} timeZone="UTC">
      <input aria-label="Name" />
      <button type="button">Play</button>
      <Console
        commands={[{ name: 'give_items', takes: [{ from: 3, to: 7, all: true }], run }]}
        onToggle={onToggle}
      />
    </IntlProvider>,
  );
  return { user: userEvent.setup(), run, onToggle };
}

it('opens and closes with the tilde, and gives the focus back', async () => {
  const { user, onToggle } = setUp();
  screen.getByRole('button', { name: 'Play' }).focus();
  expect(screen.queryByRole('dialog')).toBeNull();
  await user.keyboard('~');
  expect(document.activeElement).toBe(screen.getByLabelText('Command'));
  await user.keyboard('~');
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Play' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(onToggle.mock.calls).toEqual([[true], [false]]);
});

it('can also be closed without a keyboard', async () => {
  const { user } = setUp();
  await user.keyboard('~');
  await user.click(screen.getByRole('button', { name: 'Close console' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('leaves the tilde alone while someone is writing', async () => {
  const { user } = setUp();
  await user.type(screen.getByLabelText('Name'), 'a~b');
  expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('a~b');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('runs what it knows, and shows anything else only as text', async () => {
  const { user, run } = setUp();
  await user.keyboard('~');
  await user.type(screen.getByLabelText('Command'), 'give_items_3{Enter}');
  expect(run.mock.calls).toEqual([[3]]);
  const log = screen.getByRole('log');
  within(log).getByText('Done.');
  // What cannot be in a command is dropped as it is typed.
  await user.type(screen.getByLabelText('Command'), '<b>GIVE items</b>;{Enter}');
  within(log).getByText('bitemsb');
  within(log).getByText('Unknown command.');
  expect(run).toHaveBeenCalledTimes(1);
});

it('brings back earlier commands with the arrow keys', async () => {
  const { user, run } = setUp();
  await user.keyboard('~');
  await user.keyboard('give_items_3{Enter}give_items_all{Enter}{ArrowUp}{ArrowUp}{Enter}');
  expect(run.mock.calls).toEqual([[3], ['all'], [3]]);
});
