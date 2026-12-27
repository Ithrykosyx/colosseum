import { seeded } from '@colosseum/core/random';
import type { Game } from '@/pallas/engine/state';

/** Draws from the dice of a game that is being changed, and leaves them ready for the next. */
export function chance(game: Pick<Game, 'seed'>): number {
  const random = seeded(game.seed);
  const drawn = random();
  game.seed = Math.floor(random() * 2 ** 32);
  return drawn;
}
export const die = (game: Pick<Game, 'seed'>) => 1 + Math.floor(chance(game) * 6);

export function shuffle<T>(game: Pick<Game, 'seed'>, items: readonly T[]): T[] {
  const mixed = [...items];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(chance(game) * (i + 1));
    const [a, b] = [mixed[i], mixed[j]];
    if (a === undefined || b === undefined) continue;
    mixed[i] = b;
    mixed[j] = a;
  }
  return mixed;
}

/** What one side throws, and what is added to its total. */
export interface Cast {
  dice: number;
  bonus: number;
}
const spreads: number[][] = [[1]];
/** How likely each total of so many dice is, from the lowest there can be. */
function spreadOf(count: number): readonly number[] {
  for (let last = spreads.at(-1); last && spreads.length <= count; last = spreads.at(-1)) {
    const next = Array.from({ length: last.length + 5 }, () => 0);
    last.forEach((chance, total) => {
      for (let pips = 0; pips < 6; pips++) {
        next[total + pips] = (next[total + pips] ?? 0) + chance / 6;
      }
    });
    spreads.push(next);
  }
  return spreads[count] ?? [1];
}
/** How likely one side is to total more than the other. */
export function chanceToBeat(ours: Cast, theirs: Cast): number {
  const [mine, other] = [spreadOf(ours.dice), spreadOf(theirs.dice)];
  const lead = ours.dice + ours.bonus - theirs.dice - theirs.bonus;
  let below = 0;
  let reached = 0;
  return mine.reduce((sum, chance, total) => {
    for (; reached < other.length && reached < total + lead; reached++)
      below += other[reached] ?? 0;
    return sum + chance * below;
  }, 0);
}
