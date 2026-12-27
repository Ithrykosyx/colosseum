import { useSyncExternalStore } from 'react';

/*
 * A day is a string such as "2026-12-24". The sums are done in UTC, where every day has 24 hours;
 * only `todayKey` looks at the visitor's own clock.
 */

export function toDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

const toKey = (date: Date) => date.toISOString().slice(0, 10);

/** Refuses impossible dates, such as "2026-02-30". */
export function isDay(text: string): boolean {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(text)) return false;
  const date = toDate(text);
  return !Number.isNaN(date.getTime()) && toKey(date) === text;
}

export function todayKey(now = new Date()): string {
  return toKey(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export function addDays(day: string, count: number): string {
  const date = toDate(day);
  date.setUTCDate(date.getUTCDate() + count);
  return toKey(date);
}

/** 0 is Sunday. */
export function weekdayOf(day: string): number {
  return toDate(day).getUTCDay();
}

/** The first day of the month `count` months from the one `day` is in. */
export function monthStart(day: string, count = 0): string {
  const date = toDate(day);
  return toKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + count, 1)));
}

export function daysOfMonth(day: string): string[] {
  const first = monthStart(day);
  const next = monthStart(day, 1);
  const days: string[] = [];
  for (let each = first; each < next; each = addDays(each, 1)) days.push(each);
  return days;
}

const TIME = /^(午前|午後)?(\d{1,2})(?:[:.h時]?(\d{2}))?[h時分]?(?:([ap])\.?m?\.?)?$/;

/** Reads a time as people write it. "HH:MM" on a 24-hour clock, "" for none, or null if unclear. */
export function readTime(text: string): string | null {
  const plain = text.normalize('NFKC').toLowerCase().replace(/\s/g, '');
  if (!plain) return '';
  const [, before, hourText, minuteText = '00', after] = TIME.exec(plain) ?? [];
  if (!hourText) return null;
  const isAfternoon = before === '午後' || after === 'p';
  const isHalfDay = isAfternoon || before !== undefined || after !== undefined;
  let hour = Number(hourText);
  if (isHalfDay && (hour < 1 || hour > 12) && !(before && hour === 0)) return null;
  if (isHalfDay) hour = (hour % 12) + (isAfternoon ? 12 : 0);
  if (hour > 23 || Number(minuteText) > 59) return null;
  return `${String(hour).padStart(2, '0')}:${minuteText}`;
}

/** "21:30" the way the language writes it. */
export function formatTime(time: string, locale: string): string {
  if (!time) return '';
  const options = { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' } as const;
  return new Intl.DateTimeFormat(locale, options).format(new Date(`2000-01-01T${time}:00Z`));
}

function watchClock(onChange: () => void): () => void {
  const timer = setInterval(onChange, 30_000);
  document.addEventListener('visibilitychange', onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onChange);
  };
}

/** Moves on at midnight. Null while prerendering, when the visitor's date cannot be known. */
export function useToday(): string | null {
  return useSyncExternalStore(
    watchClock,
    () => todayKey(),
    () => null,
  );
}
