import { expect, it } from 'vitest';
import { areaOf, boardOf } from '@/pallas/engine/board';
import { choose, truceToOffer, wantsTruce } from '@/pallas/engine/bot';
import { chanceToBeat } from '@/pallas/engine/dice';
import { newGame, play } from '@/pallas/engine/game';
import { cornerKey, edgeKey, hexKey, neighbour, SIDES } from '@/pallas/engine/hex';
import {
  MOST_WORKS,
  PATRONS,
  soldiers,
  type Action,
  type Game,
  type Zone,
} from '@/pallas/engine/state';
import type { Land, Tile } from '@/pallas/engine/tiles';
import {
  blessable,
  canTruce,
  castsOf,
  chanceOf,
  channelsOf,
  conquestsLeft,
  fieldedBy,
  GREY,
  heldBy,
  isCornered,
  judge,
  levyOf,
  landingsFor,
  marches,
  split,
  targets,
  WAR,
  waysFrom,
  zoneOf,
} from '@/pallas/engine/war';

/** Six zones in a row from west to east. */
const ROW: readonly Land[] = ['farm', 'pasture', 'farm', 'pasture', 'farm', 'pasture'];
const row: Tile[] = ROW.flatMap((land, index) =>
  // Two tiles deep, so that none is a scrap.
  [0, 1].map((r) => ({
    q: index,
    r,
    lands: Array.from({ length: 6 }, () => land),
    temple: null,
    number: 5,
  })),
);
const idAt = (index: number) => areaOf(index * 2, 0);

function peace(change: Partial<Game> = {}): Game {
  const game = newGame({
    players: [0, 1].map((index) => ({ patron: PATRONS[index] ?? 'pan', bot: false })),
    length: 'short',
    mode: 'standard',
    seed: 11,
  });
  // Dice of its own, whatever land was dealt.
  return { ...game, seed: 3689323901, tiles: row, phase: 'verdict', deck: [], ...change };
}
const hoplite = (player: number, index: number) => ({ player, area: idAt(index), priest: false });

/** A war with these owners and soldiers, from west to east. The rest is held by the second player. */
function war(zones: [owner: number | null, fit: number][], change: Partial<Game> = {}): Game {
  const game = peace(change);
  judge(game);
  const held = ROW.map((_, index): Zone => {
    const [owner, fit] = zones[index] ?? [1, 1];
    return { region: idAt(index), owner, fit, hurt: 0, stamina: WAR.stamina, worth: 1, works: 0 };
  });
  if (!game.war) throw new Error('No war');
  Object.assign(game.war, { zones: held });
  return { ...game, phase: 'attack', turn: 0, outcome: null };
}
const strike = (from: number, to: number): Action => ({
  type: 'strike',
  from: idAt(from),
  to: idAt(to),
});

it('splits soldiers by share, without losing any or leaving a claim empty', () => {
  expect(split(10, [3, 1, 0])).toEqual([8, 2, 0]);
  expect(split(7, [1, 1, 1]).reduce((sum, each) => sum + each, 0)).toBe(7);
  expect(split(9, [0, 0])).toEqual([0, 0]);
  expect(Math.min(...split(3, [20, 1]))).toBeGreaterThan(0);
});

it('leaves every shared zone to one of those who shared it', () => {
  const game = peace({ hoplites: [hoplite(0, 0), hoplite(1, 0), hoplite(1, 1)] });
  judge(game);
  const [contest] = game.war?.contests ?? [];
  expect(game.war?.contests).toHaveLength(1);
  expect(contest?.after.filter((count) => count > 0)).toHaveLength(1);
  expect(zoneOf(game, idAt(0))?.owner).toBe(contest?.winner);
  expect(zoneOf(game, idAt(1))?.owner).toBe(1);
});

it('settles land that nobody claimed for whoever holds too little, and leaves the rest', () => {
  const few = peace({ hoplites: [hoplite(0, 0), hoplite(1, 1)] });
  judge(few);
  const held = [0, 1].map((player) => (few.war ? heldBy(few.war, player).length : 0));
  expect(held).toEqual([WAR.fewestZones, WAR.fewestZones]);
  expect(zoneOf(few, idAt(2))?.fit).toBe(WAR.settlers);

  const enough = peace({
    tiles: [...row, ...row.slice(0, 2).map((tile) => ({ ...tile, q: ROW.length }))],
    hoplites: ROW.map((_, index) => hoplite(index % 2, index)),
  });
  judge(enough);
  // What is left belongs to the Grey, who hold it with more than a player would have there.
  const grey = zoneOf(enough, idAt(ROW.length));
  expect(grey?.owner).toBeNull();
  expect(grey?.fit).toBeGreaterThan(zoneOf(enough, idAt(0))?.fit ?? Infinity);
});

const scored = (scores: number[]) =>
  peace().players.map((player, index) => ({ ...player, score: scores[index] ?? 0 }));
const strengths = (game: Game) => {
  const { war } = game;
  return war ? game.players.map((_, player) => fieldedBy(war, player)) : [];
};

