import type { Setup } from '@/vulcan/bout';
import type { Vec } from '@/vulcan/engine/blocks';
import { APART, duel, type Stuff } from '@/vulcan/engine/castles';
import { forge, type Hardness } from '@/vulcan/engine/chaos';
import { lesson, LEVELS, sanctuary, stack, treasury } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import type { Player } from '@/vulcan/engine/match';
import { POWERS } from '@/vulcan/engine/weapons';
import type { Contest } from '@/vulcan/save';

/** What was chosen to play. */
export type Challenge =
  | { mode: 'lesson' }
  | { mode: 'campaign'; level: number }
  | { mode: 'duel'; plan: number; stuff: Stuff; players: readonly [Player, Player] }
  | { mode: 'games'; contest: Contest; people: number; computers: number }
  | { mode: 'chaos'; hardness: Hardness; people: number; computers: number };

export const MOST_PLAYERS = 4;

const MIDDLE: Vec = [0, 0, 0];
const ROUNDS: Record<Contest, number> = { spoils: 5, vigil: 6, tongs: 99 };

const seats = (people: number, computers: number, powers: Player['powers'] = []): Player[] =>
  Array.from({ length: people + computers }, (_, index) => ({ bot: index >= people, powers }));

/** Everything a bout needs. The same challenge and seed give the same arena. */
export function setUp(challenge: Challenge, seed: number): Setup {
  const alone = [{ bot: false, powers: [] }];
  const around = { centers: Array<Vec>(MOST_PLAYERS).fill(MIDDLE), seed };
  switch (challenge.mode) {
    case 'lesson':
      return { ...around, blocks: lesson(), rules: { goal: 'gold', rounds: 99 }, players: alone };
    case 'campaign': {
      const { blocks, medals, powers = [] } = nth(LEVELS, challenge.level);
      return {
        ...around,
        blocks: blocks(),
        rules: { goal: 'gold', rounds: medals[2], medals },
        players: [{ bot: false, powers }],
      };
    }
    case 'duel':
      return {
        seed,
        blocks: duel(challenge.plan, challenge.stuff),
        rules: { goal: 'duel', rounds: 20 },
        players: challenge.players,
        // Each throws at the other's.
        centers: [
          [0, 0, APART],
          [0, 0, -APART],
        ],
      };
    case 'games': {
      const { contest, people, computers } = challenge;
      const blocks = { spoils: treasury, vigil: sanctuary, tongs: stack }[contest]();
      const powers = contest === 'spoils' ? POWERS.slice(0, 1) : [];
      return {
        ...around,
        blocks,
        rules: { goal: contest, rounds: ROUNDS[contest] },
        players: seats(people, computers, powers),
      };
    }
    case 'chaos': {
      const { people, computers, hardness } = challenge;
      const { blocks, medals, powers } = forge(seed, hardness);
      const isAlone = people + computers === 1;
      return {
        ...around,
        blocks,
        rules: isAlone
          ? { goal: 'gold', rounds: medals[2], medals }
          : { goal: 'spoils', rounds: Math.max(3, medals[1]) },
        players: seats(people, computers, powers),
      };
    }
  }
}
