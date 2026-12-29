import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '@colosseum/core/i18n';
import { Erebus } from '@/erebus/Erebus';

function openOn(device: 'phone' | 'desktop') {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: device === 'phone' && query.includes('coarse'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  // There is no WebGL here, so a cave that is begun complains.
  const complaints = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  render(
    <I18nProvider>
      <Erebus />
    </I18nProvider>,
  );
  return complaints;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('begins no cave on a phone, but says so and leads back', () => {
  const complaints = openOn('phone');
  screen.getByText('Mobile support for Erebus is not intended or planned.');
  screen.getByRole('link', { name: 'Return to the Colosseum' });
  expect(screen.queryByText('Controls')).toBeNull();
  expect(complaints).not.toHaveBeenCalled();
});

it('says nothing of phones anywhere else', () => {
  openOn('desktop');
  screen.getByText('Controls');
  expect(screen.queryByText(/Mobile support/)).toBeNull();
});
