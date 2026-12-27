import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteCookie, readCookie } from '@colosseum/core/cookies';
import { saveAiCredentials } from '@colosseum/core/keyVault';
import { AppShell } from '@colosseum/ui/components/AppShell';
import { useRestart } from '@colosseum/ui/hooks/useRestart';

const KEY = 'test-key-0123456789abcdef';

const forget = vi.fn();
function StatefulApp() {
  useRestart(forget);
  return <input aria-label="app state" />;
}

beforeEach(() => {
  render(
    <AppShell app="hub">
      <StatefulApp />
    </AppShell>,
  );
});

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  deleteCookie('colosseum.preferences', { shared: true });
  await saveAiCredentials(null);
});

async function openBar() {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Open quick access' }));
  return user;
}

describe('QuickAccess', () => {
  it('works by keyboard alone and gives focus back when closed', async () => {
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('link', { name: 'Return to the Colosseum' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Color vision' }));
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Color vision' }));

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('link')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open quick access' }));
  });

  it('saves theme and color vision, and applies them to the document', async () => {
    const user = await openBar();
    await user.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    await user.click(screen.getByRole('button', { name: 'Color vision' }));
    await user.click(screen.getByRole('radio', { name: /Tritanopia/ }));
    expect(document.documentElement.dataset).toMatchObject({
      theme: 'light',
      vision: 'tritanopia',
    });
    expect(readCookie('colosseum.preferences')).toContain('tritanopia');
  });

  it('switches every string to the chosen language', async () => {
    const user = await openBar();
    await user.click(screen.getByRole('button', { name: 'Language' }));
    await user.click(screen.getByRole('radio', { name: 'Svenska' }));
    await waitFor(() => expect(document.documentElement.lang).toBe('sv'));
    expect(screen.queryByRole('button', { name: 'Language' })).toBeNull();
  });

  it('restarts the app without touching saved preferences', async () => {
    const user = await openBar();
    await user.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    await user.type(screen.getByLabelText('app state'), 'progress');
    await user.click(screen.getByRole('button', { name: 'Open quick access' }));
    expect(forget).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Restart this app' }));
    expect(forget).toHaveBeenCalledOnce();
    expect(screen.getByLabelText<HTMLInputElement>('app state').value).toBe('');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  async function submitKey(status: number) {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status })));
    const user = await openBar();
    await user.click(screen.getByRole('button', { name: 'AI key' }));
    await user.type(screen.getByLabelText('API key'), KEY);
    await user.click(screen.getByRole('button', { name: 'Check and save' }));
    return user;
  }

  it('saves a working key, shows it only masked, and removes it on request', async () => {
    const user = await submitKey(200);
    await screen.findByText('Claude key saved: ••••••••cdef');
    expect(localStorage.getItem('colosseum.ai')).toContain(KEY);
    expect(document.cookie).not.toContain(KEY);
    expect(document.body.innerHTML).not.toContain(KEY);
    expect(screen.getByLabelText<HTMLInputElement>('API key').value).toBe('');

    await user.click(screen.getByRole('button', { name: 'Remove key' }));
    await waitFor(() => expect(screen.queryByText(/key saved/)).toBeNull());
    expect(localStorage.getItem('colosseum.ai')).toBeNull();
  });

  it('stops claiming the key is saved when another tab removes it', async () => {
    await submitKey(200);
    await screen.findByText(/works and is saved/);
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: 'colosseum.ai' }));
    await waitFor(() => expect(screen.queryByText(/saved/)).toBeNull());
  });

  it('does not save a key the provider rejects', async () => {
    await submitKey(401);
    await screen.findByText(/rejected the key/);
    expect(localStorage.getItem('colosseum.ai')).toBeNull();
  });
});