it('offers war however far ahead one player is, but bounds what the lead is worth', () => {
  const lopsided = peace({
    players: scored([150, 5]),
    hoplites: [0, 1, 2, 3, 4].map((index) => hoplite(0, index)),
  });
  judge(lopsided);
  expect(lopsided).toMatchObject({ phase: 'verdict', outcome: null });
  const [first = 0, second = 0] = strengths(lopsided);
  expect(first).toBeGreaterThan(second);
  expect(first / second).toBeLessThanOrEqual(WAR.lead.most);
  const { war } = lopsided;
  expect(war && heldBy(war, 1).length).toBeGreaterThanOrEqual(WAR.fewestZones);
});

it('gives whoever won the peace a head start, even with the smaller army', () => {
  const game = peace({
    players: scored([20, 19]).map((player, index) => ({
      ...player,
      armed: Array.from({ length: index * 12 }, () => 0),
    })),
    hoplites: ROW.map((_, index) => hoplite(index % 2, index)),
  });
  judge(game);
  const [first = 0, second = 0] = strengths(game);
  expect(first / second).toBeGreaterThanOrEqual(WAR.lead.least);
  expect(first / second).toBeLessThanOrEqual(WAR.lead.most);
});

it('can end with the peace instead, for whoever has the most points', () => {
  const game = peace({
    players: scored([20, 30]),
    hoplites: ROW.map((_, index) => hoplite(index % 2, index)),
  });
  judge(game);
  expect(play(game, { type: 'make-peace' })).toMatchObject({
    phase: 'over',
    outcome: { reason: 'peace', winner: 1 },
  });
  expect(play(game, { type: 'march-to-war' })).toMatchObject({ phase: 'levy', outcome: null });
});

it('goes to war when both are close', () => {
  const game = peace({ hoplites: ROW.map((_, index) => hoplite(index % 2, index)) });
  judge(game);
  expect(game).toMatchObject({ phase: 'verdict', outcome: null });
  expect(game.war?.zones.map(({ owner }) => owner)).toEqual([0, 1, 0, 1, 0, 1]);
});

it('joins open coasts that face each other by one channel, and never a forest or a quarry', () => {
  expect(channelsOf(row)).toEqual([[areaOf(0, 3), areaOf(10, 0)]]);
  expect(waysFrom(peace(), idAt(0))).toEqual({ land: [idAt(1)], sea: [idAt(5)] });

  const coast = (land: Land) =>
    row.map((tile, index) => ({
      ...tile,
      lands: index < 10 ? tile.lands : Array.from({ length: 6 }, () => land),
    }));
  expect(channelsOf(coast('farm'))).toHaveLength(1);
  expect(channelsOf(coast('forest'))).toEqual([]);
  expect(channelsOf(coast('quarry'))).toEqual([]);
});

it('strikes neighbors and across the sea, but not beyond, and not when spent', () => {
  const game = war([[0, 5]]);
  expect(targets(game, idAt(0)).sort()).toEqual([idAt(1), idAt(5)].sort());
  expect(play(game, strike(0, 2))).toBeNull();
  Object.assign(zoneOf(game, idAt(0)) ?? {}, { stamina: 0 });
  expect(targets(game, idAt(0))).toEqual([]);
});

it('always keeps a soldier behind', () => {
  const game = war([[0, 1]]);
  expect(play(game, strike(0, 1))).toBeNull();
});

/** Strikes from the first zone at the second, with other dice each time. */
const strikes = (ours: number, theirs: number, change: Partial<Game> = {}, count = 60) =>
  Array.from({ length: count }, (_, seed) => {
    const before = war(
      [
        [0, ours],
        [1, theirs],
      ],
      { ...change, seed },
    );
    const after = play(before, strike(0, 1));
    const news = after?.news.find((each) => each.kind === 'struck');
    const [from, to] = [0, 1].map((at) => after && zoneOf(after, idAt(at)));
    if (!after || !news || !from || !to) throw new Error('The strike was not allowed');
    return { after, news, from, to };
  });

it('lets everyone on both sides roll, and gives the zone to the higher total', () => {
  for (const { after, news, from, to } of strikes(9, 7)) {
    expect([news.attack.length, news.defence.length]).toEqual([9, 7]);
    const [attack, defence] = [news.attack, news.defence].map((dice) =>
      dice.reduce((sum, die) => sum + die, 0),
    );
    expect(news.totals).toEqual([attack, defence]);
    const isTaken = news.totals[0] > news.totals[1];
    expect(after.phase).toBe(isTaken ? 'occupy' : 'attack');
    expect(to.owner).toBe(isTaken ? 0 : 1);
    expect(from.stamina).toBe(WAR.stamina - 1);
  }
});

it('kills those of the loser, and only wounds those of the winner', () => {
  for (const { after, news, from, to } of strikes(9, 9)) {
    const [attack, defence] = news.totals;
    const lost = Math.floor(defence / WAR.toll.usual);
    if (after.phase === 'occupy') {
      expect(from).toMatchObject({ fit: 9 - lost, hurt: lost });
      expect(soldiers(to)).toBe(0);
    } else {
      const wounded = Math.floor(attack / WAR.toll.held);
      expect(from).toMatchObject({ fit: 9 - lost, hurt: 0 });
      expect(to).toMatchObject({ fit: 9 - wounded, hurt: wounded });
    }
  }
});

