import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysOfMonth,
  formatTime,
  isDay,
  monthStart,
  readTime,
  todayKey,
} from '@colosseum/core/dates';
import { LOCALES } from '@colosseum/core/preferenceOptions';

describe('days', () => {
  it.each([
    ['2026-12-31', 1, '2027-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2026-03-01', -1, '2026-02-28'],
    // Clocks change on these days in much of the world, so they are not 24 hours long.
    ['2026-03-29', 1, '2026-03-30'],
    ['2026-10-25', 1, '2026-10-26'],
  ])('%s and %i more is %s', (day, count, expected) => {
    expect(addDays(day, count)).toBe(expected);
  });

  it.each(['2026-02-30', '2026-13-01', '0001-01-01', '2026-1-1', 'today', ''])(
    'refuses %j',
    (text) => {
      expect(isDay(text)).toBe(false);
    },
  );

  it("follows the visitor's clock, not UTC", () => {
    expect(todayKey(new Date(2026, 11, 24, 0, 1))).toBe('2026-12-24');
    expect(todayKey(new Date(2026, 11, 24, 23, 59))).toBe('2026-12-24');
  });

  it('crosses years by month', () => {
    expect(monthStart('2026-12-31', 1)).toBe('2027-01-01');
    expect(monthStart('2026-01-31', -1)).toBe('2025-12-01');
    expect(daysOfMonth('2028-02-10')).toHaveLength(29);
  });
});

describe('times', () => {
  it.each([
    ['9:30 pm', '21:30'],
    ['9:30 p.m.', '21:30'],
    ['12 am', '00:00'],
    ['12:05pm', '12:05'],
    ['2130', '21:30'],
    ['930', '09:30'],
    ['21h30', '21:30'],
    ['21.30', '21:30'],
    ['7', '07:00'],
    ['午後9時30分', '21:30'],
    ['２１：３０', '21:30'],
    ['  ', ''],
  ])('reads %j as %j', (text, time) => {
    expect(readTime(text)).toBe(time);
  });

  it.each(['25:00', '9:60', '13 pm', '0 am', 'noon', '9:3', '9m'])('refuses %j', (text) => {
    expect(readTime(text)).toBeNull();
  });

  it.each(LOCALES)('reads back what it writes in %s', (locale) => {
    for (const time of ['00:00', '09:05', '12:00', '21:30']) {
      expect(readTime(formatTime(time, locale))).toBe(time);
    }
  });
});
