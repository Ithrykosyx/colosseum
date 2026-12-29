import { areaOf, boardOf, endsOf, type Region } from '@/pallas/engine/board';
import { chance, chanceToBeat, die, type Cast } from '@/pallas/engine/dice';
import { hexKey, neighbour, SIDES, type Hex } from '@/pallas/engine/hex';
import { beginTurns, groupOf, groupsOf, leaveTurn } from '@/pallas/engine/turns';
import {
  MOST_WORKS,
  mustered,
  soldiers,
  type ActionOf,
  type Contest,
  type Game,
  type Outcome,
  type Truce,
  type War,
  type Zone,
} from '@/pallas/engine/state';
import { isLake, isWalled, type God, type Land, type Tile } from '@/pallas/engine/tiles';

/*
 * The second half: every region becomes a zone, and whoever shared it fights for it. As in the
 * first half, what is not allowed returns false and changes nothing.
 */

export const WAR = {
  stamina: 3,
  /** Winning the peace makes an army this much stronger than any other, and nothing makes it more. */
  lead: { least: 1.05, most: 1.1 },
  /** Zones everyone begins with, and the soldiers in one that had to be given. */
  fewestZones: 3,
  settlers: 2,
  /** For how many pips the enemy rolls a side loses a soldier. Defenders who hold lose fewer. */
  toll: { usual: 6, held: 12 },
  /** Added to a total for an own town or city beside the zone, and for defending a quarry. */
  edge: { town: 1, city: 2, quarry: 1 },
  /** Added to a total by the gods. */
  favor: { ares: 4, athena: 4, artemis: 6 },
  /** How many more turns of whoever offered it a truce lasts, and the first round with any. */
  truce: 3,
  truceFrom: 5,
  leastLevy: 5,
  /** After every this many rounds, what a player holds raises as many soldiers once more. */
  surge: 10,
  /** Whoever is left with one zone does not tire until they begin a turn with more than this. */
  cornered: 5,
  /** Zones that Hera protects at once. */
  shielded: 3,
  pointsPerReserve: 20,
  /** What a claim on a zone is made of. */
  shares: { hoplite: 3, city: 2, town: 1 },
} as const;

/** The Grey hold whatever nobody claimed, and belong to no player. All land must be taken from them. */
export const GREY = {
  /** How much larger their garrisons are than those the same land gives a player. */
  garrison: 2,
  /** How much larger they can grow, or a long war would end with nobody able to break out. */
  most: 4,
  /** What they raise each round, as a part of what the strongest player does. */
  levy: 0.8,
  /** After this round there is nobody left to raise, so that every war ends. */
  lastLevy: 30,
  /** They may take one zone a round, and one more each time this many have passed. */
  roundsPerRaid: 2,
  /** But never more than this many. */
  mostRaids: 3,
  /** With less than this part of an even share of the zones, they dig in. */
  cornered: 0.5,
  /** Soldiers for each zone at the front each round, and how likely a win must be to attack. */
  bold: { growth: 1, daring: 0.55 },
  wary: { growth: 2, daring: 0.75 },
  /** Soldiers in each zone they return to: at least this many, or a part of what others have. */
  returning: { least: 5, share: 0.9 },
} as const;

/** Forests and quarries hide and feed far more soldiers than open land. */
const garrison = ({ land, tiles }: Region) =>
  isWalled(land) ? 1 + tiles.length * 2 : 1 + Math.ceil(tiles.length / 3);
const worthOf = ({ land, tiles }: Region, board: readonly Tile[]) =>
  (isWalled(land) ? tiles.length * 2 : Math.ceil(tiles.length / 2)) +
  (tiles.some((tile) => board[tile]?.temple) ? 1 : 0);

/** Splits soldiers by share, and leaves nobody who has a share without one. */
export function split(count: number, shares: readonly number[]): number[] {
  const all = shares.reduce((sum, share) => sum + share, 0);
  if (all === 0) return shares.map(() => 0);
  const exact = shares.map((share) => (share / all) * count);
  const given = exact.map((each, player) =>
    (shares[player] ?? 0) > 0 ? Math.max(1, Math.floor(each)) : 0,
  );
  const byRest = exact
    .map((each, player) => ({ player, rest: each - Math.floor(each) }))
    .sort((a, b) => b.rest - a.rest);
  for (const { player } of byRest) {
    if (given.reduce((sum, each) => sum + each, 0) >= count) break;
    if ((shares[player] ?? 0) > 0) given[player] = (given[player] ?? 0) + 1;
  }
  return given;
}

