import {
  areaOf,
  Board,
  boardOf,
  edgesAt,
  endsOf,
  isSliver,
  tileOf,
  turned,
  type Region,
  type Spot,
} from '@/pallas/engine/board';
import { chance, die } from '@/pallas/engine/dice';
import {
  covers,
  EMPTY_HAND,
  LIMITS,
  MOST_DRILL,
  PIECES,
  POINTS,
  PRICES,
  recruitPrice,
  total,
  type ActionOf,
  type Building,
  type Deal,
  type Game,
  type Hand,
  type Hoplite,
  type News,
} from '@/pallas/engine/state';
import { hexKey, type Hex } from '@/pallas/engine/hex';
import { beginTurns, groupOf, groupsOf, leaveTurn, turnTo } from '@/pallas/engine/turns';
import {
  GOODS,
  isWalled,
  GOLDEN,
  numberFor,
  pays,
  DECKS,
  TURN_STEP,
  YIELD,
  type Design,
  type Good,
  type Tile,
} from '@/pallas/engine/tiles';

/*
 * The first half: laying the land, claiming it and building on it. Everything named "can" only
 * looks. The rest changes the game it is given, and returns false if the rules do not allow it.
 */

const report = (game: Game, news: News) => void game.news.push(news);

export const add = (a: Hand, b: Hand, sign = 1): Hand => ({
  wood: a.wood + sign * b.wood,
  stone: a.stone + sign * b.stone,
  wool: a.wool + sign * b.wool,
  food: a.food + sign * b.food,
  gold: a.gold + sign * b.gold,
});
export const only = (good: Good, count: number): Hand => ({ ...EMPTY_HAND, [good]: count });

export const hoplitesOf = ({ players }: Game, player: number) =>
  PIECES.hoplites + (players[player]?.recruits ?? 0);

export const hoplitesLeft = (game: Game, player: number) =>
  hoplitesOf(game, player) - game.hoplites.filter((each) => each.player === player).length;

export type Limited = keyof typeof LIMITS;
/** How many of these a player has. A town that became a city is no longer one of the towns. */
export function countOf(game: Game, player: number, piece: Limited): number {
  if (piece === 'arms') return game.players[player]?.armed.length ?? 0;
  if (piece === 'road') return Object.values(game.roads).filter((each) => each === player).length;
  return Object.values(game.towns).filter(
    (town) => town.player === player && town.city === (piece === 'city'),
  ).length;
}
/** How many times the usual price the next one costs. */
export const timesPrice = (game: Game, player: number, piece: Limited): number =>
  Math.max(countOf(game, player, piece) - LIMITS[piece] + 2, 1);
/** What the next one costs a player. */
export function priceOf(game: Game, player: number, piece: Limited): Hand {
  const [price, times] = [PRICES[piece], timesPrice(game, player, piece)];
  return {
    wood: price.wood * times,
    stone: price.stone * times,
    wool: price.wool * times,
    food: price.food * times,
    gold: price.gold * times,
  };
}

/** No two towns may be neighbours, whoever they belong to. */
function isFree(game: Game, corner: string): boolean {
  return (
    boardOf(game.tiles).around(corner).length > 0 &&
    [corner, ...edgesAt(corner).flatMap(endsOf)].every((each) => !game.towns[each])
  );
}

const canPay = (game: Game, player: number, building: Building) =>
  covers(game.players[player]?.hand ?? EMPTY_HAND, priceOf(game, player, building));

/** How many roads lead on from a corner, one after the other, for whoever has built there. */
export function roadsFrom({ roads, towns }: Game, start: string): number {
  const player = towns[start]?.player;
  const reached = new Set<string>();
  const corners = [start];
  for (const corner of corners) {
    // They end at someone else's town.
    if ((towns[corner]?.player ?? player) !== player) continue;
    for (const edge of edgesAt(corner)) {
      if (roads[edge] !== player || reached.has(edge)) continue;
      reached.add(edge);
      corners.push(...endsOf(edge));
    }
  }
  return reached.size;
}

