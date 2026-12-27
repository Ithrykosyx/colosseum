import { z } from 'zod';
import { createCookieStore } from '@colosseum/core/cookieStore';
import { createLocalStore } from '@colosseum/core/localStore';
import type { Verdict } from '@/trivia/writer';
import {
  DEFAULTS,
  gameSchema,
  LONGEST,
  MOST_CATEGORIES,
  OPINIONS,
  settingsSchema,
  type Game,
} from '@/trivia/rules';

/** What the next game begins with, so that starting one takes two presses. */
export const habitsStore = createCookieStore({
  name: 'trivia.habits',
  schema: z.object({
    name: z.string().max(LONGEST.name),
    settings: settingsSchema,
    categories: z.array(z.string().max(LONGEST.category)).max(MOST_CATEGORIES),
  }),
  fallback: { name: '', settings: DEFAULTS, categories: ['Movies', 'Harry Potter', 'Books'] },
});

/** Who this browser is at any table. Private, so it is never put in a cookie. */
export const identityStore = createLocalStore({
  name: 'trivia.identity',
  schema: z.string().regex(/^[0-9a-f]{64}$/),
  fallback: '',
});

const MOST_ASKED = 400;
const MOST_VERDICTS = 60;
interface Past {
  asked: { text: string; answer: string }[];
  verdicts: Verdict[];
}
/** Kept by the host, so that no game repeats the last ones or forgets what people thought. */
export const pastStore = createLocalStore<Past>({
  name: 'trivia.past',
  schema: z.object({
    asked: z.array(z.object({ text: z.string(), answer: z.string() })),
    verdicts: z.array(
      z.object({
        category: z.string(),
        question: z.string(),
        opinions: z.array(z.enum(OPINIONS)),
      }),
    ),
  }),
  fallback: { asked: [], verdicts: [] },
});

export function rememberAsked({ text, answer }: { text: string; answer: string }): void {
  const past = pastStore.get();
  pastStore.set({ ...past, asked: [...past.asked, { text, answer }].slice(-MOST_ASKED) });
}
export function rememberVerdict(verdict: Verdict): void {
  const past = pastStore.get();
  pastStore.set({ ...past, verdicts: [...past.verdicts, verdict].slice(-MOST_VERDICTS) });
}

interface Room {
  code: string;
  game: Game;
  at: number;
}
/** The room this browser is host of, so that a closed or reloaded page does not end the game. */
export const roomStore = createLocalStore<Room | null>({
  name: 'trivia.room',
  schema: z.object({ code: z.string(), game: gameSchema, at: z.number() }).nullable(),
  fallback: null,
});
const ROOM_LASTS_MS = 12 * 60 * 60 * 1000;
export const isRecent = (room: Room | null, now: number) =>
  room !== null && now - room.at < ROOM_LASTS_MS;