it('never empties a zone that attacked in vain', () => {
  const beaten = strikes(2, 12);
  expect(beaten.every(({ from }) => soldiers(from) >= 1)).toBe(true);
});

it('lets three beat five now and then', () => {
  const game = war([
    [0, 3],
    [1, 5],
  ]);
  const [three, five] = [zoneOf(game, idAt(0)), zoneOf(game, idAt(1))];
  const chance = three && five ? chanceOf(game, three, five) : 0;
  expect(chance).toBeGreaterThan(0.03);
  expect(chance).toBeLessThan(0.15);
});

it('gives a tie to whoever defends', () => {
  // One die each: 15 of 36 throws are higher, 6 are ties.
  expect(chanceToBeat({ dice: 1, bonus: 0 }, { dice: 1, bonus: 0 })).toBeCloseTo(15 / 36);
  expect(chanceToBeat({ dice: 1, bonus: 1 }, { dice: 1, bonus: 0 })).toBeCloseTo(21 / 36);
  expect(chanceToBeat({ dice: 0, bonus: 0 }, { dice: 0, bonus: 0 })).toBe(0);
  expect(chanceToBeat({ dice: 40, bonus: 0 }, { dice: 1, bonus: 0 })).toBeCloseTo(1);
});

it('gives a tie to a player who attacks the Grey, and to one who is attacked by them', () => {
  const totals = Array.from({ length: 200 }, (_, seed) => {
    const before = war(
      [
        [0, 3],
        [null, 3],
      ],
      { seed },
    );
    const after = play(before, strike(0, 1));
    const news = after?.news.find((each) => each.kind === 'struck');
    return { isTaken: after?.phase === 'occupy', of: news?.totals ?? [0, 0] };
  });
  const ties = totals.filter(({ of: [attack, defence] }) => attack === defence);
  expect(ties.length).toBeGreaterThan(5);
  expect(ties.every(({ isTaken }) => isTaken)).toBe(true);
  // What is shown before the attack counts them too.
  const one = war([
    [0, 2],
    [null, 2],
    [1, 2],
  ]);
  const [ours, grey, theirs] = [0, 1, 2].map((index) => zoneOf(one, idAt(index)));
  if (!ours || !grey || !theirs) throw new Error('No such zone');
  const [atGrey, atPlayer] = [chanceOf(one, ours, grey), chanceOf(one, ours, theirs)];
  expect(atGrey + atPlayer).toBeCloseTo(1);
  expect(atGrey).toBeGreaterThan(atPlayer);
  expect(chanceOf(one, grey, ours)).toBeCloseTo(atPlayer);
});

it('moves in with whoever won, but never with all of them', () => {
  const won = strikes(30, 2).find(({ after }) => after.phase === 'occupy');
  if (!won) throw new Error('Thirty lost to two');
  const all = soldiers(won.from);
  expect(play(won.after, { type: 'occupy', count: all })).toBeNull();
  const moved = play(won.after, { type: 'occupy', count: all - 1 });
  expect(moved && zoneOf(moved, idAt(1))).toMatchObject({ owner: 0 });
});

it('halves the defence of a zone that is worn out', () => {
  const game = war([
    [0, 5],
    [1, 5],
  ]);
  const [ours, theirs] = [zoneOf(game, idAt(0)), zoneOf(game, idAt(1))];
  Object.assign(theirs ?? {}, { stamina: 0 });
  expect(ours && theirs && castsOf(game, ours, theirs).defence.dice).toBe(3);
});

it('adds to a total for a town, more for a city, and for a quarry', () => {
  const [first] = row;
  const bonus = (change: Partial<Game>, from = 0, to = 1) => {
    const game = war(
      [
        [0, 5],
        [1, 5],
      ],
      change,
    );
    const [ours, theirs] = [zoneOf(game, idAt(from)), zoneOf(game, idAt(to))];
    if (!ours || !theirs) throw new Error('No such zone');
    const { attack, defence } = castsOf(game, ours, theirs);
    return [attack.bonus, defence.bonus];
  };
  const built = (city: boolean) => ({
    towns: first && { [cornerKey(first, 4)]: { player: 0, city } },
  });
  expect(bonus({})).toEqual([0, 0]);
  expect(bonus(built(false))).toEqual([1, 0]);
  expect(bonus(built(true))).toEqual([2, 0]);
  expect(bonus(built(false), 1, 0)).toEqual([0, 1]);
  expect(bonus(built(true), 1, 0)).toEqual([0, 2]);
  // Those who land from the sea have left their towns behind.
  expect(bonus(built(true), 0, 5)).toEqual([0, 0]);

  const quarries = row.map((tile, index) => ({
    ...tile,
    lands: index < 2 ? tile.lands : Array.from({ length: 6 }, (): Land => 'quarry'),
  }));
  expect(bonus({ tiles: quarries })).toEqual([0, 1]);
});