export function roadSites(game: Game, player: number): string[] {
  const mine = Object.keys(game.roads).filter((edge) => game.roads[edge] === player);
  const corners = new Set([
    ...mine.flatMap(endsOf),
    ...Object.keys(game.towns).filter((corner) => game.towns[corner]?.player === player),
  ]);
  const sites = [...corners]
    // Nobody builds on through someone else's town.
    .filter((corner) => (game.towns[corner]?.player ?? player) === player)
    .flatMap(edgesAt)
    .filter(
      (edge) => game.roads[edge] === undefined && boardOf(game.tiles).beside(edge).length > 0,
    );
  return [...new Set(sites)];
}
export function townSites(game: Game, player: number): string[] {
  const mine = Object.keys(game.roads).filter((edge) => game.roads[edge] === player);
  return [...new Set(mine.flatMap(endsOf))].filter((corner) => isFree(game, corner));
}
export const citySites = (game: Game, player: number): string[] =>
  Object.keys(game.towns).filter((corner) => {
    const town = game.towns[corner];
    return town?.player === player && !town.city;
  });
export const settleSites = (game: Game): string[] =>
  boardOf(game.tiles).allCorners.filter((corner) => isFree(game, corner));

export const sitesFor = (game: Game, player: number, building: Building): string[] =>
  !canPay(game, player, building)
    ? []
    : { road: roadSites, town: townSites, city: citySites }[building](game, player);

/**
 * Whether a road there would bring its owner nothing: no gold from another tile, and no way to a
 * free place for a town within one more road.
 */
export function isIdleRoad(game: Game, player: number, edge: string): boolean {
  const board = boardOf(game.tiles);
  const isMine = (each: string) => game.roads[each] === player;
  const paid = new Set(
    Object.keys(game.roads)
      .filter(isMine)
      .flatMap((each) => board.beside(each).map(tileOf)),
  );
  if (board.beside(edge).some((area) => !paid.has(tileOf(area)))) return false;
  const known = new Set(Object.keys(game.roads).filter(isMine).flatMap(endsOf));
  const isOpen = (corner: string) => (game.towns[corner]?.player ?? player) === player;
  const near = endsOf(edge).filter((corner) => !known.has(corner) && isOpen(corner));
  const next = near
    .flatMap(edgesAt)
    .filter((each) => game.roads[each] === undefined && board.beside(each).length > 0);
  return ![...near, ...next.flatMap(endsOf)].some(
    (corner) => !known.has(corner) && isFree(game, corner),
  );
}

/** Begins the turns of those who play first, second or third in every round. */
function openTurns(game: Game, group: number, phase: 'roll' | 'last'): void {
  beginTurns(game, groupsOf(game)[group] ?? [], (player) =>
    Object.assign(game, { turn: player, phase, drawn: null, laid: null, asked: [] }),
  );
}

export function settle(game: Game, { corner, edge }: ActionOf<'settle'>): boolean {
  if (!isFree(game, corner) || !edgesAt(corner).includes(edge)) return false;
  if (boardOf(game.tiles).beside(edge).length === 0 || game.roads[edge] !== undefined) return false;
  game.towns[corner] = { player: game.turn, city: false };
  game.roads[edge] = game.turn;
  if (game.turn < game.players.length - 1) game.turn++;
  // Whoever chose last for their town now chooses first.
  else if (canStake(game)) game.phase = 'stake';
  else openTurns(game, 0, 'roll');
  return true;
}

/** Closed land that nobody has. */
export const stakes = ({ tiles, deeds }: Game): Region[] =>
  boardOf(tiles).regions.filter(
    ({ id, open }) => open === 0 && !deeds.some(({ region }) => region === id),
  );
/** Whether the land a game begins with has some that is closed for every player. */
export const canStake = (game: Game) => stakes(game).length >= game.players.length;