/** A share for each hoplite who stood there, or stands there still, and less for a town beside it. */
function claimOn(game: Game, province: Region): number[] {
  const board = boardOf(game.tiles);
  const shares = game.players.map(() => 0);
  const count = (player: number, share: number) => {
    shares[player] = (shares[player] ?? 0) + share;
  };
  const isHere = (area: number) => board.province(area) === province;
  for (const deed of game.deeds.filter(({ region }) => isHere(region))) {
    deed.shares.forEach((share, player) => count(player, share * WAR.shares.hoplite));
  }
  for (const { player, area, priest } of game.hoplites) {
    if (!priest && isHere(area)) count(player, WAR.shares.hoplite);
  }
  for (const [corner, { player, city }] of Object.entries(game.towns)) {
    if (board.around(corner).some(isHere)) count(player, city ? WAR.shares.city : WAR.shares.town);
  }
  return shares;
}

/** Each side rolls a die, and the lowest loses a soldier, until one side is left. */
function fight(game: Game, region: number, before: number[]): Contest {
  const after = [...before];
  let rounds = 0;
  const standing = () => after.flatMap((count, player) => (count > 0 ? [player] : []));
  while (standing().length > 1) {
    rounds++;
    const rolls = standing().map((player) => ({ player, rolled: die(game) }));
    const lowest = Math.min(...rolls.map(({ rolled }) => rolled));
    if (rolls.every(({ rolled }) => rolled === lowest)) continue;
    for (const { player, rolled } of rolls) {
      if (rolled === lowest) after[player] = (after[player] ?? 0) - 1;
    }
  }
  return { region, before, after, winner: standing()[0] ?? 0, rounds };
}

function musterAll(game: Game): War {
  const board = boardOf(game.tiles);
  const contests: Contest[] = [];
  const zones = board.provinces.map((region): Zone => {
    const raised = split(garrison(region), claimOn(game, region));
    const claimants = raised.filter((count) => count > 0).length;
    const contest = claimants > 1 ? fight(game, region.id, raised) : null;
    if (contest) contests.push(contest);
    const winner = contest?.winner ?? raised.findIndex((count) => count > 0);
    return {
      region: region.id,
      owner: winner < 0 ? null : winner,
      fit: (contest?.after ?? raised)[winner] ?? 0,
      hurt: 0,
      stamina: WAR.stamina,
      worth: worthOf(region, game.tiles),
      works: 0,
    };
  });
  return {
    zones,
    contests,
    round: 1,
    order: game.players
      .map(({ score }, player) => ({ score, player }))
      .sort((a, b) => a.score - b.score || b.player - a.player)
      .map(({ player }) => player),
    levy: 0,
    reserves: game.players.map(
      ({ score, armed }) => mustered(armed) + Math.floor(score / WAR.pointsPerReserve),
    ),
    assault: null,
    marched: false,
    taken: 0,
    cornered: [],
    blessings: [],
    truces: [],
    grey: 'here',
  };
}

/** The zones of a player, or of the Grey. */
export const heldBy = (war: War, player: number | null) =>
  war.zones.filter(({ owner }) => owner === player);
/** Players who still have land, in the order they act. */
export const standingIn = (war: War) =>
  war.order.filter((player) => heldBy(war, player).length > 0);
export const worthHeld = (war: War, player: number) =>
  heldBy(war, player).reduce((sum, { worth }) => sum + worth, 0);
export const strengthOf = (war: War, player: number | null) =>
  heldBy(war, player).reduce((sum, zone) => sum + soldiers(zone), 0);
/** Soldiers on the land and in reserve. */
export const fieldedBy = (war: War, player: number) =>
  strengthOf(war, player) + (war.reserves[player] ?? 0);

/** Land for whoever has too little: beside their own if they can, and from the richest if they must. */
function grantTo(game: Game, war: War, player: number): Zone | null {
  const near = new Set(
    heldBy(war, player).flatMap(({ region }) => waysFrom(game, region).land.concat(region)),
  );
  const [free] = war.zones
    .filter(({ owner }) => owner === null)
    .sort((a, b) => Number(near.has(b.region)) - Number(near.has(a.region)) || b.worth - a.worth);
  if (free) return free;
  const holdings = game.players.map((_, other) => heldBy(war, other));
  const [richest = []] = holdings.sort((a, b) => b.length - a.length);
  // Nobody gives up land they need themselves, unless someone would be out before the war began.
  const spared = heldBy(war, player).length > 0 ? WAR.fewestZones : 1;
  if (richest.length <= spared) return null;
  return [...richest].sort((a, b) => a.worth - b.worth)[0] ?? null;
}

/** Lets winning the peace count in the war, but never for so much that it is already decided. */
function boundLead(game: Game, war: War): void {
  for (const player of war.order) {
    while (heldBy(war, player).length < WAR.fewestZones) {
      const zone = grantTo(game, war, player);
      if (!zone) break;
      Object.assign(zone, { owner: player, fit: WAR.settlers });
    }
  }
  const raise = (player: number, strength: number) => {
    const short = Math.max(0, Math.ceil(strength) - fieldedBy(war, player));
    war.reserves[player] = (war.reserves[player] ?? 0) + short;
  };
  const strongest = (players: readonly number[]) =>
    Math.max(...players.map((player) => fieldedBy(war, player)));
  const winner = bestByPoints(game, war);
  const others = war.order.filter((player) => player !== winner);
  raise(winner, strongest(others) * WAR.lead.least);
  for (const player of war.order) raise(player, strongest(war.order) / WAR.lead.most);
}