it('marches along a road to a zone that is not next to it, once a turn', () => {
  const zones: [number, number][] = [
    [0, 5],
    [1, 1],
    [0, 1],
  ];
  expect(marches(war(zones), idAt(0))).toEqual([]);
  // Around the south of the second zone, from the first to the third.
  const roads = Object.fromEntries([3, 2, 1, 0].map((side) => [edgeKey({ q: 1, r: 1 }, side), 0]));
  const game = war(zones, { roads });
  expect(marches(game, idAt(0))).toEqual([idAt(2)]);
  const moved = play(game, { type: 'march', from: idAt(0), to: idAt(2), count: 4 });
  expect(moved && zoneOf(moved, idAt(2))?.fit).toBe(5);
  expect(moved && marches(moved, idAt(2))).toEqual([]);
});

it('goes on for as long as two players hold land', () => {
  const game = war([
    [0, 5],
    [0, 5],
    [0, 5],
    [0, 5],
    [0, 5],
    [1, 1],
  ]);
  if (game.war) Object.assign(game.war, { round: 40, order: [1, 0] });
  expect(play(game, { type: 'end' })).toMatchObject({ phase: 'levy', turn: 1, outcome: null });
});

it('is won by taking the last zone of the last enemy', () => {
  const before = war([
    [0, 60],
    [1, 1],
    [0, 1],
    [0, 1],
    [0, 1],
    [0, 1],
  ]);
  const game = play(before, strike(0, 1));
  expect(game && play(game, { type: 'occupy', count: 1 })).toMatchObject({
    phase: 'over',
    outcome: { reason: 'conquest', winner: 0 },
  });
});

it('is also won when a god takes that last zone', () => {
  const game = war([
    [0, 5],
    [1, 1],
    [0, 1],
    [0, 1],
    [0, 1],
    [0, 1],
  ]);
  const [first] = game.players;
  if (first) first.favors = ['aphrodite'];
  expect(play(game, { type: 'invoke', god: 'aphrodite', regions: [idAt(1)] })).toMatchObject({
    phase: 'over',
    outcome: { reason: 'conquest', winner: 0 },
  });
});

it('lets a player take one zone in the first round, and one more in each after it', () => {
  const taking = (round: number) => {
    const start = war([
      [0, 40],
      [1, 1],
    ]);
    Object.assign(start.war ?? {}, { round });
    const game = play(start, strike(0, 1));
    const zone = game && zoneOf(game, idAt(0));
    const after = game && zone && play(game, { type: 'occupy', count: soldiers(zone) - 1 });
    if (!after?.war) throw new Error('The zone was not taken');
    return { left: conquestsLeft(after.war), next: targets(after, idAt(1)) };
  };
  expect(taking(1)).toEqual({ left: 0, next: [] });
  expect(taking(2)).toEqual({ left: 1, next: [idAt(2)] });
});

/** What the Grey do once the last player of the round is done. */
function raidOf(zones: [owner: number | null, fit: number][]) {
  const start = war(zones);
  Object.assign(start.war ?? {}, { order: [1, 0] });
  let game = play(start, { type: 'end' });
  expect(game).toMatchObject({ phase: 'raid' });
  const grown = game;
  const news = [];
  while (game?.phase === 'raid') {
    game = play(game, { type: 'raid' });
    news.push(...(game?.news ?? []));
  }
  return { grown, game, taken: news.filter(({ kind }) => kind === 'conquered') };
}

it('lets the Grey strike between rounds, but take no more than one zone at first', () => {
  const { grown, game, taken } = raidOf([
    [0, 1],
    [null, 60],
    [0, 1],
  ]);
  // An army this large cannot be fed, so it grows no more.
  expect(grown && zoneOf(grown, idAt(1))?.fit).toBe(60);
  expect(taken).toMatchObject([{ player: null, victim: 0 }]);
  expect(game).toMatchObject({ phase: 'levy', turn: 1, war: { round: 2 } });
});

it('sends the Grey against whoever is ahead, even past better land of someone else', () => {
  const start = war([
    [0, 1],
    [null, 60],
    [1, 1],
    [1, 1],
    [1, 1],
    [1, 1],
  ]);
  Object.assign(zoneOf(start, idAt(0)) ?? {}, { worth: 3 });
  Object.assign(start.war ?? {}, { order: [1, 0] });
  const raiding = play(start, { type: 'end' });
  const news = raiding && play(raiding, { type: 'raid' })?.news;
  expect(news).toContainEqual(expect.objectContaining({ kind: 'struck', victim: 1 }));
});

it('lets the Grey grow, and keeps them at home while they are too weak', () => {
  const { grown, taken } = raidOf([
    [0, 9],
    [null, 2],
    [0, 9],
  ]);
  expect(grown && zoneOf(grown, idAt(1))?.fit).toBe(3);
  expect(taken).toEqual([]);
});

