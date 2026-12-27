import { areaOf, Board, boardOf, edgesAt, endsOf, turned } from '@/pallas/engine/board';
import { play } from '@/pallas/engine/game';
import {
  add,
  canRecruit,
  canTrade,
  citySites,
  claims,
  leaders,
  only,
  hoplitesLeft,
  isIdleRoad,
  priceOf,
  roadSites,
  timesPrice,
  rateOf,
  settleSites,
  sharesIn,
  sitesFor,
  spotsOf,
  stakes,
  townSites,
  tradesToArm,
} from '@/pallas/engine/peace';
import {
  covers,
  POINTS,
  soldiers,
  total,
  type Action,
  type ActionOf,
  type Building,
  type Game,
  type Hand,
  type War,
  type Zone,
} from '@/pallas/engine/state';
import { GOODS, isWalled, waysToRoll, type Good, type Tile } from '@/pallas/engine/tiles';
import {
  blessable,
  canTruce,
  chanceOf,
  fieldedBy,
  heldBy,
  isAtTruce,
  marches,
  strengthOf,
  targets,
  waysFrom,
  worthHeld,
  zoneOf,
} from '@/pallas/engine/war';

/*
 * A computer opponent. It sees only what a person at the table would, and plays by weighing each
 * possible move once: no looking ahead, and no dice of its own, so a game can be replayed.
 */

const ways = (number: number | null) => (number === null ? 0 : waysToRoll(number));

const best = <T>(items: readonly T[], value: (item: T) => number): T | undefined => {
  let top: T | undefined;
  let most = -Infinity;
  for (const item of items) {
    const worth = value(item);
    if (worth <= most) continue;
    most = worth;
    top = item;
  }
  return top;
};

/** What a corner would bring in: how often, and how many different goods. */
function cornerWorth(game: Game, corner: string): number {
  const board = boardOf(game.tiles);
  const areas = board.around(corner);
  const goods = new Set(areas.map((area) => board.region(area).land));
  const income = areas.reduce(
    (sum, area) => sum + ways(game.tiles[Math.floor(area / 6)]?.number ?? null),
    0,
  );
  return income + goods.size * 3;
}

function settle(game: Game): Action | null {
  const corner = best(settleSites(game), (each) => cornerWorth(game, each));
  if (!corner) return null;
  const board = boardOf(game.tiles);
  const edge = best(
    edgesAt(corner).filter((each) => board.beside(each).length > 0 && !(each in game.roads)),
    (each) => Math.max(...endsOf(each).map((end) => (end === corner ? 0 : cornerWorth(game, end)))),
  );
  return edge ? { type: 'settle', corner, edge } : null;
}

/** How good the land is for a player, by what stands on it and how near it is to closing. */
function landWorth(game: Game, board: Board, player: number): number {
  return board.regions.reduce((sum, region) => {
    const shares = sharesIn(game, region);
    const lead = leaders(shares);
    if (lead.length === 0) return sum;
    const mine = lead.includes(player);
    const sole = lead.length === 1;
    let worth: number;
    if (isWalled(region.land)) {
      const size = region.tiles.length;
      const done = region.open === 0;
      worth = sole ? size * (done ? 2.4 : 1) + 2 / (region.open + 1) : done ? 0.5 : size * 0.3;
    } else {
      const closed = region.touches.filter((id) => {
        const other = board.region(id);
        return isWalled(other.land) && other.open === 0;
      });
      worth = closed.length * (sole ? 2 : 0.3) + region.tiles.length * 0.15;
      if (region.open === 0) worth += 2;
    }
    return sum + (mine ? worth : -worth * 0.4);
  }, 0);
}

function lay(game: Game): Action | null {
  const { drawn } = game;
  if (!drawn) return null;
  const options = spotsOf(game).spots.flatMap(({ place, turns }) =>
    turns.map((turn) => ({ place, turn })),
  );
  const choice = best(options, ({ place, turn }) => {
    const tile: Tile = { ...place, lands: turned(drawn, turn), temple: drawn.temple, number: null };
    const board = new Board([...game.tiles, tile]);
    const crowd = board.crowd(tile);
    return landWorth(game, board, game.turn) + crowd * (drawn.temple ? 0.8 : 0.15);
  });
  return choice ? { type: 'lay', ...choice } : null;
}