export const bestByPoints = (game: Game, war: War): number =>
  war.order.reduce((best, player) => {
    const ahead = (game.players[player]?.score ?? 0) - (game.players[best]?.score ?? 0);
    return ahead > 0 || (ahead === 0 && player < best) ? player : best;
  });

/** Musters the armies when all the land is laid. Whether they are used is for the players to say. */
export function judge(game: Game): boolean {
  game.war = musterAll(game);
  boundLead(game, game.war);
  const board = boardOf(game.tiles);
  for (const zone of game.war.zones.filter(({ owner }) => owner === null)) {
    zone.fit = Math.ceil(garrison(board.province(zone.region)) * GREY.garrison);
  }
  return true;
}

export function makePeace(game: Game): boolean {
  if (!game.war) return false;
  finish(game, 'peace', bestByPoints(game, game.war));
  return true;
}

/** Zones that touch, and those that a channel joins. */
export function waysFrom(game: Game, region: number): Ways {
  return waysOf(game.tiles).ways.get(region) ?? { land: [], sea: [] };
}
/** The areas on the coast that a ship can sail between. */
export const channelsOf = (tiles: readonly Tile[]) => waysOf(tiles).channels;
export type Channel = readonly [number, number];
interface Ways {
  land: number[];
  sea: number[];
}
const mapped = new WeakMap<
  readonly Tile[],
  { ways: Map<number, Ways>; channels: readonly Channel[] }
>();
function waysOf(tiles: readonly Tile[]) {
  const known = mapped.get(tiles);
  if (known) return known;
  const board = boardOf(tiles);
  const ways = new Map(
    board.provinces.map(({ id, touches }): [number, Ways] => [id, { land: [...touches], sea: [] }]),
  );
  const isOpen = (area: number) =>
    !isWalled(board.region(area).land) && !isWalled(board.province(area).land);
  // One is enough between two zones, and none is needed where an army can walk.
  const channels = rowEnds(tiles).filter(([from, to]) => {
    if (!isOpen(from) || !isOpen(to)) return false;
    const [a, b] = [board.province(from).id, board.province(to).id];
    const [here, there] = [ways.get(a), ways.get(b)];
    if (!here || !there || a === b || here.land.includes(b) || here.sea.includes(b)) return false;
    here.sea.push(b);
    there.sea.push(a);
    return true;
  });
  const found = { ways, channels };
  mapped.set(tiles, found);
  return found;
}

/** The sides that face the sea at the two ends of every row of tiles. As pairs of areas. */
function rowEnds(tiles: readonly Tile[]): Channel[] {
  return ([0, 1, 2] as const).flatMap((side) => {
    /** How far along its row a tile lies, and which row that is. */
    const rows = new Map<string, { first: number; last: number; from: number; to: number }>();
    tiles.forEach((tile, index) => {
      if (isLake(tile)) return;
      const along = side === 1 ? tile.r : tile.q * (side === 0 ? 1 : -1);
      const row = String(side === 0 ? tile.r : side === 1 ? tile.q : tile.q + tile.r);
      const known = rows.get(row);
      if (!known) rows.set(row, { first: index, last: index, from: along, to: along });
      else if (along < known.from) Object.assign(known, { first: index, from: along });
      else if (along > known.to) Object.assign(known, { last: index, to: along });
    });
    return [...rows.values()].flatMap(({ first, last }): Channel[] =>
      first === last ? [] : [[areaOf(first, side + 3), areaOf(last, side)]],
    );
  });
}

const isBlessed = (war: War, god: God, player: number | null) =>
  war.blessings.some((each) => each.god === god && each.player === player);

export function zoneOf(game: Game, region: number): Zone | undefined {
  return game.war?.zones.find((zone) => zone.region === region);
}

/** What an own town or city beside a zone adds to a total. */
function supplyOf(game: Game, { region, owner }: Zone): number {
  if (owner === null) return 0;
  const board = boardOf(game.tiles);
  const beside = Object.entries(game.towns).filter(
    ([corner, town]) =>
      town.player === owner &&
      board.around(corner).some((area) => board.province(area).id === region),
  );
  return Math.max(0, ...beside.map(([, { city }]) => (city ? WAR.edge.city : WAR.edge.town)));
}

/** Zones that can still be taken this turn: one in the first round, and one more in each after. */
export const conquestsLeft = ({ round, taken }: War) => Math.max(round - taken, 0);

/** Someone is still moving in from there, or to there. Until they have, nobody else can. */
const isBusy = ({ others }: Game, region: number) =>
  others.some(({ assault }) => assault?.from === region || assault?.to === region);