export function stake(game: Game, { region }: ActionOf<'stake'>): boolean {
  if (!stakes(game).some(({ id }) => id === region)) return false;
  game.hoplites.push({ player: game.turn, area: region, priest: false });
  closeLand(game);
  if (game.turn === 0) openTurns(game, 0, 'roll');
  else game.turn--;
  return true;
}

/** Something a player is given, and where it comes from. */
export interface Yield {
  player: number;
  good: Good;
  count: number;
  /** A corner or an edge, or an area. Null for what comes from nowhere in particular. */
  from: { corner: string } | { edge: string } | { area: number } | null;
}
/** Everything that a number brings, one by one. */
export function yieldsOf(game: Game, number: number): Yield[] {
  const board = boardOf(game.tiles);
  const yields: Yield[] = [];
  const isPaid = (area: number) => pays(game.tiles[tileOf(area)]?.number ?? null, number);
  for (const [corner, { player, city }] of Object.entries(game.towns)) {
    for (const area of board.around(corner).filter(isPaid)) {
      const good = YIELD[board.region(area).land];
      yields.push({ player, good, count: city ? 2 : 1, from: { corner } });
    }
  }
  // Travellers pay once for each tile, however much of a road runs beside it.
  const tolls = new Set<string>();
  for (const [edge, player] of Object.entries(game.roads)) {
    for (const area of board.beside(edge).filter(isPaid)) {
      const toll = `${player}:${tileOf(area)}`;
      if (tolls.has(toll)) continue;
      tolls.add(toll);
      yields.push({ player, good: 'gold', count: 1, from: { edge } });
    }
  }
  for (const deed of game.deeds.filter((each) => pays(each.number, number))) {
    const good = YIELD[board.region(deed.region).land];
    for (const player of leaders(deed.shares)) {
      yields.push({ player, good, count: 1, from: { area: deed.region } });
    }
  }
  // No tile has a seven, so it pays everyone instead.
  if (number === 7) {
    for (const player of game.players.keys()) {
      yields.push({ player, good: 'gold', count: 1, from: null });
    }
  }
  return yields;
}
/** What each player is given when a number is rolled. */
export function harvestOf(game: Game, number: number): Hand[] {
  const hands = game.players.map(() => EMPTY_HAND);
  for (const { player, good, count } of yieldsOf(game, number)) {
    hands[player] = add(hands[player] ?? EMPTY_HAND, only(good, count));
  }
  return hands;
}

export function roll(game: Game): boolean {
  const dice: [number, number] = [die(game), die(game)];
  game.dice = dice;
  report(game, { kind: 'rolled', player: game.turn, dice });
  const number = dice[0] + dice[1];
  harvestOf(game, number).forEach((goods, player) => {
    const who = game.players[player];
    if (!who || total(goods) === 0) return;
    who.hand = add(who.hand, goods);
    report(game, { kind: 'gained', player, goods });
  });
  drill(game, number);
  // Others may have drawn the last one by now.
  game.phase = game.deck.length > 0 ? 'draw' : 'build';
  return true;
}

/** The higher someone rolls, the likelier each of their soldiers learns something from it. */
function drill(game: Game, number: number): void {
  const who = game.players[game.turn];
  if (!who) return;
  const before = who.armed;
  who.armed = before.map((each) =>
    each < MOST_DRILL && chance(game) < 1 / (13 - number) ? each + 1 : each,
  );
  const count = who.armed.filter((each, index) => each !== before[index]).length;
  if (count > 0) report(game, { kind: 'drilled', player: game.turn, count });
}

/** Turns over the first tile that fits somewhere. Those above it go back under the pile. */
export function draw(game: Game): boolean {
  const { tiles, deck, mode } = game;
  const board = boardOf(tiles);
  const at = deck.findLastIndex((design) => board.spots(design, TURN_STEP[mode]).length > 0);
  game.drawn = deck[at] ?? null;
  // If nothing left fits anywhere, all the land has been laid.
  game.deck = game.drawn ? [...deck.slice(at + 1), ...deck.slice(0, at)] : [];
  game.phase = game.drawn ? 'explore' : 'build';
  return deck.length > 0;
}

