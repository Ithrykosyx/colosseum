import { z } from 'zod';
import type { Hex } from '@/pallas/engine/hex';
import {
  GODS,
  GOODS,
  type Design,
  type God,
  type Good,
  type Land,
  type Mode,
  type Tile,
} from '@/pallas/engine/tiles';

export const SEATS = { min: 2, max: 9 } as const;
/** Tiles to draw. Any number would do; these make a short, a normal and a long game. */
export const LENGTHS = { short: 36, standard: 54, long: 72 } as const;
export type Length = keyof typeof LENGTHS;
/** Chaos seats as many as there can be. Otherwise a short game has too few tiles for more than four. */
export const mostSeats = (length: Length, mode: Mode): number =>
  mode === 'chaos' ? SEATS.max : length === 'short' ? 4 : 6;
/** What is left of the seats when there may be fewer: the last go first, but never a kept one. */
export function trimSeats<T>(
  seats: readonly T[],
  most: number,
  isKept: (seat: T) => boolean = () => false,
): T[] {
  const loose = seats.filter((seat) => !isKept(seat));
  const lost = loose.slice(Math.max(0, loose.length - Math.max(0, seats.length - most)));
  return seats.filter((seat) => !lost.includes(seat));
}
/** Hoplites that everyone has, and how many more can be won over. */
export const PIECES = { hoplites: 7, extra: 3 } as const;
/** How many of each a player has before the next costs double, and the one after that triple. */
export const LIMITS = { road: 20, town: 4, city: 4, arms: 20 } as const;

export type Hand = Record<Good, number>;
export const EMPTY_HAND: Hand = { wood: 0, stone: 0, wool: 0, food: 0, gold: 0 };
export const PRICES = {
  road: { ...EMPTY_HAND, wood: 1, stone: 1 },
  town: { ...EMPTY_HAND, wood: 2, stone: 1, wool: 2, food: 1 },
  city: { ...EMPTY_HAND, stone: 2, food: 2, gold: 2 },
  /** A soldier kept back for a war that may never come. */
  arms: { ...EMPTY_HAND, wool: 1, food: 1, gold: 1 },
} as const satisfies Record<string, Hand>;
export type Building = Exclude<keyof typeof PRICES, 'arms'>;
export type Purchase = keyof typeof PRICES | 'hoplite';
/** Of every good, for the first hoplite beyond those everyone has, the second and the third. */
const RECRUITS = [3, 5, 7];
/** Whoever plays later pays one less of these, by seat. The last goes for all who come after. */
const DISCOUNTS: readonly (readonly Good[])[] = [
  [],
  [],
  ['gold'],
  ['gold'],
  ['gold', 'food'],
  ['gold', 'food', 'wool'],
];
/** What another hoplite costs, or null when there are none left to win over. */
export function recruitPrice({ players }: Pick<Game, 'players'>, player: number): Hand | null {
  const each = RECRUITS[players[player]?.recruits ?? RECRUITS.length];
  if (each === undefined) return null;
  const cost = (good: Good) =>
    each - Number((DISCOUNTS[player] ?? DISCOUNTS.at(-1))?.includes(good) ?? false);
  return {
    wood: cost('wood'),
    stone: cost('stone'),
    wool: cost('wool'),
    food: cost('food'),
    gold: cost('gold'),
  };
}
/** A soldier who has been through this many good rolls is worth two. */
export const MOST_DRILL = 3;
/** Soldiers that march, once what they have learned is counted. */
export const mustered = (armed: readonly number[]) =>
  armed.length + Math.floor(armed.reduce((sum, drill) => sum + drill, 0) / MOST_DRILL);
export const POINTS = { town: 3, city: 4, walledTile: 2, openField: 2, temple: 7 } as const;

/** Gods without a temple of their own. A player goes by the name, color and sign of one. */
export const PATRONS = [
  'hestia',
  'selene',
  'helios',
  'hades',
  'nike',
  'pan',
  'persephone',
  'hecate',
  'tyche',
  'iris',
] as const;
export type Patron = (typeof PATRONS)[number];

export interface Player {
  patron: Patron;
  bot: boolean;
  score: number;
  hand: Hand;
  favors: God[];
  /** Soldiers paid for in peace, each by how much it has learned since. */
  armed: number[];
  /** Hoplites paid for, beyond those everyone has. */
  recruits: number;
}
export interface Hoplite {
  player: number;
  /** The area stood on. A priest stands on the temple of the tile instead. */
  area: number;
  priest: boolean;
}
/** Every player has a patron, so the other answer is never needed. */
export const patronOf = ({ players }: Game, player: number): Patron =>
  players[player]?.patron ?? PATRONS[0];
