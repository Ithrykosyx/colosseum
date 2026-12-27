import { z } from 'zod';
import { addDays, isDay, weekdayOf } from '@colosseum/core/dates';
import { createLocalStore } from '@colosseum/core/localStore';

/** Something to hold back from, or something to do more of. */
export const GOAL_KINDS = ['resist', 'build'] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];

/** The first two both count as held: a hard day that ended well is still a good day. */
export const OUTCOMES = ['held', 'struggled', 'slipped'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const SCALE = [1, 2, 3, 4, 5] as const;
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export const TRIGGERS = [
  'stress',
  'boredom',
  'loneliness',
  'lateNight',
  'tired',
  'anxious',
  'scrolling',
  'alone',
] as const;

interface Recurring {
  id: string;
  name: string;
  /** Days of the week, where 0 is Sunday. */
  days: number[];
  created: string;
  /** The first day it no longer applies. */
  ended: string | null;
}
export interface Goal extends Recurring {
  kind: GoalKind;
  why: string;
}
export interface CheckIn extends Recurring {
  /** "21:00", or empty for any time of day. */
  time: string;
}
export interface Mark {
  outcome: Outcome | null;
  urge: number | null;
}
export interface DayEvent {
  id: string;
  name: string;
  time: string;
}
export interface Day {
  /** By goal. */
  marks: Record<string, Mark>;
  /** By check-in. */
  checkIns: Record<string, { done: boolean; thoughts: string }>;
  mood: number | null;
  /** The names in TRIGGERS, and any others in the person's own words. */
  triggers: string[];
  notes: string;
  events: DayEvent[];
}
export interface Journal {
  goals: Goal[];
  checkIns: CheckIn[];
  days: Record<string, Day>;
}

export const EMPTY: Journal = { goals: [], checkIns: [], days: {} };
export const EMPTY_DAY: Day = {
  marks: {},
  checkIns: {},
  mood: null,
  triggers: [],
  notes: '',
  events: [],
};
export const NO_MARK: Mark = { outcome: null, urge: null };

/** Drops only what is damaged, so that one bad entry never costs someone their whole journal. */
const listOf = <T>(item: z.ZodType<T>) =>
  z
    .array(z.unknown())
    .catch([])
    .transform((values) =>
      values.flatMap((value) => {
        const parsed = item.safeParse(value);
        return parsed.success ? [parsed.data] : [];
      }),
    );
const mapOf = <T>(item: z.ZodType<T>, isKey: (key: string) => boolean = () => true) =>
  z
    .record(z.string(), z.unknown())
    .catch({})
    .transform((values) =>
      Object.fromEntries(
        Object.entries(values).flatMap(([key, value]) => {
          const parsed = item.safeParse(value);
          return parsed.success && isKey(key) ? [[key, parsed.data]] : [];
        }),
      ),
    );

const text = z.string().catch('');
const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .catch('');
const rating = z.literal(SCALE).nullable().catch(null);
const recurring = {
  id: z.string().min(1),
  name: z.string().min(1),
  days: z.array(z.literal(WEEKDAYS)).min(1),
  created: z.string().refine(isDay),
  ended: z.string().refine(isDay).nullable().catch(null),
};

export const journalSchema: z.ZodType<Journal> = z.object({
  goals: listOf(z.object({ ...recurring, kind: z.enum(GOAL_KINDS), why: text })),
  checkIns: listOf(z.object({ ...recurring, time })),
  days: mapOf(
    z.object({
      marks: mapOf(z.object({ outcome: z.enum(OUTCOMES).nullable().catch(null), urge: rating })),
      checkIns: mapOf(z.object({ done: z.boolean().catch(false), thoughts: text })),
      mood: rating,
      triggers: listOf(z.string().min(1)),
      notes: text,
      events: listOf(z.object({ id: z.string().min(1), name: z.string().min(1), time })),
    }),
    isDay,
  ),
});

export const journalStore = createLocalStore<Journal>({
  name: 'sophrosyne.journal',
  schema: journalSchema,
  fallback: EMPTY,
});

/** `crypto.randomUUID` is missing on localhost in some browsers. */
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const dayOf = (journal: Journal, day: string): Day => journal.days[day] ?? EMPTY_DAY;

export const markOf = (journal: Journal, day: string, goal: Goal): Mark =>
  dayOf(journal, day).marks[goal.id] ?? NO_MARK;

export function changeDay(journal: Journal, day: string, change: Partial<Day>): Journal {
  return { ...journal, days: { ...journal.days, [day]: { ...dayOf(journal, day), ...change } } };
}

export const toggled = <T>(values: readonly T[], value: T): T[] =>
  values.includes(value) ? values.filter((each) => each !== value) : [...values, value];

/** Without a time comes last. */
export const byTime = (a: { time: string }, b: { time: string }) =>
  (a.time || '99').localeCompare(b.time || '99');

const appliesOn = ({ days, ended }: Recurring, day: string) =>
  days.includes(weekdayOf(day)) && (ended === null || day < ended);

/** Goals can be marked on days before they were added, to record how it was going already. */
export function goalsOn(journal: Journal, day: string): Goal[] {
  return journal.goals.filter(
    (goal) => appliesOn(goal, day) || markOf(journal, day, goal).outcome !== null,
  );
}

export function checkInsOn(journal: Journal, day: string): CheckIn[] {
  const kept = dayOf(journal, day).checkIns;
  return journal.checkIns
    .filter((each) => (each.created <= day && appliesOn(each, day)) || each.id in kept)
    .sort(byTime);
}

/** Every trigger to offer: the usual ones, then any the person has used in their own words. */
export function knownTriggers(journal: Journal): string[] {
  return [...new Set([...TRIGGERS, ...Object.values(journal.days).flatMap((day) => day.triggers)])];
}

/** Stops a check-in from today, but leaves it on past days where it was used. */
export function stopCheckIn(journal: Journal, id: string, today: string): Journal {
  const used = Object.values(journal.days).some((day) => id in day.checkIns);
  return {
    ...journal,
    checkIns: used
      ? journal.checkIns.map((each) => (each.id === id ? { ...each, ended: today } : each))
      : journal.checkIns.filter((each) => each.id !== id),
  };
}

export function deleteGoal(journal: Journal, id: string): Journal {
  const without = (day: Day): Day => ({
    ...day,
    marks: Object.fromEntries(Object.entries(day.marks).filter(([goal]) => goal !== id)),
  });
  return {
    ...journal,
    goals: journal.goals.filter((goal) => goal.id !== id),
    days: Object.fromEntries(
      Object.entries(journal.days).map(([day, value]) => [day, without(value)]),
    ),
  };
}

export interface Standing {
  current: number;
  best: number;
  /** Out of `recent`, the days that counted among the last 30. */
  held: number;
  recent: number;
}

/**
 * Days the goal does not apply to are passed over. A day left blank ends a streak, except today,
 * which is not over yet.
 */
export function standing(journal: Journal, goal: Goal, today: string): Standing {
  const marked = Object.keys(journal.days)
    .filter((day) => markOf(journal, day, goal).outcome !== null)
    .sort();
  const start = [goal.created, ...marked].sort()[0] ?? today;
  const monthAgo = addDays(today, -30);
  const result: Standing = { current: 0, best: 0, held: 0, recent: 0 };
  for (let day = start; day <= today; day = addDays(day, 1)) {
    const { outcome } = markOf(journal, day, goal);
    if (outcome === null && (day === today || !appliesOn(goal, day))) continue;
    const held = outcome === 'held' || outcome === 'struggled';
    result.current = held ? result.current + 1 : 0;
    result.best = Math.max(result.best, result.current);
    if (day > monthAgo) {
      result.recent += 1;
      if (held) result.held += 1;
    }
  }
  return result;
}
