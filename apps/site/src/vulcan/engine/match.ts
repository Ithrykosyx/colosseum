import type { Block } from '@/vulcan/engine/blocks';
import type { Happening } from '@/vulcan/engine/arena';
import { nth } from '@/vulcan/engine/lists';
import type { Power, Weapon } from '@/vulcan/engine/weapons';

/**
 * - `gold`: one player brings down all the gold in as few throws as they can.
 * - `duel`: two players, each at the other's eagles.
 * - `spoils`: the most gold.
 * - `vigil`: the most gold, without the hearth falling.
 * - `tongs`: blocks are pulled out, and nothing else may fall.
 */
export type Goal = 'gold' | 'duel' | 'spoils' | 'vigil' | 'tongs';

/** The Cyclopes that players go by, each with a name, a color and a numeral. */
export const CYCLOPES = [0, 1, 2, 3] as const;
export type Cyclops = (typeof CYCLOPES)[number];

export interface Player {
  bot: boolean;
  /** Who they go by. Left out, it is the one that belongs to their place. */
  cyclops?: Cyclops;
  /** Each can be used once. */
  powers: readonly Power[];
}

/** Throws that earn each medal. Whoever needs more than the last has not done it. */
export type Medals = readonly [gold: number, silver: number, bronze: number];
export type Medal = 1 | 2 | 3;

export interface Rules {
  goal: Goal;
  /** Turns each player has at most. */
  rounds: number;
  medals?: Medals;
}

export interface Match {
  rules: Rules;
  players: readonly Player[];
  turn: number;
  /** Turns each has taken. With one player, a gorgon that falls is one more and a laurel one less. */
  taken: readonly number[];
  scores: readonly number[];
  /** Out of the game, for having let something fall. */
  out: readonly boolean[];
  /** Powers each may still use. */
  left: readonly (readonly Power[])[];
  result: Result | null;
}

export interface Result {
  /** More than one when they are level, and none when a level was not done. */
  winners: readonly number[];
  medal: Medal | null;
  /** Whether it ended because the sacred fire fell. */
  hearth: boolean;
}

export const cyclopsOf = ({ players }: Match, index: number): Cyclops =>
  nth(players, index).cyclops ?? nth(CYCLOPES, index);

/** What came of a turn. */
export interface Tally {
  gold: number;
  gorgons: number;
  /** Each gives a throw back. */
  laurels: number;
  hearth: boolean;
  /** Eagles of each side that fell. */
  eagles: readonly [number, number];
  /** Blocks pulled out, and others that fell in doing so. */
  pulled: number;
  dropped: number;
}

/** What still stands after a turn. */
export interface Standing {
  gold: number;
  eagles: readonly [number, number];
  /** Blocks that may still be pulled. */
  pullable: number;
}

export const NOTHING: Tally = {
  gold: 0,
  gorgons: 0,
  laurels: 0,
  hearth: false,
  eagles: [0, 0],
  pulled: 0,
  dropped: 0,
};

export function startMatch(rules: Rules, players: readonly Player[]): Match {
  return {
    rules,
    players,
    turn: 0,
    taken: players.map(() => 0),
    scores: players.map(() => 0),
    out: players.map(() => false),
    left: players.map(({ powers }) => powers),
    result: null,
  };
}

/** Counts what happened. `pulled` is the block that was being pulled, whose own fall is no fault. */
export function tallyOf(
  happenings: readonly Happening[],
  blocks: readonly Block[],
  pulled?: number,
): Tally {
  const tally = { ...NOTHING, eagles: [0, 0] as [number, number] };
  for (const each of happenings) {
    if (!('id' in each)) continue;
    const { kind, worth, side } = nth(blocks, each.id);
    if (each.type === 'scored') tally.gold += worth;
    if (each.type === 'laurel') tally.laurels++;
    if (each.type === 'taken') tally.pulled++;
    if (each.type !== 'fell') continue;
    if (kind === 'gorgon') tally.gorgons += worth;
    if (kind === 'hearth') tally.hearth = true;
    if (kind === 'eagle') tally.eagles[side === 0 ? 0 : 1]++;
    if (each.id === pulled) tally.pulled++;
    else tally.dropped++;
  }
  return tally;
}