/** Where a zone may strike: any neighbor, or along a channel unless Poseidon forbids it. */
export function targets(game: Game, region: number): number[] {
  const { war } = game;
  const zone = zoneOf(game, region);
  if (!war || !zone || strikers(zone) === 0 || zone.stamina === 0) return [];
  if (conquestsLeft(war) === 0) return [];
  const { land, sea } = waysFrom(game, region);
  return [...land, ...(isStormy(war) ? [] : sea)].filter((to) => {
    const owner = zoneOf(game, to)?.owner ?? null;
    const isKept = isAtTruce(war, owner, zone.owner) || isShielded(war, to) || isBusy(game, to);
    return owner !== zone.owner && !isKept;
  });
}

export const truceOf = (war: War, player: number): Truce | undefined =>
  war.truces.find((each) => each.by === player || each.with === player);
export const isAtTruce = (war: War, one: number | null, other: number | null) =>
  war.truces.some(
    (each) => (each.by === one && each.with === other) || (each.by === other && each.with === one),
  );
/** Nobody has two truces at once, none are left for the last two, and computers never make one together. */
export function canTruce(game: Game, player: number, other: number): boolean {
  const { war, players } = game;
  if (!war || player === other || (players[player]?.bot && players[other]?.bot)) return false;
  if (war.round < WAR.truceFrom) return false;
  const standing = standingIn(war);
  return (
    standing.length > 2 &&
    [player, other].every((each) => standing.includes(each) && !truceOf(war, each))
  );
}
export function truce(game: Game, { with: other }: ActionOf<'truce'>): boolean {
  const { war, turn } = game;
  if (!war || !canTruce(game, turn, other)) return false;
  war.truces.push({ by: turn, with: other, until: war.round + WAR.truce });
  game.news.push({ kind: 'truce', player: turn, other });
  return true;
}
/** Truces end when their time is up, with either of those who made them, and among the last two. */
function endTruces(game: Game, war: War): void {
  const standing = standingIn(war);
  war.truces = war.truces.filter((each) => {
    if (![each.by, each.with].every((player) => standing.includes(player))) return false;
    if (standing.length > 2 && (each.by !== game.turn || war.round < each.until)) return true;
    game.news.push({ kind: 'truceOver', player: each.by, other: each.with });
    return false;
  });
}

/** Poseidon keeps every ship at home. */
export const isStormy = (war: War) => war.blessings.some(({ god }) => god === 'poseidon');
const isShielded = (war: War, region: number) =>
  war.blessings.some((each) => each.god === 'hera' && each.region === region);
/** Everyone who can stand attacks, unless there would be nobody to stay behind. */
export const strikers = (zone: Zone) => (soldiers(zone) < 2 ? 0 : zone.fit);
/** Everyone defends, or half of them once they are worn out. */
const defenders = (zone: Zone) =>
  zone.stamina === 0 ? Math.ceil(soldiers(zone) / 2) : soldiers(zone);

/** What each side throws. Whoever comes by sea has left their towns behind. */
export function castsOf(game: Game, from: Zone, to: Zone): { attack: Cast; defence: Cast } {
  const board = boardOf(game.tiles);
  const favor = (god: keyof typeof WAR.favor, { owner }: Zone, isApt = true) =>
    isApt && game.war && isBlessed(game.war, god, owner) ? WAR.favor[god] : 0;
  const landAt = (zone: Zone) => board.province(zone.region).land;
  const isByLand = waysFrom(game, from.region).land.includes(to.region);
  return {
    attack: {
      dice: strikers(from),
      bonus:
        (isByLand ? supplyOf(game, from) : 0) +
        favor('ares', from) +
        favor('artemis', from, landAt(from) === 'forest'),
    },
    defence: {
      dice: defenders(to),
      bonus:
        supplyOf(game, to) + (landAt(to) === 'quarry' ? WAR.edge.quarry : 0) + favor('athena', to),
    },
  };
}
/** A tie goes to whoever defends, but never to the Grey. */
export const isWon = (attack: number, defence: number, defender: number | null) =>
  attack > defence || (attack === defence && defender === null);
/** How likely an attack is to take the zone. */
export function chanceOf(game: Game, from: Zone, to: Zone): number {
  const { attack, defence } = castsOf(game, from, to);
  return chanceToBeat(attack, defence, to.owner === null);
}

/** Those who stand are laid down first, and only then do the wounded die. The last one holds on. */
function wound(zone: Zone, count: number): void {
  const felled = Math.min(count, zone.fit);
  zone.fit -= felled;
  zone.hurt += felled;
  const dead = Math.min(count - felled, soldiers(zone) - 1);
  if (dead > 0) zone.hurt -= dead;
}