/** Where the drawn tile can go. */
export const spotsOf = ({ drawn, tiles, mode }: Game): Spot[] =>
  drawn ? boardOf(tiles).spots(drawn, TURN_STEP[mode]) : [];

const asLaid = (drawn: Design, place: Hex, turn: number, number: number | null = null): Tile => ({
  ...place,
  lands: turned(drawn, turn),
  temple: drawn.temple,
  number,
});

const LAKE = { lands: [], temple: null, number: null };
/**
 * The places that turn into water if the drawn tile is laid there: those that no tile in the game
 * would fit, and those with something on every side that no tile left in the pile fits.
 */
export function lakesAfter(game: Game, place: Hex, turn: number): Hex[] {
  const { drawn, tiles, mode, others } = game;
  if (!drawn) return [];
  const left = [...game.deck, ...others.flatMap((each) => each.drawn ?? [])];
  const laid = [...tiles, asLaid(drawn, place, turn)];
  const lakes: Hex[] = [];
  for (;;) {
    const board = new Board([...laid, ...lakes.map((lake) => ({ ...lake, ...LAKE }))]);
    const lost = board.frontier().filter((gap) => {
      const designs = board.crowd(gap) === 6 ? left : DECKS[mode];
      return !designs.some((design) => board.hasRoom(design, gap, TURN_STEP[mode]));
    });
    // A lake can be what closes the last side of another place.
    if (lost.length === 0) return lakes;
    lakes.push(...lost);
  }
}

/** What the drawn tile would add to somewhere, for whoever's turn it is. */
export interface Outlook {
  /** `mine` if they would lead land that it extends, and `theirs` if only others would. */
  tone: 'mine' | 'theirs' | 'nobody';
  /** One of the areas that says so, and who leads there. */
  leads: number[];
  region: Region | null;
}
export function outlookOf(game: Game, place: Hex, turn: number): Outlook {
  const { drawn, tiles } = game;
  const nobody: Outlook = { tone: 'nobody', leads: [], region: null };
  if (!drawn) return nobody;
  const tile = asLaid(drawn, place, turn);
  const board = new Board([...tiles, tile]);
  const extended = new Set(tile.lands.map((_, side) => board.region(areaOf(tiles.length, side))));
  const led = [...extended].flatMap((region) => {
    const leads = leaders(sharesIn(game, region));
    return leads.length > 0 ? [{ region, leads }] : [];
  });
  const mine = led.find(({ leads }) => leads.includes(game.turn));
  if (mine) return { tone: 'mine', ...mine };
  const [theirs] = led;
  return theirs ? { tone: 'theirs', ...theirs } : nobody;
}

export function lay(game: Game, { place, turn }: ActionOf<'lay'>): boolean {
  const { drawn } = game;
  const spot = spotsOf(game).find((each) => hexKey(each.place) === hexKey(place));
  if (!drawn || !spot?.turns.includes(turn)) return false;
  // Before anyone is asked to claim, so that they see which land the water has closed.
  const lakes = lakesAfter(game, place, turn);
  game.laid = game.tiles.length;
  game.tiles = [
    ...game.tiles,
    asLaid(drawn, place, turn, game.discs.pop() ?? null),
    ...lakes.map((lake) => ({ ...lake, ...LAKE })),
  ];
  game.drawn = null;
  game.phase = 'claim';
  report(game, { kind: 'laid', player: game.turn });
  for (const lake of lakes) report(game, { kind: 'flooded', place: lake });
  // Asking would be pointless when there is nothing to answer.
  if (claims(game).length === 0) finishLaying(game);
  return true;
}

/** Whoever stands in a region, as a number for each player. */
export function sharesIn(game: Game, region: Region): number[] {
  const shares = game.players.map(() => 0);
  for (const { player, area, priest } of game.hoplites) {
    if (!priest && region.areas.includes(area)) shares[player] = (shares[player] ?? 0) + 1;
  }
  return shares;
}

