import { z } from 'zod';

export const WAGER = { least: 1, most: 10 } as const;
/** Chips for each question, so that betting this on every one spends them all. */
export const PACE = 5;
export const MOST_PLAYERS = 8;
export const MOST_CATEGORIES = 12;
export const LONGEST = { name: 16, category: 40, answer: 80 } as const;
export const LENGTHS = [10, 15, 20] as const;
export const LEVELS = ['easy', 'medium', 'hard'] as const;
/** Zero is as long as anyone wants. */
export const TIMES = [0, 45, 90] as const;
export const OPINIONS = ['obscure', 'easy', 'confusing', 'good'] as const;
export type Opinion = (typeof OPINIONS)[number];

export const settingsSchema = z.object({
  length: z.literal(LENGTHS),
  level: z.enum(LEVELS),
  seconds: z.literal(TIMES),
});
export type Settings = z.infer<typeof settingsSchema>;

const whole = z.number().int().min(0);
/** `chips` are left to bet, `score` is what right answers have won, and `gone` is not being waited for. */
const playerSchema = z.object({
  id: z.string().max(64),
  name: z.string().max(LONGEST.name),
  sigil: whole.max(MOST_PLAYERS - 1),
  chips: whole,
  score: whole,
  gone: z.boolean(),
});
export type Player = z.infer<typeof playerSchema>;

export const questionSchema = z.object({
  category: z.string(),
  text: z.string(),
  answer: z.string(),
  /** Other forms of the same answer. */
  accept: z.array(z.string()),
  /** The part of the answer that nobody can leave out or swap for another word. */
  needs: z.string(),
  /** Something to enjoy once the answer is known. */
  fact: z.string(),
});
export type Question = z.infer<typeof questionSchema>;

/** `right` is null while nobody could judge it, which leaves it to the host. */
const replySchema = z.object({
  text: z.string(),
  wager: whole,
  right: z.boolean().nullable(),
  remark: z.string(),
});
export type Reply = z.infer<typeof replySchema>;

const PHASES = ['lobby', 'writing', 'asking', 'judging', 'reveal', 'stuck', 'over'] as const;

const shared = {
  phase: z.enum(PHASES),
  settings: settingsSchema,
  categories: z.array(z.string().max(LONGEST.category)).max(MOST_CATEGORIES),
  players: z.array(playerSchema).max(MOST_PLAYERS),
  /** Which question it is, from 1. */
  number: whole,
};

export const gameSchema = z.object({
  ...shared,
  question: questionSchema.nullable(),
  replies: z.record(z.string(), replySchema),
  opinions: z.record(z.string(), z.array(z.enum(OPINIONS))),
  /** Written, but not asked yet. */
  queue: z.array(questionSchema),
  /** The categories of the questions after those. */
  plan: z.array(z.string()),
  /** By the host's clock, or null while nothing runs out. */
  endsAt: z.number().nullable(),
});
export type Game = z.infer<typeof gameSchema>;

/** What everyone at the table may see. Answers are left out until they are revealed. */
export const viewSchema = z.object({
  ...shared,
  hostId: z.string().max(64),
  /** Whether questions are being written for this table, so that opinions of them matter. */
  written: z.boolean(),
  question: z
    .object({ category: z.string(), text: z.string(), answer: z.string(), fact: z.string() })
    .nullable(),
  answered: z.array(z.string()),
  replies: z.record(z.string(), replySchema),
  opinions: z.record(z.string(), z.array(z.enum(OPINIONS))),
  /** Milliseconds left when this was sent, since two clocks seldom agree. */
  left: z.number().nullable(),
});
export type View = z.infer<typeof viewSchema>;

export const DEFAULTS: Settings = { length: 10, level: 'medium', seconds: 90 };

export const newGame = (settings: Settings, categories: string[]): Game => ({
  phase: 'lobby',
  settings,
  categories,
  players: [],
  number: 0,
  question: null,
  replies: {},
  opinions: {},
  queue: [],
  plan: [],
  endsAt: null,
});

/** Text from someone else, on one line, without anything invisible, and not too long. */
export const clean = (text: string, longest: number) =>
  Array.from(text.replace(/[\p{C}\s]+/gu, ' ').trim())
    .slice(0, longest)
    .join('')
    .trim();

/** The most that can be bet and still leave the least for every question after this one. */
export function mostFor(chips: number, { number, settings }: Pick<Game, 'number' | 'settings'>) {
  const later = Math.max(settings.length - number, 0);
  return Math.max(0, Math.min(WAGER.most, chips - later * WAGER.least));
}

const isPlaying = ({ phase }: Game) => phase !== 'lobby' && phase !== 'over';

/** Seats someone new, or brings back whoever sat there. Null if the table is full. */
export function seat(game: Game, id: string, wanted: string): Game | null {
  const name = clean(wanted, LONGEST.name);
  const { players, settings, number, phase } = game;
  if (players.some((player) => player.id === id)) {
    return edit(game, id, (player) => ({ ...player, name: name || player.name, gone: false }));
  }
  const free = [...Array(MOST_PLAYERS).keys()].find((n) => !players.some((p) => p.sigil === n));
  if (free === undefined || !name) return null;
  // A question that is already being answered can still be joined.
  const past = isPlaying(game) ? Math.max(phase === 'asking' ? number - 1 : number, 0) : 0;
  const chips = (settings.length - past) * PACE;
  const player: Player = { id, name, sigil: free, chips, score: 0, gone: false };
  return { ...game, players: [...players, player] };
}

