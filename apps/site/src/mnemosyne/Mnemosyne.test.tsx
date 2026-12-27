import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askAi, type AiAnswer } from '@colosseum/core/ai';
import { I18nProvider } from '@colosseum/core/i18n';
import { useAiCredentials } from '@colosseum/core/keyVault';
import { Mnemosyne } from '@/mnemosyne/Mnemosyne';
import {
  FRESH,
  nextWord,
  progressStore,
  reseeded,
  type Mode,
  type Progress,
} from '@/mnemosyne/progress';
import type { Verdict } from '@/mnemosyne/judge';
import { WORDS } from '@/mnemosyne/words';

vi.mock('@colosseum/core/ai', async (original) => ({
  ...(await original<object>()),
  askAi: vi.fn(),
}));
vi.mock('@colosseum/core/keyVault', async (original) => ({
  ...(await original<object>()),
  useAiCredentials: vi.fn(),
}));

/** The word each trial begins with, while `Math.random` always gives 0. */
function firstWord(mode: Mode) {
  const choice = nextWord(
    reseeded(FRESH, () => 0),
    mode,
  );
  if (!choice) throw new Error(`There is no first word for ${mode}`);
  return choice.word;
}
const [DEFINED, NAMED] = [firstWord('define'), firstWord('name')];
const meaningOf = ({ meanings }: typeof DEFINED) => meanings[0] ?? '';

function open(hasKey: boolean, progress: Progress = FRESH) {
  progressStore.set(progress);
  vi.mocked(useAiCredentials).mockReturnValue({
    status: 'ready',
    credentials: hasKey ? { provider: 'anthropic', key: 'test' } : null,
  });
  render(
    <I18nProvider>
      <Mnemosyne />
    </I18nProvider>,
  );
  return userEvent.setup();
}

const reply = (answer: AiAnswer<Verdict>) => vi.mocked(askAi).mockResolvedValue(answer);
const verdict = (value: Partial<Verdict>): AiAnswer<Verdict> => ({
  ok: true,
  value: { correct: false, hint: '', ...value },
});
const field = () => screen.getByLabelText('Your answer');

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.mocked(askAi).mockReset();
  progressStore.set(FRESH);
});

describe('without a key', () => {
  it('lets the learner compare a definition for themselves', async () => {
    const user = open(false);
    await user.click(screen.getByRole('radio', { name: /Define it/ }));
    await user.type(field(), 'honest');
    expect(screen.queryByText(meaningOf(DEFINED))).toBeNull();
    await user.type(field(), '{Enter}');
    await screen.findByText(meaningOf(DEFINED));
    screen.getByText(DEFINED.example);
    screen.getByText('You wrote: honest');
    expect(progressStore.get().count).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Mine matched' }));
    expect(progressStore.get().won).toEqual([DEFINED.word]);
    expect(askAi).not.toHaveBeenCalled();
  });

  it('shows the answer after three wrong names, and brings the word back later', async () => {
    const user = open(false);
    await user.click(screen.getByRole('radio', { name: /Name it/ }));
    screen.getByText(meaningOf(NAMED));
    // How it is said would give it away.
    expect(screen.queryByText(NAMED.say)).toBeNull();
    await user.type(field(), 'wrong{Enter}');
    await screen.findByText(/2 tries left/);
    await user.type(field(), '{Enter}');
    await screen.findByText(/1 try left/);
    expect(screen.queryByText(NAMED.word)).toBeNull();
    await user.type(field(), '{Enter}');
    await screen.findByText(NAMED.word);
    screen.getByText(NAMED.say);
    screen.getByText(NAMED.example);
    expect(progressStore.get().missed).toMatchObject([{ word: { word: NAMED.word }, due: 4 }]);
  });

  it('does not count an empty answer', async () => {
    const user = open(false);
    await user.click(screen.getByRole('radio', { name: /Name it/ }));
    await user.type(field(), '   {Enter}');
    expect(screen.queryByText(/left/)).toBeNull();
  });

  it('suggests a key once every word is won', async () => {
    const user = open(false, { ...FRESH, won: WORDS.map(({ word }) => word) });
    await user.click(screen.getByRole('radio', { name: /Define it/ }));
    await screen.findByText(/With a key of your own/);
  });

  it('erases progress only after asking', async () => {
    const user = open(false, { ...FRESH, won: ['candid'] });
    await user.click(screen.getByText('Your words'));
    await user.click(screen.getByRole('button', { name: 'Erase my progress' }));
    expect(progressStore.get().won).toEqual(['candid']);
    await user.click(screen.getByRole('button', { name: 'Erase everything?' }));
    expect(progressStore.get()).toEqual(reseeded(FRESH, () => 0));
  });

  it('finds words for a meaning among those kept here, and says so', async () => {
    const user = open(false);
    await user.click(screen.getByRole('radio', { name: /Find me a word/ }));
    await user.type(
      screen.getByLabelText(/meaning you have in mind/),
      'lasting a short time{Enter}',
    );
    await screen.findByText('ephemeral');
    screen.getByText(/only the words kept here are searched/);
    expect(progressStore.get().count).toBe(0);
    expect(askAi).not.toHaveBeenCalled();
  });
});

describe('with a key', () => {
  it('accepts any word that truly fits, and tells which one it had in mind', async () => {
    reply(verdict({ correct: true }));
    const user = open(true);
    await user.click(screen.getByRole('radio', { name: /Name it/ }));
    await user.type(field(), 'something else{Enter}');
    await screen.findByText(new RegExp(`something else.*fits.*${NAMED.word}`));
    expect(progressStore.get().won).toEqual([NAMED.word]);
  });

  it('shows the hint for a wrong definition, as plain text', async () => {
    reply(verdict({ hint: 'Think of <b>honesty</b>.' }));
    const user = open(true);
    await user.click(screen.getByRole('radio', { name: /Define it/ }));
    await user.type(field(), 'sweet{Enter}');
    await screen.findByText(/Think of <b>honesty<\/b>\./);
  });

  it('does not pay to judge the exact word', async () => {
    const user = open(true);
    await user.click(screen.getByRole('radio', { name: /Name it/ }));
    await user.type(field(), `${NAMED.word.toUpperCase()}{Enter}`);
    await screen.findByText(/Correct\./);
    expect(askAi).not.toHaveBeenCalled();
  });

  it('hands the decision over, without costing a try, when the AI fails', async () => {
    reply({ ok: false, reason: 'limited' });
    const user = open(true);
    await user.click(screen.getByRole('radio', { name: /Define it/ }));
    await user.type(field(), 'honest{Enter}');
    await screen.findByText(/reached a limit/);
    expect(progressStore.get().count).toBe(0);
    screen.getByRole('button', { name: 'Mine matched' });
  });
});