it('lets the Grey take three zones a round at most, however late it is', () => {
  const start = war([
    [0, 1],
    [null, 90],
    [0, 1],
    [null, 90],
    [0, 1],
    [1, 1],
  ]);
  Object.assign(start.war ?? {}, { order: [1, 0], round: 40 });
  let game = play(start, { type: 'end' });
  let taken = 0;
  while (game?.phase === 'raid') {
    game = play(game, { type: 'raid' });
    taken += game?.news.filter(({ kind }) => kind === 'conquered').length ?? 0;
  }
  expect(taken).toBe(GREY.mostRaids);
});

it('lets the Grey dig in when they hold little: they raise more, and dare less', () => {
  // Nine zones in a row, the first of them the Grey's, and the third too if they hold more.
  const tiles = Array.from({ length: 9 }, (_, q) => row.slice(0, 2).map((tile) => ({ ...tile, q })))
    .flat()
    .map((tile) => {
      const land: Land = tile.q % 2 === 0 ? 'farm' : 'pasture';
      return { ...tile, lands: Array.from({ length: 6 }, () => land) };
    });
  const grown = (held: readonly number[]) => {
    const game = war([], { tiles });
    const zones = Array.from({ length: 9 }, (_, index): Zone => {
      const isGrey = held.includes(index);
      const owner = isGrey ? null : index % 2;
      const fit = isGrey ? 2 : 9;
      return { region: idAt(index), owner, fit, hurt: 0, stamina: WAR.stamina, worth: 1, works: 0 };
    });
    Object.assign(game.war ?? {}, { zones, order: [1, 0] });
    const next = play(game, { type: 'end' });
    return next && zoneOf(next, idAt(0))?.fit;
  };
  expect(grown([0])).toBe(2 + GREY.wary.growth);
  expect(grown([0, 2, 4])).toBe(2 + GREY.bold.growth);
  expect(GREY.wary.growth).toBeGreaterThan(GREY.bold.growth);
  expect(GREY.wary.daring).toBeGreaterThan(GREY.bold.daring);
});

it('lets the Grey win if they take the last zone of the last player', () => {
  const { game } = raidOf([
    [0, 1],
    [null, 90],
    [null, 90],
    [null, 90],
    [null, 90],
    [null, 90],
  ]);
  expect(game).toMatchObject({ phase: 'over', outcome: { reason: 'grey', winner: null } });
});

it('is not won while the Grey hold any land', () => {
  const before = war([
    [0, 60],
    [1, 1],
    [0, 1],
    [0, 1],
    [null, 1],
    [0, 60],
  ]);
  Object.assign(before.war ?? {}, { round: 5, order: [0, 1] });
  let game = play(before, strike(0, 1));
  game = game && play(game, { type: 'occupy', count: 1 });
  expect(game).toMatchObject({ phase: 'attack', outcome: null });
  game = game && play(game, strike(5, 4));
  // They are gone for good, for there is nobody else to come back for.
  game = game && play(game, { type: 'occupy', count: 1 });
  expect(game).toMatchObject({ phase: 'over', outcome: { reason: 'conquest', winner: 0 } });
  expect(game?.tiles).toHaveLength(row.length);
});

/** The first player takes the last zone of the Grey, and ends their turn. */
function beatGrey(theirs: number) {
  const before = war([
    [0, 60],
    [null, 1],
    [1, theirs],
    [1, 1],
    [1, 1],
    [1, 1],
  ]);
  Object.assign(before.war ?? {}, { order: [0, 1], reserves: [0, 0] });
  let game = play(before, strike(0, 1));
  game = game && play(game, { type: 'occupy', count: 9 });
  expect(game?.tiles).toHaveLength(row.length);
  game = game && play(game, { type: 'end' });
  if (!game?.war) throw new Error('The Grey were not beaten');
  return { game, war: game.war };
}

it('brings the Grey back on new land when the turn that beat them ends', () => {
  const { game, war } = beatGrey(8);
  expect(game).toMatchObject({ phase: 'levy', turn: 1 });
  expect(game.tiles.slice(row.length).map(({ lands }) => [...new Set(lands)])).toEqual([
    ['forest'],
    ['quarry'],
  ]);
  const back = heldBy(war, null);
  expect(back.map(({ region }) => region)).toEqual([12, 13].map((tile) => areaOf(tile, 0)));
  expect(boardOf(game.tiles).provinces).toHaveLength(war.zones.length);
  // No stronger than the best of the weakest player, whose turn has not begun.
  expect(back.map(soldiers)).toEqual([8, 8]);
  // Ships go where they went before.
  expect(channelsOf(game.tiles)).toEqual(channelsOf(row));
  expect(back.every(({ region }) => waysFrom(game, region).land.length > 0)).toBe(true);
});

it('never brings back fewer than five, and lets them rest for a round', () => {
  const { game, war } = beatGrey(1);
  expect(heldBy(war, null).map(soldiers)).toEqual([5, 5]);
  const count = war.levy;
  const placed = play(game, { type: 'levy', region: idAt(2), count });
  expect(placed && play(placed, { type: 'end' })).toMatchObject({
    phase: 'levy',
    turn: 0,
    war: { round: 2, grey: 'here' },
  });
});