export const edit = (game: Game, id: string, change: (player: Player) => Player): Game => ({
  ...game,
  players: game.players.map((player) => (player.id === id ? change(player) : player)),
});

export const unseat = (game: Game, id: string): Game => ({
  ...game,
  players: game.players.filter((player) => player.id !== id),
});

export const sameCategory = (one: string, other: string) =>
  one.toLowerCase() === other.toLowerCase();

export function addCategory(game: Game, wanted: string): Game {
  const name = clean(wanted, LONGEST.category);
  const { categories } = game;
  const isKnown = categories.some((each) => sameCategory(each, name));
  if (!name || isKnown || categories.length >= MOST_CATEGORIES) return game;
  return { ...game, categories: [...categories, name] };
}

/** Every category as often as the others, and never twice in a row where that can be helped. */
export function planned(categories: readonly string[], length: number, random: () => number) {
  const plan: string[] = [];
  while (plan.length < length && categories.length > 0) {
    const lap = categories
      .map((category) => ({ category, at: random() }))
      .sort((a, b) => a.at - b.at)
      .map(({ category }) => category);
    if (lap.length > 1 && lap[0] === plan.at(-1)) lap.push(...lap.splice(0, 1));
    plan.push(...lap);
  }
  return plan.slice(0, length);
}

/** Everyone starts level, whatever happened in the game before. */
export function begin(game: Game, random: () => number): Game {
  const chips = game.settings.length * PACE;
  return {
    ...newGame(game.settings, game.categories),
    phase: 'writing',
    plan: planned(game.categories, game.settings.length, random),
    players: game.players
      .filter(({ gone }) => !gone)
      .map((player) => ({ ...player, chips, score: 0 })),
  };
}

/** Asks the next question that has been written, if there is one. */
export function askNext(game: Game, now: number): Game {
  const [question, ...queue] = game.queue;
  const { seconds } = game.settings;
  if (!question) return { ...game, phase: 'writing', question: null, endsAt: null };
  return {
    ...game,
    phase: 'asking',
    number: game.number + 1,
    question,
    queue,
    replies: {},
    opinions: {},
    endsAt: seconds ? now + seconds * 1000 : null,
  };
}

/** Takes an answer and the chips bet on it. An empty one is a pass, which costs the least. */
export function answer(game: Game, id: string, text: string, wager: number): Game {
  const player = game.players.find((each) => each.id === id);
  if (game.phase !== 'asking' || !player || game.replies[id]) return game;
  const said = clean(text, LONGEST.answer);
  const most = mostFor(player.chips, game);
  const bet = said ? Math.min(Math.max(Math.round(wager), WAGER.least), most) : WAGER.least;
  const reply: Reply = { text: said, wager: Math.min(bet, player.chips), right: null, remark: '' };
  return {
    ...edit(game, id, (each) => ({ ...each, chips: each.chips - reply.wager })),
    replies: { ...game.replies, [id]: reply },
  };
}

export const isAnswered = (game: Game) =>
  game.players.every(({ id, gone }) => gone || game.replies[id]);

/** Counts an answer as right or wrong, or changes how it was counted. */
export function rule(game: Game, id: string, right: boolean, remark = ''): Game {
  const reply = game.replies[id];
  if (!reply || reply.right === right) return game;
  const change = right ? reply.wager : reply.right ? -reply.wager : 0;
  return {
    ...edit(game, id, (player) => ({ ...player, score: player.score + change })),
    replies: { ...game.replies, [id]: { ...reply, right, remark } },
  };
}

export function toggleOpinion(game: Game, id: string, opinion: Opinion): Game {
  if (game.phase !== 'reveal' || !game.players.some((player) => player.id === id)) return game;
  const held = game.opinions[id] ?? [];
  const next = held.includes(opinion)
    ? held.filter((each) => each !== opinion)
    : [...held, opinion];
  return { ...game, opinions: { ...game.opinions, [id]: next } };
}

export function viewOf(game: Game, hostId: string, written: boolean, now: number): View {
  const { phase, settings, categories, players, number, question, replies, opinions } = game;
  const isOpen = phase === 'reveal';
  return {
    phase,
    settings,
    categories,
    players,
    number,
    hostId,
    written,
    question: question && {
      category: question.category,
      text: question.text,
      answer: isOpen ? question.answer : '',
      fact: isOpen ? question.fact : '',
    },
    answered: Object.keys(replies),
    replies: isOpen ? replies : {},
    opinions: isOpen ? opinions : {},
    left: game.endsAt === null ? null : Math.max(game.endsAt - now, 0),
  };
}

/** Best first. Those who are level share a place. */
export function ranked(players: readonly Player[]): (Player & { place: number })[] {
  return players
    .map((player) => ({
      ...player,
      place: 1 + players.filter(({ score }) => score > player.score).length,
    }))
    .sort((a, b) => a.place - b.place);
}
