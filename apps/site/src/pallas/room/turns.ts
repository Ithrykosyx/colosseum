import { wantsTruce, wouldAccept } from '@/pallas/engine/bot';
import type { Action, Game } from '@/pallas/engine/state';
import { seenBy, turnsIn } from '@/pallas/engine/turns';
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
 * The people everyone waits for: none while only computers or the Grey move. Whether there is war
 * is for whoever is closest behind the leader. If nobody but the leader is a person, it is theirs.
 */
export function moversOf(game: Game, seats: readonly Seat[]): number[] {
  const { phase, war, players } = game;
  if (phase !== 'verdict' || !war)
    return turnsIn(game).filter((player) => !isComputer(game, seats, player));
  const leader = bestByPoints(game, war);
  const score = (player: number) => players[player]?.score ?? 0;
  return [...players.keys()]
    .filter((player) => !isComputer(game, seats, player))
    .sort((a, b) => Number(a === leader) - Number(b === leader) || score(b) - score(a) || a - b)
    .slice(0, 1);
}

/** Whether a guest may do this at all. The rules of the game are looked at after that. */
export function mayPlay(
  game: Game,
  seats: readonly Seat[],
  player: number,
  action: Action,
): boolean {
  if (!moversOf(game, seats).includes(player)) return false;
  if (game.phase !== 'verdict' && (action.by ?? game.turn) !== player) return false;
  switch (action.type) {
    // People agree to these themselves, and what a computer would say can be worked out.
    case 'barter':
      return (
        isComputer(game, seats, action.with) &&
        wouldAccept(seenBy(game, player), action.with, action.get, action.give)
      );
    case 'truce':
      return isComputer(game, seats, action.with) && wantsTruce(game, action.with, player);
    case 'refuse':
      return isComputer(game, seats, action.with);
    default:
      return true;
  }
}
