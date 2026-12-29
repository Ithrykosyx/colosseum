import type { Game, Phase, Turn } from '@/pallas/engine/state';

/*
 * Whose turn it is. With seven players or more on chaos tiles several take theirs at the same time.
 * The rules only ever look at one turn: whoever moves takes it up, and the others are set aside.
 */

/** From this many players on, chaos is played in groups. */
const MANY = 7;
/** Phases in which nobody in particular has a turn. */
const NOBODYS: readonly Phase[] = ['verdict', 'raid', 'over'];

export const isShared = ({ mode, players }: Pick<Game, 'mode' | 'players'>) =>
  mode === 'chaos' && players.length >= MANY;

/** Who plays at the same time, in the order they come: every second player, or every third of nine. */
export function groupsOf({ mode, players, war }: Pick<Game, 'mode' | 'players' | 'war'>) {
  const order = war?.order ?? [...players.keys()];
  const count = !isShared({ mode, players }) ? order.length : order.length % 3 === 0 ? 3 : 2;
  return Array.from({ length: count }, (_, first) => order.filter((_, at) => at % count === first));
}
export const groupOf = (game: Game, player: number) =>
  groupsOf(game).findIndex((group) => group.includes(player));

/** Everyone who has yet to end their turn, in the order they play. */
export function turnsIn(game: Game): number[] {
  if (NOBODYS.includes(game.phase)) return [];
  const now = [game.turn, ...game.others.map(({ player }) => player)];
  return groupsOf(game)
    .flat()
    .filter((player) => now.includes(player));
}

function setAside({ turn, phase, drawn, laid, asked, news, war }: Game): Turn {
  const { levy = 0, assault = null, marched = false, taken = 0 } = war ?? {};
  return { player: turn, phase, drawn, laid, asked, news, levy, assault, marched, taken };
}
export function takeUp(game: Game, { player, levy, assault, marched, taken, ...turn }: Turn) {
  Object.assign(game, turn, {
    turn: player,
    others: game.others.filter((each) => each.player !== player),
  });
  if (game.war) Object.assign(game.war, { levy, assault, marched, taken });
}

/** Goes on with the turn of a player, if they have one. */
export function turnTo(game: Game, player: number): boolean {
  if (game.turn === player) return true;
  const next = game.others.find((each) => each.player === player);
  if (!next) return false;
  game.others = [...game.others, setAside(game)];
  takeUp(game, next);
  return true;
}
/** Begins the turns of a whole group at once, and leaves the game at the first of them. */
export function beginTurns(game: Game, group: readonly number[], begin: (player: number) => void) {
  game.others = [];
  group.toReversed().forEach((player, index) => {
    if (index > 0) game.others = [setAside(game), ...game.others];
    begin(player);
  });
}
/** Leaves a turn that has ended. False if it was the last one of the group. */
export function leaveTurn(game: Game): boolean {
  const [next] = game.others;
  if (next) takeUp(game, next);
  return next !== undefined;
}

/** The game as it is for one of those who play, or as it was given if they do not. */
export function seenBy(game: Game, player: number): Game {
  const view = { ...game, war: game.war && { ...game.war } };
  return turnTo(view, player) ? view : game;
}
