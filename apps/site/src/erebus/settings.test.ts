import { afterEach, expect, it } from 'vitest';
import { deleteCookie, writeCookie } from '@colosseum/core/cookies';
import { changeSetting, settings } from '@/erebus/settings';

const NAME = 'erebus.settings';
afterEach(() => deleteCookie(NAME, { shared: false }));

it('keeps the brightness of someone who calibrated before there was a sensitivity', () => {
  writeCookie(NAME, JSON.stringify({ brightness: 1.7 }), { shared: false, maxAgeDays: 1 });
  expect(settings.get()).toEqual({ brightness: 1.7, sensitivity: 1 });
});

it('changes one setting without touching the other, and keeps both within bounds', () => {
  changeSetting('sensitivity', 2.04);
  changeSetting('brightness', 99);
  expect(settings.get()).toEqual({ brightness: 3, sensitivity: 2 });
});