export function strike(game: Game, { from, to }: ActionOf<'strike'>): boolean {
  const { war } = game;
  const [ours, theirs] = [zoneOf(game, from), zoneOf(game, to)];
  if (!war || !ours || !theirs || ours.owner !== game.turn) return false;
  if (!targets(game, from).includes(to)) return false;
  if (!isTakenBy(game, ours, theirs)) return true;
  take(game, ours, theirs);
  war.assault = { from, to };
  game.phase = 'occupy';
  return true;
}

/** Everyone rolls at once, and the higher total wins. */
function isTakenBy(game: Game, ours: Zone, theirs: Zone): boolean {
  const casts = castsOf(game, ours, theirs);
  const cast = ({ dice, bonus }: Cast) => {
    const rolls = Array.from({ length: dice }, () => die(game)).sort((a, b) => b - a);
    return { rolls, total: rolls.reduce((sum, each) => sum + each, bonus) };
  };
  const [attack, defence] = [cast(casts.attack), cast(casts.defence)];
  const isTaken = isWon(attack.total, defence.total, theirs.owner);
  const lost = Math.min(Math.floor(defence.total / WAR.toll.usual), ours.fit);
  if (!isCornered(game, ours.owner)) ours.stamina--;
  // Whoever has the field afterwards can tend to their own. The others are lost.
  if (isTaken) wound(ours, lost);
  else {
    ours.fit -= Math.min(lost, soldiers(ours) - 1);
    wound(theirs, Math.floor(attack.total / WAR.toll.held));
  }
  game.news.push({
    kind: 'struck',
    from: ours.region,
    to: theirs.region,
    player: ours.owner,
    victim: theirs.owner,
    attack: attack.rolls,
    defence: defence.rolls,
    totals: [attack.total, defence.total],
  });
  return isTaken;
}

/** Changes whose a zone is, before anyone has moved in. */
function take(game: Game, ours: Zone, theirs: Zone): void {
  const { war } = game;
  const [player, victim] = [ours.owner, theirs.owner];
  if (!war) return;
  war.taken++;
  Object.assign(theirs, { owner: player, fit: 0, hurt: 0, stamina: ours.stamina, works: 0 });
  game.news.push({ kind: 'conquered', player, victim, region: theirs.region });
  if (victim !== null) press(game, war, victim);
  else if (heldBy(war, null).length === 0) war.grey = 'beaten';
}

export const isCornered = ({ war }: Game, player: number | null) =>
  player !== null && (war?.cornered.includes(player) ?? false);
/** A player has just lost a zone. With one left they are cornered, and with none they are out. */
function press(game: Game, war: War, player: number): void {
  const held = heldBy(war, player);
  const [last] = held;
  if (!last) {
    war.cornered = war.cornered.filter((each) => each !== player);
    game.news.push({ kind: 'fallen', player });
  } else if (held.length === 1 && !war.cornered.includes(player)) {
    last.stamina = WAR.stamina;
    war.cornered.push(player);
    game.news.push({ kind: 'cornered', player });
  }
}

function move(from: Zone, to: Zone, count: number): void {
  const fit = Math.min(count, from.fit);
  const hurt = count - fit;
  from.fit -= fit;
  from.hurt -= hurt;
  to.fit += fit;
  to.hurt += hurt;
}

export function occupy(game: Game, { count }: ActionOf<'occupy'>): boolean {
  const { war } = game;
  const [from, to] = [zoneOf(game, war?.assault?.from ?? -1), zoneOf(game, war?.assault?.to ?? -1)];
  if (!war || !from || !to || count < 1 || count >= soldiers(from)) return false;
  move(from, to, count);
  war.assault = null;
  game.phase = 'attack';
  finishIfAlone(game);
  return true;
}

/** Zones an army can march to: next to it, or anywhere of theirs along their own roads. */
export function marches(game: Game, region: number): number[] {
  const { war } = game;
  const zone = zoneOf(game, region);
  if (!war || zone?.owner !== game.turn || soldiers(zone) < 2) return [];
  const isFlying = isBlessed(war, 'hermes', game.turn);
  if (war.marched && !isFlying) return [];
  const { land, sea } = waysFrom(game, region);
  const near = isFlying
    ? war.zones.map((each) => each.region)
    : [...land, ...sea, ...byRoad(game, region)];
  return [...new Set(near)].filter((to) => to !== region && zoneOf(game, to)?.owner === game.turn);
}

function byRoad(game: Game, region: number): number[] {
  const board = boardOf(game.tiles);
  const left = new Set(Object.keys(game.roads).filter((edge) => game.roads[edge] === game.turn));
  const zonesBeside = (edge: string) => board.beside(edge).map((area) => board.province(area).id);
  const queue = [...left].filter((edge) => zonesBeside(edge).includes(region));
  const reached = new Set<number>();
  const corners = cornersOf(game.tiles);
  while (queue.length > 0) {
    const edge = queue.pop();
    if (edge === undefined || !left.delete(edge)) continue;
    for (const zone of zonesBeside(edge)) reached.add(zone);
    const ends = corners.get(edge) ?? [];
    for (const other of left) {
      if (corners.get(other)?.some((corner) => ends.includes(corner))) queue.push(other);
    }
  }
  return [...reached];
}
const ends = new WeakMap<readonly Tile[], Map<string, string[]>>();
function cornersOf(tiles: readonly Tile[]) {
  const known =
    ends.get(tiles) ?? new Map(boardOf(tiles).allEdges.map((edge) => [edge, [...endsOf(edge)]]));
  ends.set(tiles, known);
  return known;
}

