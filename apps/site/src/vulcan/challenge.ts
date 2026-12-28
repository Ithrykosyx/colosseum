import type { Setup } from '@/vulcan/bout';
import type { Vec } from '@/vulcan/engine/blocks';
import { APART, duel, type Stuff } from '@/vulcan/engine/castles';
import { forge, type Hardness } from '@/vulcan/engine/chaos';
import { lesson, LEVELS, sanctuary, stack, treasury } from '@/vulcan/engine/levels';
import { nth } from '@/vulcan/engine/lists';
import { CYCLOPES, type Player } from '@/vulcan/engine/match';
import { POWERS } from '@/vulcan/engine/weapons';
import type { Contest } from '@/vulcan/save';

/** Who takes part, before it is known what they are lent. */
export type Seat = Required<Pick<Player, 'bot' | 'cyclops'>>;

/** What was chosen to play. */
export type Challenge =
  | { mode: 'lesson' }
  | { mode: 'campaign'; level: number }
  | { mode: 'duel'; plan: number; stuff: Stuff; players: readonly [Player, Player] }
  | { mode: 'games'; contest: Contest; seats: readonly Seat[] }
  | { mode: 'chaos'; hardness: Hardness; seats: readonly Seat[] };

const MIDDLE: Vec = [0, 0, 0];
const ROUNDS: Record<Contest, number> = { spoils: 5, vigil: 6, tongs: 99 };

const lend = (seats: readonly Seat[], powers: Player['powers']): Player[] =>
  seats.map((seat) => ({ ...seat, powers }));

/** Everything a bout needs. The same challenge and seed give the same arena. */
export function setUp(challenge: Challenge, seed: number): Setup {
  const alone = [{ bot: false, powers: [] }];
  const around = { centers: Array<Vec>(CYCLOPES.length).fill(MIDDLE), seed };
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
      const { contest, seats } = challenge;
      const blocks = { spoils: treasury, vigil: sanctuary, tongs: stack }[contest]();
      const powers = contest === 'spoils' ? POWERS.slice(0, 1) : [];
      return {
        ...around,
        blocks,
        rules: { goal: contest, rounds: ROUNDS[contest] },
        players: lend(seats, powers),
      };
    }
    case 'chaos': {
      const { hardness, seats } = challenge;
      const { blocks, medals, powers } = forge(seed, hardness);
      const isAlone = seats.length === 1;
      return {
        ...around,
        blocks,
        rules: isAlone
          ? { goal: 'gold', rounds: medals[2], medals }
          : { goal: 'spoils', rounds: Math.max(3, medals[1]) },
        players: lend(seats, powers),
      };
    }
  }
}
