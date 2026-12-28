import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import en from '@colosseum/core/messages/en.json';
import { roomStore } from '@/trivia/save';
import { Trivia } from '@/trivia/Trivia';

vi.mock('@colosseum/core/keyVault', () => ({
  useAiCredentials: () => ({ status: 'ready', credentials: null }),
}));

/** A relay that never answers, so that no test goes out to the internet. */
class Silent {
  static OPEN = 1;
  readyState = 0;
  close = () => undefined;
}

const show = () =>
  render(
    <IntlProvider locale="en" messages={en} timeZone="UTC">
      <Trivia />
    </IntlProvider>,
  );
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  vi.stubGlobal('WebSocket', Silent);
  localStorage.clear();
  document.cookie = 'trivia.habits=; Max-Age=0; Path=/';
  history.replaceState(null, '', '/');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openRoom() {
  show();
  await userEvent.type(screen.getByLabelText('Your name'), 'Ada');
  await press('Open a room');
  await screen.findByRole('button', { name: 'Start' });
}

it('asks for a name before anything else', async () => {
  show();
  await press('Open a room');
  expect(screen.getByRole('alert').textContent).toBe(en.trivia.noName);
});

it('says so when what was typed cannot be a room code', async () => {
  show();
  await userEvent.type(screen.getByLabelText('Your name'), 'Ada');
  await userEvent.type(screen.getByLabelText('Room code'), 'hello');
  await press('Enter');
  expect(screen.getByRole('alert').textContent).toBe(en.rooms.badCode);
});

it('offers the room in an invitation, and nothing else', () => {
  history.replaceState(null, '', '/BCDFGH');
  show();
  expect(screen.getByRole('button', { name: 'Join BCDFGH' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Open a room' })).toBeNull();
});

it('finds a category by typing part of it', async () => {
  await openRoom();
  await userEvent.type(screen.getByLabelText(en.trivia.searchPack), 'sander{Enter}');
  expect(screen.getByRole('button', { name: 'Remove Brandon Sanderson' })).toBeTruthy();
});

it('can be played with the keyboard, from the question to the host’s last word', async () => {
  await openRoom();
  await press('Start');
  const field = await screen.findByLabelText('Your answer');
  expect(document.activeElement).toBe(field);
  await userEvent.click(screen.getByRole('radio', { name: '8' }));
  await userEvent.type(field, 'certainly not this{Enter}');
  expect(await screen.findByText('certainly not this')).toBeTruthy();
  await press('Count it as right');
  expect(screen.getByText('+8')).toBeTruthy();
  await press('Next question');
  expect(await screen.findByText('Question 2 of 10')).toBeTruthy();
  expect(screen.getByText('42 left for this and 8 more questions')).toBeTruthy();
});

it('takes up a game after the page was closed', async () => {
  await openRoom();
  await press('Start');
  await screen.findByLabelText('Your answer');
  const code = roomStore.get()?.code ?? '';
  // It is in the address as well, so that loading the page again leads back to it.
  expect(location.pathname).toBe(`/${code}`);
  act(cleanup);
  show();
  await press(`Return to your room ${code}`);
  expect(await screen.findByText('Question 1 of 10')).toBeTruthy();
});