/**
 * The sides of the tile just laid that a hoplite may stand on, one for each region. Land that this tile
 * began and closed at once is not among them, or it would pay for the rest of the game for nothing.
 */
export function claims(game: Game): (number | 'temple')[] {
  const { laid } = game;
  if (laid === null || hoplitesLeft(game, game.turn) === 0) return [];
  const board = boardOf(game.tiles);
  const settled = new Set(game.deeds.map(({ region }) => region));
  const seen = new Set<number>();
  const sides: (number | 'temple')[] = [];
  for (let side = 0; side < 6; side++) {
    const region = board.region(areaOf(laid, side));
    if (seen.has(region.id)) continue;
    seen.add(region.id);
    if (isSliver(region) || settled.has(region.id)) continue;
    if (sharesIn(game, region).every((share) => share === 0)) sides.push(side);
  }
  if (game.tiles[laid]?.temple) sides.push('temple');
  return sides;
}

export function claim(game: Game, { side }: ActionOf<'claim'>): boolean {
  const { laid } = game;
  if (side !== null) {
    if (laid === null) return false;
    const board = boardOf(game.tiles);
    const allowed = claims(game).some(
      (each) =>
        each === side ||
        (typeof each === 'number' &&
          typeof side === 'number' &&
          board.region(areaOf(laid, each)) === board.region(areaOf(laid, side))),
    );
    if (!allowed) return false;
    const priest = side === 'temple';
    game.hoplites.push({ player: game.turn, area: areaOf(laid, priest ? 0 : side), priest });
  }
  finishLaying(game);
  return true;
}

/** The players with the most hoplites, if there are any. */
export function leaders(shares: readonly number[]): number[] {
  const most = Math.max(...shares);
  return most === 0 ? [] : shares.flatMap((share, player) => (share === most ? [player] : []));
}

const award = (game: Game, player: number, points: number) => {
  const who = game.players[player];
  if (who) who.score += points;
};

/**
 * Settles land that is closed and claimed. It gets a number of its own and pays whoever led it from
 * then on, and only the points of a region that is shared evenly go to nobody.
 */
function closeLand(game: Game): void {
  const board = boardOf(game.tiles);
  const done = new Set(game.deeds.map(({ region }) => region));
  const gone = new Set<Hoplite>();
  for (const region of board.regions) {
    if (region.open > 0 || done.has(region.id)) continue;
    const shares = sharesIn(game, region);
    const players = leaders(shares);
    const [winner] = players;
    if (winner === undefined) continue;
    const { id: area, land, tiles } = region;
    if (isWalled(land)) {
      const points = players.length === 1 ? tiles.length * POINTS.walledTile : 0;
      award(game, winner, points);
      report(game, { kind: 'closed', players, land, area, points });
    }
    const dice: [number, number] = [die(game), die(game)];
    const landed = numberFor(tiles.length, dice[0] + dice[1]);
    const coin = landed !== GOLDEN ? null : die(game) > 3 ? 'heads' : 'tails';
    const number = coin === null ? landed : landed + (coin === 'heads' ? 1 : -1);
    game.deeds.push({ region: area, shares, number });
    report(game, { kind: 'held', players, land, area, dice, coin, number });
    for (const each of game.hoplites) {
      if (!each.priest && region.areas.includes(each.area)) gone.add(each);
    }
  }
  game.hoplites = game.hoplites.filter((each) => !gone.has(each));
}

function finishLaying(game: Game): void {
  closeLand(game);
  const board = boardOf(game.tiles);
  const gone = new Set<Hoplite>();
  for (const each of game.hoplites.filter(({ priest }) => priest)) {
    const tile = game.tiles[tileOf(each.area)];
    if (!tile?.temple || board.crowd(tile) < 6) continue;
    award(game, each.player, POINTS.temple);
    game.players[each.player]?.favors.push(tile.temple);
    const { temple: god } = tile;
    const { player, area } = each;
    report(game, { kind: 'temple', player, god, area, points: POINTS.temple });
    gone.add(each);
  }
  game.hoplites = game.hoplites.filter((each) => !gone.has(each));
  game.phase = 'build';
}

