import { DECKS, DISCS, type Mode } from '@/pallas/engine/tiles';
import { die, shuffle } from '@/pallas/engine/dice';
import { groupOf, groupsOf, turnsIn, turnTo } from '@/pallas/engine/turns';
import { homeland } from '@/pallas/engine/homeland';
import {
  arm,
  ask,
  barter,
  build,
  canStake,
  catchUp,
  claim,
  draw,
  endTurn,
  exchange,
  lay,
  recruit,
  roll,
  settle,
  stake,
} from '@/pallas/engine/peace';
import {
  EMPTY_HAND,
  LENGTHS,
  type Action,
  type Game,
  type Length,
  type News,
  type Patron,
  type Phase,
  type Throw,
} from '@/pallas/engine/state';
import {
  dropFallen,
  endWarTurn,
  invoke,
  judge,
  levy,
  makePeace,
  march,
  occupy,
  openTurns,
  raid,
  standingIn,
  strike,
  truce,
} from '@/pallas/engine/war';

export interface Setup {
  players: { patron: Patron; bot: boolean }[];
  length: Length;
  mode: Mode;
  seed: number;
}

/** What everyone has to begin with: enough for a road, and most of a town. */
const START = { ...EMPTY_HAND, wood: 2, stone: 2, wool: 1, food: 1 };

/** Everyone rolls for their turn, the highest first. Those who tie roll again among themselves. */
function rollForTurns(dice: Pick<Game, 'seed'>, tied: readonly Throw[]): Throw[] {
  const thrown = tied.map(({ seat, rolls }): Throw & { sum: number } => {
    const roll: [number, number] = [die(dice), die(dice)];
    return { seat, rolls: [...rolls, roll], sum: roll[0] + roll[1] };
  });
  const sums = [...new Set(thrown.map(({ sum }) => sum))].sort((a, b) => b - a);
  return sums.flatMap((sum) => {
    const same = thrown
      .filter((each) => each.sum === sum)
      .map(({ seat, rolls }): Throw => ({ seat, rolls }));
    return same.length > 1 ? rollForTurns(dice, same) : same;
  });
}

/** A person who plays only computers begins, by trading throws with whichever of them won. */
function favorPerson(opening: Throw[], players: Setup['players']): Throw[] {
  const people = opening.filter(({ seat }) => !players[seat]?.bot);
  const [winner] = opening;
  const [person] = people;
  if (!winner || !person || people.length > 1) return opening;
  return opening.map((each) => {
    if (each === winner) return { ...each, seat: person.seat };
    return each === person ? { ...each, seat: winner.seat } : each;
  });
}

export function newGame({ players, length, mode, seed }: Setup): Game {
  const dice = { seed };
  const opening = favorPerson(
    rollForTurns(
      dice,
      players.map((_, seat) => ({ seat, rolls: [] })),
    ),
    players,
  );
  // Everyone lays the same number of tiles.
  const count = Math.floor(LENGTHS[length] / players.length) * players.length;
  const deck = shuffle(dice, DECKS[mode]).slice(0, count);
  return {
    players: opening
      .flatMap(({ seat }) => players[seat] ?? [])
      .map((player, turn) => ({
        ...player,
        score: 0,
        // The best places go first, so whoever chooses later has more to begin with.
        hand: { ...START, gold: turn },
        favors: [],
        armed: [],
        recruits: 0,
      })),
    opening,
    mode,
    tiles: homeland(dice, mode, players.length),
    deck,
    discs: shuffle(dice, DISCS).slice(0, deck.length),
    seed: dice.seed,
    drawn: null,
    laid: null,
    roads: {},
    towns: {},
    hoplites: [],
    deeds: [],
    turn: 0,
    others: [],
    turns: 0,
    phase: 'settle',
    dice: null,
    asked: [],
    news: [],
    war: null,
    outcome: null,
  };
}

