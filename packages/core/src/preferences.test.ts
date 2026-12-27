import { afterEach, describe, expect, it } from 'vitest';
import { deleteCookie, writeCookie } from '@colosseum/core/cookies';
import { PREFERENCES_SCRIPT } from '@colosseum/core/preferenceOptions';
import { matchLocale, updatePreferences } from '@colosseum/core/preferences';

function runHeadScript(): DOMStringMap {
  document.documentElement.dataset.theme = 'dark';
  document.documentElement.dataset.vision = 'default';
  // Run as the browser would run it from <head>; jsdom does not execute inline scripts.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call
  new Function(PREFERENCES_SCRIPT)();
  return document.documentElement.dataset;
}

afterEach(() => deleteCookie('colosseum.preferences', { shared: true }));

describe('matchLocale', () => {
  it.each([
    [['sv-SE', 'en'], 'sv'],
    [['de-DE', 'ja'], 'ja'],
    [['de-DE'], 'en'],
    [[], 'en'],
  ])('resolves %j to %s', (languages, expected) => {
    expect(matchLocale(languages)).toBe(expected);
  });
});

describe('PREFERENCES_SCRIPT', () => {
  it('applies what updatePreferences saved', () => {
    updatePreferences({ theme: 'light', vision: 'tritanopia' });
    expect(runHeadScript()).toMatchObject({ theme: 'light', vision: 'tritanopia' });
  });

  it('ignores values it does not know', () => {
    const value = JSON.stringify({ theme: 'x" onload="', vision: 7 });
    writeCookie('colosseum.preferences', value, { shared: true, maxAgeDays: 1 });
    expect(runHeadScript()).toMatchObject({ theme: 'dark', vision: 'default' });
  });
});