export function build(game: Game, building: Building, at: string): boolean {
  if (!sitesFor(game, game.turn, building).includes(at)) return false;
  const who = game.players[game.turn];
  if (!who) return false;
  who.hand = add(who.hand, priceOf(game, game.turn, building), -1);
  if (building === 'road') game.roads[at] = game.turn;
  else {
    game.towns[at] = { player: game.turn, city: building === 'city' };
    award(game, game.turn, POINTS[building]);
  }
  report(game, { kind: 'built', player: game.turn, building, at });
  return true;
}

/**
 * The market trades that would pay for a soldier, or null if nothing would. Only made once the last
 * tile lies, when goods are of no more use. Wood and stone go first, for soldiers need neither.
 */
export function tradesToArm(game: Game, player: number): { give: Good; get: Good }[] | null {
  const who = game.players[player];
  if (!who) return null;
  const price = priceOf(game, player, 'arms');
  let { hand } = who;
  const trades: { give: Good; get: Good }[] = [];
  for (const get of GOODS) {
    while (hand[get] < price[get]) {
      if (game.phase !== 'last') return null;
      const [best] = GOODS.map((give) => ({
        give,
        rate: rateOf(game, player, give),
        spare: hand[give] - price[give],
      }))
        .filter(({ give, rate, spare }) => give !== get && spare >= rate)
        .sort((a, b) => price[a.give] - price[b.give] || a.rate - b.rate || b.spare - a.spare);
      if (!best) return null;
      trades.push({ give: best.give, get });
      hand = add(add(hand, only(best.give, best.rate), -1), only(get, 1));
    }
  }
  return trades;
}

export function arm(game: Game): boolean {
  const who = game.players[game.turn];
  const trades = tradesToArm(game, game.turn);
  if (!who || !trades) return false;
  for (const trade of trades) exchange(game, trade);
  who.hand = add(who.hand, priceOf(game, game.turn, 'arms'), -1);
  who.armed.push(0);
  report(game, { kind: 'built', player: game.turn, building: 'arms', at: null });
  return true;
}

export function canRecruit(game: Game, player: number): boolean {
  const price = recruitPrice(game, player);
  const hand = game.players[player]?.hand;
  return game.phase === 'build' && price !== null && hand !== undefined && covers(hand, price);
}

export function recruit(game: Game): boolean {
  const who = game.players[game.turn];
  const price = recruitPrice(game, game.turn);
  if (!who || !price || !canRecruit(game, game.turn)) return false;
  who.hand = add(who.hand, price, -1);
  who.recruits++;
  report(game, { kind: 'built', player: game.turn, building: 'hoplite', at: null });
  return true;
}

/** Nobody trades on their first turn, before they know what their land gives. */
export const canTrade = ({ turns, players }: Game) => turns >= players.length;

/** Whether players may trade with each other. On chaos tiles there is only the market. */
export const canDeal = ({ mode }: Pick<Game, 'mode'>) => mode !== 'chaos';

/** How many of a good buy one of any other: fewer for whoever closed a region that yields it. */
export function rateOf(game: Game, player: number, good: Good): number {
  const board = boardOf(game.tiles);
  const owns = game.deeds.some(
    ({ region, shares }) =>
      YIELD[board.region(region).land] === good && leaders(shares).includes(player),
  );
  return owns ? 2 : 3;
}

export function exchange(game: Game, { give, get }: Omit<ActionOf<'exchange'>, 'type'>): boolean {
  const who = game.players[game.turn];
  const rate = rateOf(game, game.turn, give);
  if (!canTrade(game) || !who || give === get || who.hand[give] < rate) return false;
  const [paid, got] = [only(give, rate), only(get, 1)];
  who.hand = add(add(who.hand, paid, -1), got);
  report(game, { kind: 'traded', player: game.turn, victim: null, give: paid, get: got });
  return true;
}