/** Points it gives now or may give at the end, and how often its own number is likely to come up. */
function stake(game: Game): Action | null {
  const board = boardOf(game.tiles);
  const region = best(stakes(game), ({ land, tiles, touches }) => {
    const walled = touches.map((id) => board.region(id)).filter((each) => isWalled(each.land));
    const points = isWalled(land)
      ? tiles.length * POINTS.walledTile
      : walled.reduce((sum, { open }) => sum + (open === 0 ? POINTS.openField : 1), 0);
    return points + tiles.length;
  });
  return region ? { type: 'stake', region: region.id } : null;
}

function claim(game: Game): Action {
  const board = boardOf(game.tiles);
  const last = game.tiles.length - 1;
  const hoplites = hoplitesLeft(game, game.turn);
  const turnsLeft = game.deck.length / game.players.length;
  const worthOf = (side: number | 'temple') => {
    if (side === 'temple') {
      const tile = game.tiles[last];
      return tile ? 2 + board.crowd(tile) : 0;
    }
    const region = board.region(areaOf(last, side));
    const size = region.tiles.length;
    if (!isWalled(region.land)) {
      const near = region.touches.filter((id) => isWalled(board.region(id).land)).length;
      return near * 0.8 + size * 0.4 + (region.open === 0 ? 3 : 0);
    }
    if (region.open === 0) return size * 2 + 4;
    return size + 4 - region.open * 0.5;
  };
  const side = best(claims(game), worthOf);
  // The last ones are kept for something that pays, until there is no time left to use them.
  const enough = turnsLeft < hoplites ? 0.5 : hoplites > 4 ? 2.4 : hoplites > 1 ? 3.6 : 6;
  return { type: 'claim', side: side !== undefined && worthOf(side) >= enough ? side : null };
}

const usefulRoads = (game: Game, player: number, sites: readonly string[]) =>
  sites.filter((edge) => !isIdleRoad(game, player, edge));

/** What a player should save for next, and where it would go. */
function goalOf(game: Game, player: number): Building {
  const gold = game.players[player]?.hand.gold ?? 0;
  const [hasCity, hasTown] = [citySites(game, player), townSites(game, player)].map(
    (sites) => sites.length > 0,
  );
  // What costs more than usual comes last.
  if (hasCity && gold >= 2 && timesPrice(game, player, 'city') === 1) return 'city';
  if (hasTown && timesPrice(game, player, 'town') === 1) return 'town';
  const hasRoad = usefulRoads(game, player, roadSites(game, player)).length > 0;
  if (hasRoad && timesPrice(game, player, 'road') === 1) return 'road';
  return hasCity ? 'city' : 'town';
}
const missing = (hand: Hand, price: Hand) =>
  GOODS.reduce((sum, good) => sum + Math.max(0, price[good] - hand[good]), 0);

/** Whether a bot would agree to give `give` for `get`. It never helps whoever is winning. */
export function wouldAccept(game: Game, player: number, give: Hand, get: Hand): boolean {
  const hand = game.players[player]?.hand;
  if (!hand || !covers(hand, give)) return false;
  const scores = game.players.map(({ score }) => score);
  const isLeader = game.deck.length < 12 && scores[game.turn] === Math.max(...scores);
  const price = priceOf(game, player, goalOf(game, player));
  const after = add(add(hand, give, -1), get);
  const gain = missing(hand, price) - missing(after, price);
  return !isLeader && (gain > 0 || (gain === 0 && total(get) > total(give)));
}

function build(game: Game): Action {
  const player = game.turn;
  const who = game.players[player];
  const end: Action = { type: 'end' };
  if (!who) return end;
  const city = best(sitesFor(game, player, 'city'), (corner) => cornerWorth(game, corner));
  if (city) return { type: 'city', corner: city };
  const town = best(sitesFor(game, player, 'town'), (corner) => cornerWorth(game, corner));
  if (town) return { type: 'town', corner: town };

  const goal = goalOf(game, player);
  if (hoplitesLeft(game, player) < 2 && canRecruit(game, player)) return { type: 'recruit' };
  // Only from what is left over, or late, when nothing else would pay any more.
  const isRich = total(who.hand) > 9;
  const isLate = game.deck.length < game.players.length * 3;
  if (tradesToArm(game, player) && (isRich || isLate)) {
    return { type: 'arm' };
  }
  if (game.phase === 'last') return end;
  if (goal === 'road' || (who.hand.wood > 2 && who.hand.stone > 2)) {
    const free = new Set(settleSites(game));
    const reach = (edge: string, depth: number): number =>
      Math.max(
        ...endsOf(edge).map((corner) => {
          const here = free.has(corner) ? cornerWorth(game, corner) : 0;
          if (depth === 0) return here;
          return Math.max(here, ...edgesAt(corner).map((next) => reach(next, depth - 1) * 0.7));
        }),
      );
    const edge = best(usefulRoads(game, player, sitesFor(game, player, 'road')), (each) =>
      reach(each, 1),
    );
    if (edge) return { type: 'road', edge };
  }

  const wish = wishOf(game, player);
  if (wish && wish.spare >= rateOf(game, player, wish.give) && canTrade(game)) {
    return { type: 'exchange', give: wish.give, get: wish.get };
  }
  return end;
}