/** Who closed a region together. It is theirs for good, and their hoplites have gone home. */
export interface Deed {
  region: number;
  /** Hoplites of each player. */
  shares: number[];
  /** What must be rolled for whoever had the most of them to be paid. */
  number: number;
}

export interface Army {
  /** Standing, and able to attack. */
  fit: number;
  /** Lying down. They still defend, and die next. */
  hurt: number;
  stamina: number;
}
/** After this many turns a stronghold is complete. */
export const MOST_WORKS = 3;
export interface Zone extends Army {
  /** The region it was, by which the map still knows it. */
  region: number;
  /** Null for land that the Grey hold. */
  owner: number | null;
  worth: number;
  /** Turns of its owner that it has been fortified in, up to `MOST_WORKS`. Lost with the zone. */
  works: number;
}
export interface Contest {
  region: number;
  /** Soldiers of each player before and after. */
  before: number[];
  after: number[];
  winner: number;
  rounds: number;
}
/** Two players who may not attack each other. */
export interface Truce {
  /** Whoever offered it. It ends with their turn in the round `until`. */
  by: number;
  with: number;
  until: number;
}
export interface War {
  zones: Zone[];
  contests: Contest[];
  round: number;
  /** Players in the order they act, the lowest score first. */
  order: number[];
  /** Soldiers waiting to be placed by whoever's turn it is. */
  levy: number;
  /** Carried over from peace, and called up on a player's first turn. */
  reserves: number[];
  /** The zone that was just taken, until someone has moved in. */
  assault: { from: number; to: number } | null;
  marched: boolean;
  /** Zones taken this turn, by whoever's turn it is or by the Grey. */
  taken: number;
  /** Players who were left with one zone. They do not tire until they hold enough again. */
  cornered: number[];
  /** What gods have done, each until the next turn of whoever asked. */
  blessings: { god: God; player: number; region: number | null }[];
  truces: Truce[];
  /** Once beaten, the Grey come back when that turn ends, and then rest until the next round. */
  grey: 'here' | 'beaten' | 'resting';
}

export const PHASES = [
  'settle',
  /** If the game begins with enough closed land for everyone, each takes some. */
  'stake',
  'roll',
  'draw',
  'explore',
  'claim',
  'build',
  /** Once all the land is laid, everyone spends what they have left. */
  'last',
  'verdict',
  'levy',
  'attack',
  'occupy',
  /** The Grey act, after everyone else has. */
  'raid',
  'over',
] as const;
export type Phase = (typeof PHASES)[number];

/** What just happened, for the chronicle and for whoever is watching. */
export type News =
  | { kind: 'rolled'; player: number; dice: [number, number] }
  | { kind: 'gained'; player: number; goods: Hand }
  /** Soldiers who learned something from a roll. */
  | { kind: 'drilled'; player: number; count: number }
  | { kind: 'laid'; player: number }
  /** A gap that nothing fits any more. */
  | { kind: 'flooded'; place: Hex }
  | { kind: 'built'; player: number; building: Purchase; at: string | null }
  /** `area` is one of those that it happened to. */
  | { kind: 'closed'; players: number[]; land: Land; area: number; points: number }
  | { kind: 'field'; players: number[]; land: Land; area: number; points: number }
  | {
      kind: 'held';
      players: number[];
      land: Land;
      area: number;
      dice: [number, number];
      /** Flipped if the dice came to the number that is gold's. */
      coin: 'heads' | 'tails' | null;
      number: number;
    }
  | { kind: 'temple'; player: number; god: God; area: number; points: number }
  | { kind: 'traded'; player: number; victim: number | null; give: Hand; get: Hand }
  /** `regions` are the zones it was aimed at, if any. */
  | { kind: 'prayed'; player: number; god: God; regions: number[] }
  | { kind: 'levied'; player: number; count: number }
  | {
      kind: 'struck';
      /** Zones. */
      from: number;
      to: number;
      /** Null for the Grey. */
      player: number | null;
      victim: number | null;
      attack: number[];
      defence: number[];
      /** Of the attack and the defence, with all that is added to them. */
      totals: [number, number];
    }
  | { kind: 'conquered'; player: number | null; victim: number | null; region: number }
  | { kind: 'fallen'; player: number }
  | { kind: 'cornered'; player: number }
  /** The Grey came back, to these zones. */
  | { kind: 'returned'; regions: number[] }
  | { kind: 'truce'; player: number; other: number }
  | { kind: 'truceOver'; player: number; other: number };