it('finds landings apart from land of the same kind, and none where a channel ends', () => {
  const [forests, quarries] = [landingsFor(row, 'forest'), landingsFor(row, 'quarry')];
  expect(forests).toEqual(quarries);
  // The one channel runs along the first row, from its first tile to its last.
  const ends = [
    { q: -1, r: 0 },
    { q: 6, r: 0 },
  ];
  for (const end of ends) expect(forests).not.toContainEqual(end);
  expect(forests.length).toBeGreaterThan(0);
  const [place] = forests;
  if (!place) return;
  const wood = Array.from({ length: 6 }, (): Land => 'forest');
  const grown = [...row, { ...place, lands: wood, temple: null, number: null, isOutpost: true }];
  const beside = new Set(SIDES.map((side) => hexKey(neighbour(place, side))));
  expect(landingsFor(grown, 'forest').some((each) => beside.has(hexKey(each)))).toBe(false);
  expect(landingsFor(grown, 'quarry').some((each) => beside.has(hexKey(each)))).toBe(true);
});

/** Several players late enough for truces. Of three, only the first is a person. */
function trio(zones: [owner: number | null, fit: number][], bots = [false, true, true]) {
  const game = war(zones);
  const [first] = game.players;
  if (first) {
    game.players = bots.map((bot, index) => ({ ...first, bot, patron: PATRONS[index] ?? 'pan' }));
  }
  const order = [...bots.keys()];
  const reserves = order.map(() => 0);
  if (game.war) Object.assign(game.war, { round: WAR.truceFrom, order, reserves });
  return game;
}
const EVEN: [number, number][] = [
  [0, 5],
  [1, 5],
  [2, 5],
  [0, 5],
  [1, 5],
  [2, 5],
];

it('has a computer fight on, however little it has left', () => {
  const strong = Array.from({ length: 5 }, (): [number, number] => [1, 40]);
  const game = trio([[0, 1], ...strong], [true, true, true]);
  for (const zone of game.war?.zones.slice(1) ?? []) zone.worth = 9;
  if (game.war) game.war.levy = 3;
  game.phase = 'levy';
  expect(choose(game)).toEqual({ type: 'levy', region: idAt(0), count: 3 });
});

/** The second player takes the second of the two zones that the first one has. */
function corner() {
  const before = war([
    [0, 9],
    [0, 1],
    [1, 60],
    [1, 60],
    [1, 1],
    [1, 1],
  ]);
  Object.assign(before, { turn: 1 });
  Object.assign(zoneOf(before, idAt(0)) ?? {}, { stamina: 0 });
  Object.assign(before.war ?? {}, { order: [0, 1], reserves: [0, 0] });
  const taken = play(before, strike(2, 1));
  const game = taken && play(taken, { type: 'occupy', count: 1 });
  if (!game) throw new Error('The zone was not taken');
  return { news: taken.news, game };
}

it('does not tire whoever is left with one zone', () => {
  const { news, game } = corner();
  expect(news).toContainEqual({ kind: 'cornered', player: 0 });
  expect([0, 1, null].map((player) => isCornered(game, player))).toEqual([true, false, false]);
  expect(zoneOf(game, idAt(0))?.stamina).toBe(WAR.stamina);

  let next = play(game, { type: 'end' });
  next = next && play(next, { type: 'levy', region: idAt(0), count: next.war?.levy ?? 0 });
  // More attacks than anyone else has stamina for, on what is too strong to fall.
  for (let times = 0; times <= WAR.stamina; times++) {
    Object.assign((next && zoneOf(next, idAt(0))) ?? {}, { fit: 20 });
    Object.assign((next && zoneOf(next, idAt(1))) ?? {}, { fit: 200 });
    next = next && play(next, strike(0, 1));
  }
  expect(next && zoneOf(next, idAt(0))).toMatchObject({ owner: 0, stamina: WAR.stamina });
});

it('lets them tire again once they begin a turn with enough zones', () => {
  const holding = (count: number) => {
    // One zone more than that, which the other player keeps.
    const tiles = Array.from({ length: count + 1 }, (_, q) =>
      row.slice(0, 2).map((tile) => {
        const land: Land = q % 2 === 0 ? 'farm' : 'pasture';
        return { ...tile, q, lands: Array.from({ length: 6 }, () => land) };
      }),
    ).flat();
    const game = war([], { tiles });
    const zones = Array.from({ length: count + 1 }, (_, index): Zone => {
      const owner = index < count ? 0 : 1;
      return {
        region: idAt(index),
        owner,
        fit: 5,
        hurt: 0,
        stamina: WAR.stamina,
        worth: 1,
        works: 0,
      };
    });
    Object.assign(game, { turn: 1 });
    Object.assign(game.war ?? {}, { zones, order: [1, 0], cornered: [0] });
    const next = play(game, { type: 'end' });
    expect(next?.turn).toBe(0);
    return next && isCornered(next, 0);
  };
  expect(holding(WAR.cornered)).toBe(true);
  expect(holding(WAR.cornered + 1)).toBe(false);
});