/** What a player lacks most for what comes next, and what they could best do without. */
function wishOf(game: Game, player: number): { give: Good; get: Good; spare: number } | null {
  const hand = game.players[player]?.hand;
  if (!hand) return null;
  const price = priceOf(game, player, goalOf(game, player));
  const get = best(GOODS, (good) => price[good] - hand[good]);
  if (!get || price[get] <= hand[get]) return null;
  const spare = (good: Good) => hand[good] - price[good];
  const give = best(GOODS, (good) =>
    good === get ? -Infinity : spare(good) - rateOf(game, player, good),
  );
  return give && spare(give) >= 1 ? { give, get, spare: spare(give) } : null;
}

/** One good for one that a computer would like from a person. It never deals with another computer. */
export function proposal(game: Game): ActionOf<'barter'> | null {
  if (game.phase !== 'build' || !canTrade(game)) return null;
  const wish = wishOf(game, game.turn);
  if (!wish) return null;
  const partner = best(
    [...game.players.keys()].filter((player) => game.players[player]?.bot === false),
    (player) => (game.players[player]?.hand[wish.get] ?? 0) - 0.5,
  );
  if (partner === undefined || !game.players[partner]?.hand[wish.get]) return null;
  return { type: 'barter', with: partner, give: only(wish.give, 1), get: only(wish.get, 1) };
}

/** How much more a computer wants land from whoever is strongest. */
const AGAINST_LEADER = 3;
/** How likely to win a computer must be before it attacks. */
const DARING = 0.6;
/** A rival this many times as large makes a computer look for a truce. */
const LOOMING = 2;
/** Below these shares of all the land, and of the strongest army, a computer gives up. */
const HOPELESS = { land: 0.1, army: 0.2 };

/** Zones that could attack this one and be attacked from it, the Grey's among them. */
function foesNear(game: Game, { region, owner }: Zone): Zone[] {
  const { land, sea } = waysFrom(game, region);
  return [...land, ...sea]
    .flatMap((near) => zoneOf(game, near) ?? [])
    .filter((o) => o.owner !== owner && !(game.war && isAtTruce(game.war, o.owner, owner)));
}
const threat = (game: Game, zone: Zone) =>
  foesNear(game, zone).reduce((sum, other) => sum + soldiers(other), 0);

/** A computer keeps the peace with a person while another computer towers over it. */
export function wantsTruce(game: Game, player: number, other: number): boolean {
  const { war } = game;
  if (!war || !canTruce(game, player, other)) return false;
  const [land, army] = [heldBy(war, player).length, fieldedBy(war, player)];
  return war.order.some(
    (rival) =>
      rival !== player &&
      game.players[rival]?.bot === true &&
      (heldBy(war, rival).length > land * LOOMING || fieldedBy(war, rival) > army * LOOMING),
  );
}
/** The truce a computer would offer: to the strongest person whose land it borders. */
export function truceToOffer(game: Game): ActionOf<'truce'> | null {
  const { war, turn } = game;
  if (!war || !game.players[turn]?.bot) return null;
  const near = new Set(
    heldBy(war, turn).flatMap((zone) => foesNear(game, zone).map(({ owner }) => owner)),
  );
  const person = best(
    war.order.filter((each) => near.has(each) && wantsTruce(game, turn, each)),
    (each) => fieldedBy(war, each),
  );
  return person === undefined ? null : { type: 'truce', with: person };
}

function invoke(game: Game): Action | null {
  const who = game.players[game.turn];
  for (const god of who?.favors ?? []) {
    const choices = blessable(game, god);
    if (choices?.length === 0) continue;
    const region =
      choices === null
        ? null
        : (best(choices, (each) => {
            const zone = zoneOf(game, each);
            return zone ? zone.worth + soldiers(zone) * 0.5 : 0;
          }) ?? null);
    return { type: 'invoke', god, region };
  }
  return null;
}