const isSame = (one: Hand, other: Hand) => GOODS.every((good) => one[good] === other[good]);
/** Whether the same has been offered to the same player this turn. */
export const wasAsked = ({ asked }: Game, deal: Deal): boolean =>
  asked.some(
    (each) => each.with === deal.with && isSame(each.give, deal.give) && isSame(each.get, deal.get),
  );

/** Takes note of an offer, which can be made to a player only once in a turn. */
export function ask(game: Game, { with: other, give, get }: Deal): boolean {
  const [who, them] = [game.players[game.turn], game.players[other]];
  if (!canDeal(game) || !canTrade(game) || !who || !them || who === them) return false;
  if (total(give) === 0 || total(get) === 0) return false;
  if (!covers(who.hand, give) || wasAsked(game, { with: other, give, get })) return false;
  game.asked.push({ with: other, give, get });
  return true;
}

export function barter(game: Game, deal: ActionOf<'barter'>): boolean {
  const { with: other, give, get } = deal;
  const [who, them] = [game.players[game.turn], game.players[other]];
  if (!who || !them || !covers(them.hand, get) || !ask(game, deal)) return false;
  who.hand = add(add(who.hand, give, -1), get);
  them.hand = add(add(them.hand, get, -1), give);
  report(game, { kind: 'traded', player: game.turn, victim: other, give, get });
  return true;
}

export function endTurn(game: Game): boolean {
  const next = groupOf(game, game.turn) + 1;
  const isLast = next === groupsOf(game).length;
  game.turns++;
  if (leaveTurn(game)) return true;
  if (game.phase === 'build')
    openTurns(game, isLast ? 0 : next, game.deck.length > 0 ? 'roll' : 'last');
  else if (!isLast) openTurns(game, next, 'last');
  else {
    game.turn = 0;
    game.asked = [];
    scoreTheRest(game);
    game.phase = 'verdict';
  }
  return true;
}

/** What others are in the middle of may no longer be possible, now that a tile was laid or claimed. */
export function catchUp(game: Game): void {
  const { turn, news } = game;
  const told: News[] = [];
  for (const { player } of [...game.others]) {
    turnTo(game, player);
    const before = game.news;
    game.news = [];
    if (game.phase === 'explore' && game.drawn && spotsOf(game).length === 0) {
      game.deck = [game.drawn, ...game.deck];
      game.drawn = null;
      game.phase = 'draw';
    }
    if (game.phase === 'draw' && game.deck.length === 0) game.phase = 'build';
    if (game.phase === 'claim' && claims(game).length === 0) finishLaying(game);
    told.push(...game.news);
    game.news = before;
  }
  turnTo(game, turn);
  game.news = [...news, ...told];
}

/** What stands open still pays, and the fields pay for the first time. */
function scoreTheRest(game: Game): void {
  const board = boardOf(game.tiles);
  const closed = new Set(
    board.regions.filter(({ land, open }) => isWalled(land) && open === 0).map(({ id }) => id),
  );
  for (const region of board.regions) {
    if (closed.has(region.id)) continue;
    const deed = game.deeds.find((each) => each.region === region.id);
    const players = leaders(deed?.shares ?? sharesIn(game, region));
    const [winner] = players;
    if (winner === undefined) continue;
    const { id: area, land } = region;
    const worth = isWalled(land)
      ? region.tiles.length
      : region.touches.filter((id) => closed.has(id)).length * POINTS.openField;
    const points = players.length === 1 ? worth : 0;
    award(game, winner, points);
    report(game, { kind: isWalled(land) ? 'closed' : 'field', players, land, area, points });
  }
  for (const { player, area, priest } of game.hoplites) {
    const tile = game.tiles[tileOf(area)];
    if (!priest || !tile?.temple) continue;
    const points = 1 + board.crowd(tile);
    award(game, player, points);
    report(game, { kind: 'temple', player, god: tile.temple, area, points });
  }
}
