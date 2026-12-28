import { wantsTruce, wouldAccept } from '@/pallas/engine/bot';
import type { Action, Game } from '@/pallas/engine/state';
import { bestByPoints } from '@/pallas/engine/war';
import type { Seat } from '@/pallas/room/messages';

/** Who sits where in a room, by the turns of its game. */
export const seatOf = ({ opening }: Game, seats: readonly Seat[], player: number) =>
  seats[opening[player]?.seat ?? -1];
/** The turn of whoever goes by `id`, or -1. */
export const turnOf = ({ opening }: Game, seats: readonly Seat[], id: string) =>
  opening.findIndex(({ seat }) => seats[seat]?.player === id);
export function isComputer(game: Game, seats: readonly Seat[], player: number): boolean {
  const seat = seatOf(game, seats, player);
  return !seat || seat.bot || seat.standIn;
}

/**
 * The person everyone waits for, or null while a computer or the Grey move. Whether there is war
 * is for whoever is closest behind the leader. If nobody but the leader is a person, it is theirs.
 */
export function moverOf(game: Game, seats: readonly Seat[]): number | null {
  const { phase, turn, war, players } = game;
  if (phase === 'over' || phase === 'raid') return null;
  if (phase !== 'verdict' || !war) return isComputer(game, seats, turn) ? null : turn;
  const leader = bestByPoints(game, war);
  const score = (player: number) => players[player]?.score ?? 0;
  const [next] = [...players.keys()]
    .filter((player) => !isComputer(game, seats, player))
    .sort((a, b) => Number(a === leader) - Number(b === leader) || score(b) - score(a) || a - b);
  return next ?? null;
}

/** Whether a guest may do this at all. The rules of the game are looked at after that. */
export function mayPlay(
  game: Game,
  seats: readonly Seat[],
  player: number,
  action: Action,
): boolean {
  if (moverOf(game, seats) !== player) return false;
  switch (action.type) {
    // People agree to these themselves, and what a computer would say can be worked out.
    case 'barter':
      return (
        isComputer(game, seats, action.with) &&
        wouldAccept(game, action.with, action.get, action.give)
      );
    case 'truce':
      return isComputer(game, seats, action.with) && wantsTruce(game, action.with, player);
    case 'refuse':
      return isComputer(game, seats, action.with);
    default:
      return true;
  }
}