/** Nobody enjoys chasing the last few soldiers of an army that has lost. */
function isHopeless(game: Game, war: War): boolean {
  const all = war.zones.reduce((sum, { worth }) => sum + worth, 0);
  const strongest = Math.max(...war.order.map((player) => fieldedBy(war, player)));
  return (
    worthHeld(war, game.turn) < all * HOPELESS.land &&
    fieldedBy(war, game.turn) + war.levy < strongest * HOPELESS.army
  );
}

function levy(game: Game): Action | null {
  const { war } = game;
  if (!war) return null;
  if (isHopeless(game, war)) return { type: 'concede' };
  const mine = heldBy(war, game.turn);
  const prayer = invoke(game);
  if (prayer) return prayer;
  const zone = best(mine, (each) => {
    const prey = foesNear(game, each);
    const lure = Math.max(0, ...prey.map((other) => other.worth / (soldiers(other) + 1)));
    const danger = Math.min(threat(game, each), 12) / (soldiers(each) + 2);
    return prey.length === 0 ? -1 : lure + danger * each.worth * 0.15 + soldiers(each) * 0.1;
  });
  return zone ? { type: 'levy', region: zone.region, count: war.levy } : null;
}

function attack(game: Game): Action {
  const { war } = game;
  if (!war) return { type: 'end' };
  const mine = heldBy(war, game.turn);
  const options = mine.flatMap((from) =>
    targets(game, from.region).flatMap((region) => {
      const to = zoneOf(game, region);
      return to ? [{ from, to, chance: chanceOf(game, from, to) }] : [];
    }),
  );
  const good = options.filter(({ chance }) => chance >= DARING);
  const strongest = best([null, ...war.order], (each) =>
    each === null ? strengthOf(war, each) : fieldedBy(war, each),
  );
  // Whoever is ahead has everyone against them, and the Grey as much as any player.
  const choice = best(
    good,
    ({ to, chance }) => to.worth + chance * 6 + (to.owner === strongest ? AGAINST_LEADER : 0),
  );
  if (choice) return { type: 'strike', from: choice.from.region, to: choice.to.region };

  const idle = best(
    mine.filter((zone) => threat(game, zone) === 0 && marches(game, zone.region).length > 0),
    soldiers,
  );
  const goal =
    idle &&
    best(marches(game, idle.region), (region) => {
      const zone = zoneOf(game, region);
      return zone ? threat(game, zone) : 0;
    });
  if (idle && goal !== undefined && !war.marched) {
    return { type: 'march', from: idle.region, to: goal, count: soldiers(idle) - 1 };
  }
  return { type: 'end' };
}

function occupy(game: Game): Action {
  const { assault } = game.war ?? {};
  const [from, to] = [zoneOf(game, assault?.from ?? -1), zoneOf(game, assault?.to ?? -1)];
  if (!from || !to) return { type: 'occupy', count: 1 };
  const most = soldiers(from) - 1;
  const [here, there] = [threat(game, from), threat(game, to)];
  const share = here + there === 0 ? 1 : there / (here + there);
  return { type: 'occupy', count: Math.min(Math.max(Math.round(most * share), 1), most) };
}

/** The next move of whoever's turn it is, or null if nothing can be done. */
export function choose(game: Game): Action | null {
  switch (game.phase) {
    case 'settle':
      return settle(game);
    case 'stake':
      return stake(game);
    case 'roll':
      return { type: 'roll' };
    case 'draw':
      return { type: 'draw' };
    case 'explore':
      return lay(game);
    case 'claim':
      return claim(game);
    case 'build':
    case 'last':
      return build(game);
    case 'verdict':
      return { type: 'march-to-war' };
    case 'levy':
      return levy(game);
    case 'attack':
      return attack(game);
    case 'occupy':
      return occupy(game);
    case 'raid':
      return { type: 'raid' };
    case 'over':
      return null;
  }
}

/** Every move left until the war begins, with computers playing for everyone. */
export function skipPeace(from: Game): Action[] {
  const actions: Action[] = [];
  let game = from;
  while (!isAtWar(game)) {
    const action = choose(game);
    const next = action && play(game, action);
    if (!next) break;
    actions.push(action);
    game = next;
  }
  return actions;
}
/** The armies are mustered before anyone has said that they will fight. */
export const isAtWar = ({ war, phase }: Game) => war !== null && phase !== 'verdict';