export function march(game: Game, { from, to, count }: ActionOf<'march'>): boolean {
  const [ours, theirs] = [zoneOf(game, from), zoneOf(game, to)];
  if (!game.war || !ours || !theirs || !marches(game, from).includes(to)) return false;
  if (count < 1 || count >= soldiers(ours)) return false;
  move(ours, theirs, count);
  theirs.stamina = Math.min(theirs.stamina, ours.stamina);
  game.war.marched = true;
  return true;
}

export function levyOf(game: Game, player: number): number {
  const { war } = game;
  if (!war || heldBy(war, player).length === 0) return 0;
  const board = boardOf(game.tiles);
  const held = heldBy(war, player);
  const tiles = (walled: boolean) =>
    held
      .map(({ region }) => board.province(region))
      .filter(({ land }) => isWalled(land) === walled)
      .reduce((sum, region) => sum + region.tiles.length, 0);
  const towns = Object.entries(game.towns).filter(
    ([corner, town]) =>
      town.player === player &&
      board
        .around(corner)
        .some((area) => held.some(({ region }) => region === board.province(area).id)),
  );
  const fromTowns = towns.reduce((sum, [, { city }]) => sum + (city ? 2 : 1), 0);
  const lands = new Set(held.map(({ region }) => board.province(region).land));
  const raised =
    Math.floor(tiles(true) / 3) +
    Math.floor(tiles(false) / 9) +
    Math.ceil(fromTowns / 2) +
    (lands.size === 4 ? 1 : 0);
  return Math.max(WAR.leastLevy, raised * Math.ceil(war.round / WAR.surge));
}

export function levy(game: Game, { region, count }: ActionOf<'levy'>): boolean {
  const { war } = game;
  const zone = zoneOf(game, region);
  if (!war || zone?.owner !== game.turn || count < 1 || count > war.levy) return false;
  zone.fit += count;
  war.levy -= count;
  if (war.levy === 0) game.phase = 'attack';
  return true;
}

/** A new turn of whoever holds it: new strength, care for the wounded, and more work on its walls. */
function rest(zone: Zone, isSupplied: boolean): void {
  const healed = isSupplied ? zone.hurt : Math.min(1, zone.hurt);
  zone.hurt -= healed;
  zone.fit += healed;
  zone.stamina = WAR.stamina;
  zone.works = Math.min(MOST_WORKS, zone.works + 1);
}

/** Begins the turns of the next who have any land, from that group on. False if there are none. */
export function openTurns(game: Game, from: number): boolean {
  const { war } = game;
  const next = groupsOf(game)
    .slice(from)
    .map((group) => group.filter((player) => war && heldBy(war, player).length > 0))
    .find((group) => group.length > 0);
  if (next) beginTurns(game, next, (player) => beginTurn(game, player));
  return next !== undefined;
}
/** Whoever has just lost all their land has no turn left to finish. */
export function dropFallen(game: Game): void {
  const { war, others } = game;
  if (war) game.others = others.filter(({ player }) => heldBy(war, player).length > 0);
}

function beginTurn(game: Game, player: number): void {
  const { war } = game;
  if (!war) return;
  game.turn = player;
  war.taken = 0;
  war.assault = null;
  war.marched = false;
  war.blessings = war.blessings.filter((each) => each.player !== player);
  const held = heldBy(war, player);
  if (held.length > WAR.cornered) war.cornered = war.cornered.filter((each) => each !== player);
  for (const zone of held) rest(zone, supplyOf(game, zone) > 0);
  const count = levyOf(game, player) + (war.reserves[player] ?? 0);
  war.reserves[player] = 0;
  war.levy = count;
  game.phase = 'levy';
  game.news.push({ kind: 'levied', player, count });
}

export function endWarTurn(game: Game): boolean {
  const { war } = game;
  if (!war) return false;
  if (war.grey === 'beaten') returnGrey(game, war);
  endTruces(game, war);
  const next = groupOf(game, game.turn) + 1;
  if (leaveTurn(game) || openTurns(game, next)) return true;
  if (war.grey === 'here' && heldBy(war, null).length > 0) wakeGrey(game, war);
  else beginRound(game, war);
  return true;
}

function beginRound(game: Game, war: War): void {
  // The Grey may have left only two who still keep one.
  endTruces(game, war);
  war.round++;
  war.grey = 'here';
  openTurns(game, 0);
}

const isGrey = ({ owner }: Zone) => owner === null;

