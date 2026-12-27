import { z } from 'zod';
import { isDay } from '@colosseum/core/dates';
import {
  byTime,
  journalSchema,
  WEEKDAYS,
  type Day,
  type Goal,
  type Journal,
} from '@/sophrosyne/journal';

const APP = 'sophrosyne';

export function toBackup(journal: Journal): string {
  return JSON.stringify({ app: APP, version: 1, ...journal }, null, 2);
}

const ownFile = z.object({ app: z.literal(APP), version: z.literal(1) });

/** The page this app grew out of, which followed a single goal. */
const pageFile = z.object({
  version: z.literal(1),
  settings: z.object({ why: z.string().catch(''), checkins: z.array(z.unknown()).catch([]) }),
  days: z.record(z.string(), z.record(z.string(), z.unknown())),
});
const PAGE_GOAL = 'imported';
const PAGE_TRIGGERS: Record<string, string> = {
  Stress: 'stress',
  Boredom: 'boredom',
  Loneliness: 'loneliness',
  'Late night': 'lateNight',
  Tired: 'tired',
  Anxious: 'anxious',
  Scrolling: 'scrolling',
  'Alone at home': 'alone',
};

const renamed = (values: unknown) =>
  z
    .array(z.looseObject({ title: z.string() }))
    .catch([])
    .parse(values)
    .map(({ title, ...rest }) => ({ ...rest, name: title }));

/** Only moves things to where `journalSchema` expects them. It does the checking. */
function fromPage({ settings, days }: z.infer<typeof pageFile>, goalName: string, today: string) {
  const created = Object.keys(days).filter(isDay).sort()[0] ?? today;
  const goal = { id: PAGE_GOAL, name: goalName, kind: 'resist', why: settings.why };
  return {
    goals: [{ ...goal, days: [...WEEKDAYS], created, ended: null }],
    checkIns: renamed(settings.checkins),
    days: Object.fromEntries(
      Object.entries(days).map(([key, day]) => [
        key,
        {
          marks: {
            [PAGE_GOAL]: {
              outcome: day.status === 'strong' ? 'held' : day.status,
              urge: day.urge,
            },
          },
          checkIns: Object.fromEntries(
            Object.keys(z.record(z.string(), z.unknown()).catch({}).parse(day.done)).map((id) => [
              id,
              { done: true, thoughts: '' },
            ]),
          ),
          mood: day.mood,
          triggers: z
            .array(z.string())
            .catch([])
            .parse(day.triggers)
            .map((trigger) => PAGE_TRIGGERS[trigger] ?? trigger),
          notes: day.notes,
          events: renamed(day.events),
        },
      ]),
    ),
  };
}

/** Null if the file is not a backup. `goalName` is for files that never named their goal. */
export function readBackup(contents: string, goalName: string, today: string): Journal | null {
  let raw: unknown;
  try {
    raw = JSON.parse(contents);
  } catch {
    return null;
  }
  if (ownFile.safeParse(raw).success) return journalSchema.parse(raw);
  const page = pageFile.safeParse(raw);
  return page.success ? journalSchema.parse(fromPage(page.data, goalName, today)) : null;
}

const joined = <T extends { id: string }>(kept: readonly T[], added: readonly T[]): T[] => [
  ...kept,
  ...added.filter(({ id }) => !kept.some((each) => each.id === id)),
];

function mergeDay(kept: Day, added: Day): Day {
  return {
    marks: { ...added.marks, ...kept.marks },
    checkIns: { ...added.checkIns, ...kept.checkIns },
    mood: kept.mood ?? added.mood,
    triggers: [...new Set([...kept.triggers, ...added.triggers])],
    notes: kept.notes || added.notes,
    events: joined(kept.events, added.events).sort(byTime),
  };
}

/** Fills gaps from a backup. Where both say something, what is already here stays. */
export function mergeJournals(kept: Journal, added: Journal): Journal {
  const days = { ...kept.days };
  for (const [key, day] of Object.entries(added.days)) {
    const existing = days[key];
    days[key] = existing ? mergeDay(existing, day) : day;
  }
  return {
    goals: joined<Goal>(kept.goals, added.goals),
    checkIns: joined(kept.checkIns, added.checkIns),
    days,
  };
}