/** Who has the most, among those still in it. */
function leaders({ scores, out }: Match): number[] {
  const best = Math.max(...scores.filter((_, index) => !out[index]));
  return scores.flatMap((score, index) => (score === best && !out[index] ? [index] : []));
}

export function medalFor(throws: number, medals: Medals): Medal | null {
  const place = medals.findIndex((most) => throws <= most);
  return place < 0 ? null : ((3 - place) as Medal);
}

function resultOf(match: Match, tally: Tally, standing: Standing): Omit<Result, 'hearth'> | null {
  const { rules, taken, out, players } = match;
  const isRoundOver = taken.every(
    (count, index) => out[index] === true || count >= Math.max(...taken),
  );
  const isLast = isRoundOver && Math.max(...taken) >= rules.rounds;
  switch (rules.goal) {
    case 'gold': {
      const lost = tally.hearth || nth(taken, 0) > rules.rounds;
      if (standing.gold === 0 && !lost) {
        return { winners: [0], medal: rules.medals ? medalFor(nth(taken, 0), rules.medals) : null };
      }
      return lost || isLast ? { winners: [], medal: null } : null;
    }
    case 'duel': {
      // Whoever goes second has the last throw, so that both have had as many.
      if (!isRoundOver || (!isLast && !standing.eagles.includes(0))) return null;
      return { winners: leaders(match), medal: null };
    }
    case 'spoils':
      return standing.gold === 0 || isLast ? { winners: leaders(match), medal: null } : null;
    case 'vigil':
      if (tally.hearth && players.length === 1) return { winners: [], medal: null };
      return tally.hearth || standing.gold === 0 || isLast
        ? { winners: leaders(match), medal: null }
        : null;
    case 'tongs': {
      const inIt = out.flatMap((isOut, index) => (isOut ? [] : [index]));
      if (players.length > 1 ? inIt.length <= 1 : !inIt.length)
        return { winners: inIt, medal: null };
      return standing.pullable === 0 ? { winners: leaders(match), medal: null } : null;
    }
  }
}

/** What was brought down goes to whoever threw, for this many throws. */
function credit(match: Match, by: number, throws: number, tally: Tally): Match {
  const { rules, players } = match;
  const alone = players.length === 1;
  const change = <T>(list: readonly T[], to: (now: T) => T) =>
    list.map((now, index) => (index === by ? to(now) : now));

  const gained =
    rules.goal === 'duel'
      ? 0
      : rules.goal === 'tongs'
        ? tally.pulled
        : tally.gold - (rules.goal === 'gold' ? 0 : tally.gorgons);
  return {
    ...match,
    taken: change(match.taken, (now) =>
      Math.max(0, now + throws + (rules.goal === 'gold' ? tally.gorgons - tally.laurels : 0)),
    ),
    // In a duel, whatever falls counts for the other side, whoever threw it.
    scores:
      rules.goal === 'duel'
        ? match.scores.map((now, index) => now + tally.eagles[index === 0 ? 1 : 0])
        : change(match.scores, (now) => Math.max(0, now + gained)),
    out: change(
      match.out,
      (now) =>
        now ||
        (rules.goal === 'tongs' && tally.dropped > 0) ||
        (rules.goal === 'vigil' && tally.hearth && !alone),
    ),
  };
}

/** The match with its result, if this ends it. */
function judged(match: Match, tally: Tally, standing: Standing): Match {
  const result = resultOf(match, tally, standing);
  return result ? { ...match, result: { ...result, hearth: tally.hearth } } : match;
}

/** The match once something falls that was still on its way when the turn was over. */
export const fallLate = (match: Match, by: number, tally: Tally, standing: Standing): Match =>
  judged(credit(match, by, 0, tally), tally, standing);

/** The match once a turn is over. */
export function endTurn(match: Match, weapon: Weapon, tally: Tally, standing: Standing): Match {
  const { turn, players } = match;
  const next = judged(
    {
      ...credit(match, turn, 1, tally),
      left: match.left.map((powers, index) =>
        index === turn ? powers.filter((power) => power !== weapon) : powers,
      ),
    },
    tally,
    standing,
  );
  if (next.result) return next;
  let following = turn;
  do following = (following + 1) % players.length;
  while (next.out[following]);
  return { ...next, turn: following };
}