const outpostAt = (place: Hex, land: Land): Tile => ({
  ...place,
  lands: SIDES.map(() => land),
  temple: null,
  number: null,
  isOutpost: true,
});
/** Places on the coast where new land stays apart from its own kind, and closes no channel. */
export function landingsFor(tiles: readonly Tile[], land: Land): Hex[] {
  const board = boardOf(tiles);
  const apart = board.frontier().filter((place) => {
    const beside = SIDES.flatMap((side) => {
      const index = board.at.get(hexKey(neighbour(place, side)));
      const tile = index === undefined ? undefined : tiles[index];
      return index === undefined || !tile || isLake(tile) ? [] : [areaOf(index, side + 3)];
    });
    return beside.length > 0 && beside.every((area) => board.region(area).land !== land);
  });
  const channels = channelsOf(tiles).join();
  const clear = apart.filter(
    (place) => channelsOf([...tiles, outpostAt(place, land)]).join() === channels,
  );
  return clear.length > 0 ? clear : apart;
}

/** A little less than others have in their strongest zones, and never more than the weakest has. */
function returningStrength(war: War): number {
  const players = standingIn(war).map((player) => ({
    all: fieldedBy(war, player),
    best: Math.max(...heldBy(war, player).map(soldiers)),
  }));
  const average = players.reduce((sum, { best }) => sum + best, 0) / players.length;
  const weakest = players.reduce((one, other) => (other.all < one.all ? other : one));
  const { least, share } = GREY.returning;
  return Math.max(least, Math.min(Math.floor(average * share), weakest.best));
}

/** Whoever beats the Grey only drives them out, for as long as there are others to fight. */
function returnGrey(game: Game, war: War): void {
  const fit = returningStrength(war);
  const regions: number[] = [];
  for (const land of ['forest', 'quarry'] as const) {
    const places = landingsFor(game.tiles, land);
    const place = places[Math.floor(chance(game) * places.length)];
    if (!place) continue;
    game.tiles = [...game.tiles, outpostAt(place, land)];
    const region = areaOf(game.tiles.length - 1, 0);
    const worth = worthOf(boardOf(game.tiles).province(region), game.tiles);
    war.zones.push({ region, owner: null, fit, hurt: 0, stamina: WAR.stamina, worth, works: 0 });
    regions.push(region);
  }
  war.grey = 'resting';
  if (regions.length > 0) game.news.push({ kind: 'returned', regions });
}

/** With little land left the Grey dig in, and with more of it they go on the attack. */
function moodOf(war: War): typeof GREY.bold | typeof GREY.wary {
  const even = war.zones.length / (standingIn(war).length + 1);
  return heldBy(war, null).length < even * GREY.cornered ? GREY.wary : GREY.bold;
}
const neighboursOf = (game: Game, war: War, { region }: Zone): Zone[] => {
  const { land, sea } = waysFrom(game, region);
  const near = isStormy(war) ? land : [...land, ...sea];
  return war.zones.filter((zone) => near.includes(zone.region));
};

/** The Grey rest and grow, wherever they are close to anyone, as far as the land feeds them. */
function wakeGrey(game: Game, war: War): void {
  const zones = war.zones.filter(isGrey);
  for (const zone of zones) rest(zone, false);
  const board = boardOf(game.tiles);
  const mood = moodOf(war);
  const front = zones
    .map((zone) => ({
      zone,
      foes: neighboursOf(game, war, zone).filter((each) => !isGrey(each)),
    }))
    .filter(({ foes }) => foes.length > 0)
    .sort((a, b) => b.foes.length - a.foes.length || a.zone.region - b.zone.region);
  // Never more than a part of what the strongest player raises, and none against one last player.
  const levies = standingIn(war).map((player) => levyOf(game, player));
  const isSpent = levies.length === 1 || war.round > GREY.lastLevy;
  let left = isSpent ? 0 : Math.floor(Math.max(...levies) * GREY.levy);
  for (const { zone, foes } of front) {
    const fed = garrison(board.province(zone.region)) * GREY.most;
    // Those who dig in also keep up with whoever stands at their border.
    const most = mood === GREY.wary ? Math.max(fed, ...foes.map((each) => soldiers(each))) : fed;
    const raised = Math.min(mood.growth, Math.max(most - soldiers(zone), 0), left);
    zone.fit += raised;
    left -= raised;
  }
  war.taken = 0;
  war.assault = null;
  game.phase = 'raid';
}

/**
 * One attack by the Grey, or the next round if there is none to make. They go for whoever is ahead,
 * then for whoever comes next, and only of zones of the same player do they choose the best.
 */