/** When each thing may be done. */
const ALLOWED: Record<Action['type'], readonly Phase[]> = {
  settle: ['settle'],
  stake: ['stake'],
  roll: ['roll'],
  draw: ['draw'],
  lay: ['explore'],
  claim: ['claim'],
  road: ['build', 'last'],
  town: ['build', 'last'],
  city: ['build', 'last'],
  arm: ['build', 'last'],
  recruit: ['build'],
  exchange: ['build', 'last'],
  barter: ['build', 'last'],
  refuse: ['build', 'last'],
  'make-peace': ['verdict'],
  'march-to-war': ['verdict'],
  levy: ['levy'],
  invoke: ['levy', 'attack'],
  strike: ['attack'],
  occupy: ['occupy'],
  march: ['attack'],
  truce: ['levy', 'attack'],
  raid: ['raid'],
  end: ['build', 'last', 'attack'],
};

function perform(game: Game, action: Action): boolean {
  switch (action.type) {
    case 'settle':
      return settle(game, action);
    case 'stake':
      return stake(game, action);
    case 'roll':
      return roll(game);
    case 'draw':
      return draw(game);
    case 'lay':
      return lay(game, action);
    case 'claim':
      return claim(game, action);
    case 'road':
      return build(game, 'road', action.edge);
    case 'town':
    case 'city':
      return build(game, action.type, action.corner);
    case 'arm':
      return arm(game);
    case 'recruit':
      return recruit(game);
    case 'exchange':
      return exchange(game, action);
    case 'barter':
      return barter(game, action);
    case 'refuse':
      return ask(game, action);
    case 'make-peace':
      return makePeace(game);
    case 'march-to-war':
      return openTurns(game, 0);
    case 'levy':
      return levy(game, action);
    case 'invoke':
      return invoke(game, action);
    case 'strike':
      return strike(game, action);
    case 'occupy':
      return occupy(game, action);
    case 'march':
      return march(game, action);
    case 'truce':
      return truce(game, action);
    case 'raid':
      return raid(game);
    case 'end':
      if (game.phase === 'attack') return endWarTurn(game);
      endTurn(game);
      return game.phase === 'verdict' ? judge(game) : true;
  }
}

/** The game after a move, or null if the rules do not allow it. The game given is left alone. */
export function play(game: Game, action: Action): Game | null {
  // Tiles are replaced and never changed, and what is known about them is kept by identity.
  const { tiles, ...rest } = game;
  const next: Game = { ...structuredClone(rest), tiles };
  if (action.by !== undefined && !turnTo(next, action.by)) return null;
  next.news = [];
  if (!ALLOWED[action.type].includes(next.phase) || !perform(next, action)) return null;
  if (next.war) dropFallen(next);
  else if (next.others.length > 0) catchUp(next);
  return next;
}

/** Whose turns come after this one, in order, and each of them once. */
export function upcoming(game: Game): number[] {
  const { players, turn, phase, war } = game;
  if (phase === 'over' || phase === 'verdict') return [];
  const alive = war && standingIn(war);
  // The Grey come between two rounds.
  if (alive && phase === 'raid') return alive;
  const groups = groupsOf(game).map((group) =>
    alive ? group.filter((player) => alive.includes(player)) : group,
  );
  if (phase === 'settle' || phase === 'stake') {
    const order = groups.flat();
    const later = [...players.keys()].slice(turn + 1);
    const earlier = order.filter((player) => player < turn);
    // Closed land is chosen in reverse, and then the first players roll.
    if (phase === 'stake')
      return [...earlier.sort((a, b) => b - a), ...order.filter((player) => player > turn)];
    return [...later, ...(canStake(game) ? earlier.sort((a, b) => b - a) : earlier)];
  }
  const now = groupOf(game, turn);
  const later = groups.slice(now + 1).flat();
  if (phase === 'last') return later;
  // Those who have ended their turn before the rest of their group come last.
  const done = (groups[now] ?? []).filter((player) => !turnsIn(game).includes(player));
  return [...later, ...groups.slice(0, now).flat(), ...done];
}

/** Plays a list of moves, and stops at the first that is not allowed. */
export function replay(setup: Setup, actions: readonly Action[]) {
  let game = newGame(setup);
  const played: Action[] = [];
  const news: News[] = [];
  for (const action of actions) {
    const next = play(game, action);
    if (!next) break;
    game = next;
    played.push(action);
    news.push(...next.news);
  }
  return { game, actions: played, news };
}