it('raises at least five, and what land raises once more after every ten rounds', () => {
  const lone = war([[0, 1]]);
  expect(levyOf(lone, 0)).toBe(5);
  const forest = Array.from({ length: 30 }, (_, index): Tile => {
    const lands = Array.from({ length: 6 }, (): Land => 'forest');
    return { q: index % 6, r: Math.floor(index / 6), lands, temple: null, number: 5 };
  });
  const rich = war([[0, 9]], { tiles: forest });
  const inRound = (round: number) => {
    Object.assign(rich.war ?? {}, { round });
    return levyOf(rich, 0);
  };
  expect([1, 10, 11, 20, 21].map(inRound)).toEqual([10, 10, 20, 20, 30]);
  expect(inRound(1)).toBeGreaterThan(WAR.leastLevy);
});

/** The first player holds the first so many zones, and has the favor of Hera. */
function withHera(count: number) {
  const zones = ROW.map((_, index): [number, number] => [index < count ? 0 : 1, 9]);
  const game = war(zones);
  const [first] = game.players;
  if (first) first.favors = ['hera'];
  return game;
}
const askHera = (game: Game, ...zones: number[]) =>
  play(game, { type: 'invoke', god: 'hera', regions: zones.map(idAt) });

it('protects three zones at once with Hera, and neither fewer nor one of them twice', () => {
  const game = withHera(4);
  expect(askHera(game, 0, 1)).toBeNull();
  expect(askHera(game, 0, 1, 1)).toBeNull();
  expect(askHera(game, 0, 1, 2, 3)).toBeNull();
  expect(askHera(game, 0, 1, 5)).toBeNull();
  const after = askHera(game, 0, 1, 3);
  if (!after) throw new Error('Hera refused');
  expect(after.players[0]?.favors).toEqual([]);
  // The last zone of the row borders the fifth by land, and the first by sea.
  const theirs = { ...after, turn: 1 };
  expect(targets(theirs, idAt(5))).toEqual([]);
  expect(targets(theirs, idAt(4))).toEqual([]);
  expect(targets({ ...game, turn: 1 }, idAt(4))).toEqual([idAt(3)]);
});

it.each([1, 2])('protects all of them for whoever has only %i', (count) => {
  const game = withHera(count);
  const all = Array.from({ length: count }, (_, index) => index);
  expect(askHera(game, ...all)?.war?.blessings).toHaveLength(count);
  expect(askHera(game)).toBeNull();
});

it('keeps two players from attacking each other until three more turns of whoever asked', () => {
  let game: Game | null = play(trio(EVEN), { type: 'truce', with: 1 });
  expect(game?.news).toContainEqual({ kind: 'truce', player: 0, other: 1 });
  expect(game && targets(game, idAt(0))).toEqual([idAt(5)]);
  expect(game && targets(game, idAt(1))).toEqual([idAt(2)]);

  const ends: number[] = [];
  for (let turn = 0; game && turn < 12; turn++) {
    if (game.phase === 'levy') {
      const [zone] = game.war ? heldBy(game.war, game.turn) : [];
      const count = game.war?.levy ?? 0;
      game = play(game, { type: 'levy', region: zone?.region ?? -1, count });
    }
    const round = game?.war?.round;
    game = game && play(game, { type: 'end' });
    if (game?.news.some(({ kind }) => kind === 'truceOver')) ends.push(round ?? 0);
  }
  // This turn, and then three more.
  expect(ends).toEqual([WAR.truceFrom + WAR.truce]);
  expect(game && targets(game, idAt(0))).toContain(idAt(1));
});

it('allows one truce each among three, and none between computers', () => {
  const game = play(trio(EVEN), { type: 'truce', with: 1 });
  expect(game && canTruce(game, 0, 2)).toBe(false);
  expect(game && canTruce(game, 2, 1)).toBe(false);
  expect(canTruce(trio(EVEN), 1, 2)).toBe(false);
  expect(canTruce(trio(EVEN), 0, 0)).toBe(false);
  expect(canTruce(trio(EVEN, [false, false, true]), 1, 2)).toBe(true);
});

it('allows each player one truce at a time, so others can answer with their own', () => {
  const people = [false, false, false, false, false];
  const zones = people.map((_, player): [number, number] => [player, 5]);
  const game = play(trio([...zones, [0, 5]], people), { type: 'truce', with: 1 });
  expect(game && [1, 2, 3, 4].some((other) => canTruce(game, 0, other))).toBe(false);
  expect(game && [2, 3, 4].some((other) => canTruce(game, other, 1))).toBe(false);
  expect(game && canTruce(game, 2, 3)).toBe(true);
});

it('allows no truce in the first rounds', () => {
  const game = trio(EVEN);
  const inRound = (round: number) => {
    Object.assign(game.war ?? {}, { round });
    return canTruce(game, 0, 1);
  };
  expect([1, WAR.truceFrom - 1, WAR.truceFrom].map(inRound)).toEqual([false, false, true]);
});