export function raid(game: Game): boolean {
  const { war } = game;
  if (!war) return false;
  const mood = moodOf(war);
  const most = Math.min(Math.ceil(war.round / GREY.roundsPerRaid), GREY.mostRaids);
  const raids = war.zones.filter(isGrey).flatMap((from) =>
    war.taken >= most || from.stamina === 0
      ? []
      : neighboursOf(game, war, from)
          .filter((to) => !isGrey(to) && !isShielded(war, to.region))
          .filter((to) => chanceOf(game, from, to) >= mood.daring)
          .map((to) => ({ from, to, lead: worthHeld(war, to.owner ?? 0) })),
  );
  const [best] = raids.sort(
    (a, b) => b.lead - a.lead || b.to.worth - a.to.worth || a.to.region - b.to.region,
  );
  if (!best) {
    beginRound(game, war);
    return true;
  }
  const { from, to } = best;
  if (!isTakenBy(game, from, to)) return true;
  take(game, from, to);
  move(from, to, Math.max(1, Math.floor(soldiers(from) / 2)));
  finishIfAlone(game);
  return true;
}

function finish(game: Game, reason: Outcome['reason'], winner: number | null): void {
  game.outcome = { reason, winner };
  game.others = [];
  game.phase = 'over';
}

/** The war lasts until all the land is one player's, or the Grey's. */
function finishIfAlone(game: Game): void {
  const owners = new Set(game.war?.zones.map(({ owner }) => owner));
  const [winner = null] = owners;
  if (owners.size === 1) finish(game, winner === null ? 'grey' : 'conquest', winner);
}

/** Zones that a god may be asked to act on, or null for a god who acts everywhere at once. */
export function blessable(game: Game, god: God): number[] | null {
  const { war } = game;
  if (!war) return [];
  const board = boardOf(game.tiles);
  const mine = heldBy(war, game.turn);
  const near = new Set(
    mine.flatMap(({ region }) => {
      const { land, sea } = waysFrom(game, region);
      return [...land, ...sea];
    }),
  );
  const theirs = war.zones.filter(
    ({ region, owner }) =>
      owner !== null &&
      owner !== game.turn &&
      near.has(region) &&
      !isBusy(game, region) &&
      !isAtTruce(war, owner, game.turn),
  );
  const regions = (zones: readonly Zone[]) => zones.map(({ region }) => region);
  if (god === 'zeus') return regions(theirs.filter((zone) => soldiers(zone) > 1));
  if (god === 'dionysus') return regions(theirs.filter(({ owner }) => !isCornered(game, owner)));
  if (god === 'aphrodite' && conquestsLeft(war) === 0) return [];
  if (god === 'aphrodite') return regions(theirs.filter((zone) => soldiers(zone) <= 2));
  if (god === 'hera') return regions(mine);
  if (god === 'hephaestus') {
    return regions(mine.filter(({ region }) => board.province(region).land === 'quarry'));
  }
  return null;
}

/** How many of those zones it acts on. Whoever has fewer than Hera protects names all of them. */
export const aimsOf = (god: God, choices: readonly number[] | null) =>
  choices ? Math.min(god === 'hera' ? WAR.shielded : 1, choices.length) : 0;

export function invoke(game: Game, { god, regions }: ActionOf<'invoke'>): boolean {
  const { war } = game;
  const who = game.players[game.turn];
  if (!war || !who?.favors.includes(god)) return false;
  const choices = blessable(game, god);
  const aims = aimsOf(god, choices);
  if (choices?.length === 0 || regions.length !== aims || new Set(regions).size !== aims) {
    return false;
  }
  if (!regions.every((region) => choices?.includes(region))) return false;
  const [zone] = regions.flatMap((region) => zoneOf(game, region) ?? []);

  const board = boardOf(game.tiles);
  const mine = heldBy(war, game.turn);
  if (zone && god === 'zeus') {
    const lost = Math.min(3, soldiers(zone) - 1);
    const hurt = Math.min(zone.hurt, lost);
    zone.hurt -= hurt;
    zone.fit -= lost - hurt;
  } else if (zone && god === 'dionysus') zone.stamina = 0;
  else if (zone && god === 'aphrodite') {
    const { owner } = zone;
    const stamina = isCornered(game, game.turn) ? WAR.stamina : zone.stamina;
    Object.assign(zone, { owner: game.turn, works: 0, stamina });
    war.taken++;
    if (owner !== null) press(game, war, owner);
  } else if (zone && god === 'hephaestus') zone.fit += 4;
  else if (god === 'demeter') {
    for (const each of mine) {
      if (board.province(each.region).land === 'farm') each.fit += 1;
    }
  } else if (god === 'apollo') {
    for (const each of mine)
      Object.assign(each, { fit: soldiers(each), hurt: 0, stamina: WAR.stamina });
  } else {
    const on = regions.length > 0 ? regions : [null];
    war.blessings.push(...on.map((region) => ({ god, player: game.turn, region })));
  }
  who.favors = who.favors.filter((each) => each !== god);
  game.news.push({ kind: 'prayed', player: game.turn, god, regions });
  finishIfAlone(game);
  return true;
}

export const landOf = (game: Game, region: number) => boardOf(game.tiles).province(region).land;