export type NewsOf<T extends News['kind']> = Extract<News, { kind: T }>;

export interface Outcome {
  /** Ended with the peace, by whoever took the last of the land, or by the Grey. */
  reason: 'peace' | 'conquest' | 'grey';
  /** Null if the Grey took everything. */
  winner: number | null;
}

/** Goods for goods, as whoever offers it sees it. */
export interface Deal {
  with: number;
  give: Hand;
  get: Hand;
}

/** What a player threw for their turn, and again for each tie. */
export interface Throw {
  /** Where they sat when the game was set up. */
  seat: number;
  rolls: [number, number][];
}

/** What someone is in the middle of, set aside while another player moves. */
export interface Turn extends Pick<War, 'levy' | 'assault' | 'marched' | 'taken'> {
  player: number;
  phase: Phase;
  drawn: Design | null;
  laid: number | null;
  asked: Deal[];
  /** What came of their last move. */
  news: News[];
}

export interface Game {
  /** In the order they play. */
  players: Player[];
  /** How that order came about, one for each player. */
  opening: readonly Throw[];
  mode: Mode;
  /** The state of the dice. Kept here so that the same moves always give the same game. */
  seed: number;
  tiles: readonly Tile[];
  deck: Design[];
  discs: number[];
  drawn: Design | null;
  /** The tile that whoever's turn it is has laid in it. */
  laid: number | null;
  roads: Record<string, number>;
  towns: Record<string, { player: number; city: boolean }>;
  hoplites: Hoplite[];
  deeds: Deed[];
  turn: number;
  /** Turns that are played at the same time as that one. */
  others: Turn[];
  /** Turns ended in peace, by anyone. */
  turns: number;
  phase: Phase;
  dice: [number, number] | null;
  /** What whoever's turn it is has offered so far, accepted or not. */
  asked: Deal[];
  news: News[];
  war: War | null;
  outcome: Outcome | null;
}

const count = z.number().int().min(0).max(500);
/** Six for each tile, and the Grey can bring more tiles than there were to draw. */
const area = z.number().int().min(0).max(9999);
const seat = z
  .number()
  .int()
  .min(0)
  .max(SEATS.max - 1);
const good = z.enum(GOODS);
const hand: z.ZodType<Hand> = z.object({
  wood: count,
  stone: count,
  wool: count,
  food: count,
  gold: count,
});
const key = z.string().regex(/^-?\d{1,4},-?\d{1,4}$/);
const hex: z.ZodType<Hex> = z.object({
  q: z.number().int().min(-99).max(99),
  r: z.number().int().min(-99).max(99),
});

/** `by` says whose move it is where several play at the same time. */
const move = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) =>
  z.object({ type: z.literal(type), by: seat.optional(), ...shape });

/** Everything a player can do. A game is its set-up and a list of these, and nothing else. */
export const actionSchema = z.discriminatedUnion('type', [
  move('settle', { corner: key, edge: key }),
  /** `region` is closed land that nobody has. */
  move('stake', { region: area }),
  move('roll', {}),
  move('draw', {}),
  move('lay', { place: hex, turn: z.number().int().min(0).max(5) }),
  /** `area` is a side of the tile just laid. */
  move('claim', {
    side: z.union([z.number().int().min(0).max(5), z.literal('temple')]).nullable(),
  }),
  move('road', { edge: key }),
  move('town', { corner: key }),
  move('city', { corner: key }),
  move('arm', {}),
  move('recruit', {}),
  move('exchange', { give: good, get: good }),
  /** Agreed by both before it is played. */
  move('barter', { with: seat, give: hand, get: hand }),
  /** The other player did not agree to that, and will not be asked again this turn. */
  move('refuse', { with: seat, give: hand, get: hand }),
  move('make-peace', {}),
  move('march-to-war', {}),
  move('levy', { region: area, count }),
  move('invoke', { god: z.enum(GODS), regions: z.array(area).max(9) }),
  move('strike', { from: area, to: area }),
  move('occupy', { count }),
  move('march', { from: area, to: area, count }),
  /** Agreed by both before it is played. */
  move('truce', { with: seat }),
  move('raid', {}),
  move('end', {}),
]);
export type Action = z.infer<typeof actionSchema>;
export type ActionOf<T extends Action['type']> = Extract<Action, { type: T }>;

export const total = (each: Hand) => GOODS.reduce((sum, good) => sum + each[good], 0);
export const covers = (each: Hand, price: Hand) => GOODS.every((good) => each[good] >= price[good]);
export const soldiers = ({ fit, hurt }: Army) => fit + hurt;