it('gives every zone its strength back each turn, and heals more beside a town', () => {
  const rested = (towns: Game['towns']) => {
    const game = war(
      [
        [1, 5],
        [0, 5],
      ],
      { towns },
    );
    Object.assign(zoneOf(game, idAt(1)) ?? {}, { fit: 1, hurt: 4, stamina: 0 });
    Object.assign(game, { turn: 1 });
    Object.assign(game.war ?? {}, { order: [1, 0] });
    const next = play(game, { type: 'end' });
    return next && zoneOf(next, idAt(1));
  };
  expect(rested({})).toMatchObject({ fit: 2, hurt: 3, stamina: WAR.stamina });
  const corner = cornerKey({ q: 1, r: 0 }, 0);
  const beside = rested({ [corner]: { player: 0, city: false } });
  expect(beside).toMatchObject({ fit: 5, hurt: 0, stamina: WAR.stamina });
});

it('knows the odds of armies far too large to count out', () => {
  const odds = (ours: number, theirs: number) =>
    chanceToBeat({ dice: ours, bonus: 0 }, { dice: theirs, bonus: 0 });
  // The same on both sides of where counting ends.
  expect(odds(201, 195)).toBeCloseTo(odds(200, 194), 2);
  expect(odds(195, 201)).toBeCloseTo(odds(194, 200), 2);
  expect(odds(9000, 9000)).toBeCloseTo(0.5, 2);
  expect(odds(9000, 3)).toBeCloseTo(1, 5);
});

it('keeps gods from harming whoever there is a truce with', () => {
  const game = play(trio(EVEN), { type: 'truce', with: 1 });
  expect(blessable(trio(EVEN), 'zeus')).toEqual([idAt(1), idAt(2), idAt(4), idAt(5)]);
  expect(game && blessable(game, 'zeus')).toEqual([idAt(2), idAt(5)]);
});

it('allows no truce once two players are left, and ends one that there was', () => {
  const [one, other, third] = [0, 1, 2];
  expect(canTruce(war([[0, 5]]), one, other)).toBe(false);
  const start = trio([
    [0, 60],
    [2, 1],
    [1, 5],
    [1, 5],
    [1, 5],
    [1, 5],
  ]);
  let game = play(start, { type: 'truce', with: other });
  game = game && play(game, strike(0, 1));
  game = game && play(game, { type: 'occupy', count: 9 });
  expect(game?.war && heldBy(game.war, third)).toEqual([]);
  game = game && play(game, { type: 'end' });
  expect(game?.news).toContainEqual({ kind: 'truceOver', player: one, other });
  expect(game?.war?.truces).toEqual([]);
});

it('lets a computer agree only while another computer towers over it', () => {
  expect(wantsTruce(trio(EVEN), 1, 0)).toBe(false);
  const looming = (fit: number, bots?: boolean[]) =>
    trio(
      [
        [0, 5],
        [1, 5],
        [2, fit],
        [0, 5],
        [1, 5],
        [2, 1],
      ],
      bots,
    );
  expect(wantsTruce(looming(19), 1, 0)).toBe(false);
  expect(wantsTruce(looming(20), 1, 0)).toBe(true);
  // A person that large is no reason.
  expect(wantsTruce(looming(20, [false, true, false]), 1, 0)).toBe(false);
  expect(truceToOffer({ ...looming(20), turn: 1 })).toEqual({ type: 'truce', with: 0 });
  expect(truceToOffer({ ...trio(EVEN), turn: 1 })).toBeNull();
});

it('fortifies a zone on each turn of its owner, and starts anew once it is taken', () => {
  const works = (game: Game, index: number) => zoneOf(game, idAt(index))?.works;
  let game = war([
    [0, 40],
    [1, 1],
    [null, 60],
  ]);
  const round = () => {
    // Everyone places their soldiers far from the first zones, and does nothing else.
    const turns = game.war?.round;
    for (let step = 0; step < 50 && game.war?.round === turns; step++) {
      const { phase, turn } = game;
      const zone = game.war?.zones.findLast(({ owner }) => owner === turn);
      const action: Action | null =
        phase === 'levy'
          ? { type: 'levy', region: zone?.region ?? 0, count: game.war?.levy ?? 0 }
          : phase === 'raid'
            ? choose(game)
            : { type: 'end' };
      const next = action && play(game, action);
      if (!next) throw new Error(`Stuck in ${phase}`);
      game = next;
    }
  };
  const seen = [1, 2, 3, 4].map(() => {
    round();
    return works(game, 0);
  });
  expect(seen.at(-1)).toBe(MOST_WORKS);
  expect(seen).toEqual([...seen].sort());

  const ready = war([
    [0, 40],
    [1, 1],
  ]);
  for (const zone of ready.war?.zones ?? []) zone.works = MOST_WORKS;
  const taken = play(ready, strike(0, 1));
  expect(taken && works(taken, 1)).toBe(0);
  expect(taken && works(taken, 0)).toBe(MOST_WORKS);
});
