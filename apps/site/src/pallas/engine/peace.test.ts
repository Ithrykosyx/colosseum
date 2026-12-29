import { expect, it } from 'vitest';
import { areaOf, boardOf, edgesAt, lastLaid } from '@/pallas/engine/board';
import { proposal } from '@/pallas/engine/bot';
import { newGame, play } from '@/pallas/engine/game';
import { cornerKey, edgeKey, neighbour, SIDES } from '@/pallas/engine/hex';
import {
  claims,
  harvestOf,
  hoplitesOf,
  isIdleRoad,
  lakesAfter,
  outlookOf,
  rateOf,
  roadsFrom,
  roadSites,
  settleSites,
  sitesFor,
  spotsOf,
  townSites,
} from '@/pallas/engine/peace';
import {
  EMPTY_HAND,
  MOST_DRILL,
  mustered,
  PATRONS,
  POINTS,
  LIMITS,
  PRICES,
  recruitPrice,
  type Action,
  type Game,
  type Hand,
} from '@/pallas/engine/state';
import { numberFor, type Land, type Tile } from '@/pallas/engine/tiles';

const [f, q, p, a] = ['forest', 'quarry', 'pasture', 'farm'] as const;
const MIDDLE = { q: 0, r: 0 };

function game(players = 2): Game {
  const start = newGame({
    players: Array.from({ length: players }, (_, index) => ({
      patron: PATRONS[index] ?? 'pan',
      bot: false,
    })),
    length: 'short',
    // Any division of a tile is allowed there, which these tests make use of.
    mode: 'chaos',
    seed: 3,
  });
  // Dice of its own, whatever land was dealt.
  return { ...start, seed: 2632995013 };
}
const tile = (side: number | null, number: number | null, ...lands: Land[]): Tile => ({
  ...(side === null ? MIDDLE : neighbour(MIDDLE, side)),
  lands,
  temple: null,
  number,
});
const must = (from: Game, action: Action): Game => {
  const next = play(from, action);
  if (!next) throw new Error(`Not allowed: ${JSON.stringify(action)}`);
  return next;
};
/** One forest over two tiles, whose second tile has yet to be laid by the first player. */
function beforeClosing(hoplites: Game['hoplites']): Game {
  return {
    ...game(),
    tiles: [tile(null, 5, f, p, p, p, p, p)],
    drawn: { lands: [p, p, p, f, p, p], temple: null },
    hoplites,
    phase: 'explore',
  };
}
const CLOSE: Action = { type: 'lay', place: neighbour(MIDDLE, 0), turn: 0 };
const standing = (player: number) => ({ player, area: areaOf(0, 0), priest: false });

it('keeps two towns apart by at least two edges', () => {
  const start = game();
  const [corner = ''] = settleSites(start);
  const [edge = ''] = edgesAt(corner).filter((each) => boardOf(start.tiles).beside(each).length);
  const next = must(start, { type: 'settle', corner, edge });
  expect(next.turn).toBe(1);
  expect(settleSites(next)).not.toContain(corner);
  expect(play(next, { type: 'settle', corner, edge })).toBeNull();
  expect(townSites({ ...next, turn: 0 }, 0)).toEqual([]);
});

it('pays towns for each area they touch, cities double, and roads once a tile', () => {
  const corner = cornerKey(MIDDLE, 1);
  const settled: Game = {
    ...game(),
    tiles: [tile(null, 5, f, p, p, p, p, p)],
    towns: { [corner]: { player: 0, city: false } },
    roads: Object.fromEntries(edgesAt(corner).map((edge) => [edge, 1])),
  };
  expect(harvestOf(settled, 5)).toEqual([
    { ...EMPTY_HAND, wood: 1, wool: 1 },
    { ...EMPTY_HAND, gold: 1 },
  ]);
  expect(harvestOf(settled, 6)).toEqual([EMPTY_HAND, EMPTY_HAND]);
  const city = { ...settled, towns: { [corner]: { player: 0, city: true } } };
  expect(harvestOf(city, 5)[0]).toEqual({ ...EMPTY_HAND, wood: 2, wool: 2 });
});

it('pays for a closed forest, and sends the hoplite home', () => {
  const closed = must(must(beforeClosing([standing(1)]), CLOSE), { type: 'claim', side: null });
  expect(closed.players.map(({ score }) => score)).toEqual([0, 2 * POINTS.walledTile]);
  expect(closed.hoplites).toEqual([]);
  expect(closed.deeds.map(({ shares }) => shares)).toEqual([[0, 1]]);
});

it('pays nobody for a tie, but remembers everyone who shared it', () => {
  const closed = must(must(beforeClosing([standing(0), standing(1)]), CLOSE), {
    type: 'claim',
    side: null,
  });
  expect(closed.players.map(({ score }) => score)).toEqual([0, 0]);
  expect(closed.deeds.map(({ shares }) => shares)).toEqual([[1, 1]]);
  // Both led it, so both buy with its wood at the better rate.
  expect([0, 1].map((player) => rateOf(closed, player, 'wood'))).toEqual([2, 2]);
  expect(rateOf(closed, 0, 'wool')).toBe(3);
});

it('does not let a second hoplite into land that is already claimed', () => {
  const laid = must(beforeClosing([standing(1)]), CLOSE);
  expect(play(laid, { type: 'claim', side: 3 })).toBeNull();
  expect(play(laid, { type: 'claim', side: 0 })).not.toBeNull();
});

/** A tile with a third of pasture, about to be laid with lakes across from some of its sides. */
function besideLakes(lakes: readonly number[]): Game {
  return {
    ...game(),
    tiles: [tile(2, 5, a, a, a, a, a, a), ...lakes.map((side) => tile(side, null))],
    drawn: { lands: [p, p, a, a, a, a], temple: null },
    phase: 'explore',
  };
}
const FILL: Action = { type: 'lay', place: MIDDLE, turn: 0 };

it('does not let land be claimed that a single tile began and closed at once', () => {
  const laid = must(besideLakes([0, 1]), FILL);
  expect(boardOf(laid.tiles).region(areaOf(3, 0))).toMatchObject({ open: 0, tiles: [3] });
  expect(play(laid, { type: 'claim', side: 0 })).toBeNull();
  expect(play(laid, { type: 'claim', side: 1 })).toBeNull();
  // The farm beside it is still open.
  expect(play(laid, { type: 'claim', side: 2 })).not.toBeNull();
});

it('lets land on a single tile be claimed while it is open, and larger land as it closes', () => {
  expect(play(must(besideLakes([0]), FILL), { type: 'claim', side: 0 })).not.toBeNull();
  const closed = must(must(beforeClosing([]), CLOSE), { type: 'claim', side: 3 });
  expect(closed.deeds.map(({ shares }) => shares)).toEqual([[1, 0]]);
});

it('gives a priest the points and the favor once the temple is surrounded', () => {
  const open = (side: number | null) => tile(side, 5, p, p, p, p, p, p);
  const before: Game = {
    ...game(),
    tiles: [{ ...open(null), temple: 'hera' }, ...SIDES.slice(0, 5).map(open)],
    drawn: { lands: [p, p, p, p, p, p], temple: null },
    hoplites: [{ player: 1, area: 0, priest: true }],
    phase: 'explore',
  };
  const laid = must(before, { type: 'lay', place: neighbour(MIDDLE, 5), turn: 0 });
  const after = must(laid, { type: 'claim', side: null });
  expect(after.players[1]).toMatchObject({ score: POINTS.temple, favors: ['hera'] });
});

it('builds only what can be paid for', () => {
  const start = game();
  const [corner = ''] = settleSites(start);
  const ready: Game = {
    ...start,
    towns: { [corner]: { player: 0, city: false } },
    phase: 'build',
  };
  expect(sitesFor(ready, 0, 'city')).toEqual([]);
  const rich = structuredClone(ready);
  Object.assign(rich.players[0] ?? {}, { hand: PRICES.city });
  const built = must(rich, { type: 'city', corner });
  expect(built.players[0]).toMatchObject({ hand: EMPTY_HAND, score: POINTS.city });
  expect(built.towns[corner]?.city).toBe(true);
});

it('trades only what both have', () => {
  const ready: Game = { ...game(), mode: 'standard', phase: 'build', turns: 2 };
  const give = { ...EMPTY_HAND, wood: 1 };
  expect(
    play(ready, { type: 'barter', with: 1, give, get: { ...EMPTY_HAND, stone: 9 } }),
  ).toBeNull();
  expect(play(ready, { type: 'barter', with: 0, give, get: give })).toBeNull();
  const traded = must(ready, { type: 'barter', with: 1, give, get: { ...EMPTY_HAND, stone: 1 } });
  expect(traded.players.map(({ hand }) => [hand.wood, hand.stone])).toEqual([
    [1, 3],
    [3, 1],
  ]);
});

it('lets the same offer be made to a player only once a turn', () => {
  const ready: Game = { ...game(3), mode: 'standard', phase: 'last', turns: 3 };
  for (const player of ready.players) player.hand = { ...EMPTY_HAND, food: 3, wool: 3 };
  const [food, wool] = [
    { ...EMPTY_HAND, food: 1 },
    { ...EMPTY_HAND, wool: 1 },
  ];
  const deal = { with: 1, give: food, get: wool };
  for (const type of ['refuse', 'barter'] as const) {
    const asked = must(ready, { type, ...deal });
    expect(play(asked, { type: 'barter', ...deal })).toBeNull();
    expect(play(asked, { type: 'refuse', ...deal })).toBeNull();
    // Anything else is another offer, and so is the same one to someone else.
    must(asked, { type: 'barter', ...deal, get: { ...EMPTY_HAND, wool: 2 } });
    must(asked, { type: 'barter', ...deal, with: 2 });

    // The other player may offer it the other way around, and next time it can be offered again.
    const theirs = must(asked, { type: 'end' });
    must(theirs, { type: 'barter', with: 0, give: wool, get: food });
    must({ ...theirs, turn: 0 }, { type: 'barter', ...deal });
  }
  const refused = must(ready, { type: 'refuse', ...deal });
  expect(refused.players).toEqual(ready.players);
});

it('leaves only the market to trade with on chaos tiles', () => {
  const ready: Game = { ...rich({ stone: 4 }, { turns: 2 }), mode: 'chaos' };
  const [give, get] = [
    { ...EMPTY_HAND, stone: 1 },
    { ...EMPTY_HAND, wood: 1 },
  ];
  ready.players = ready.players.map((player, index) =>
    index === 0 ? { ...player, bot: true } : { ...player, bot: false, hand: get },
  );
  for (const phase of ['build', 'last'] as const) {
    for (const type of ['barter', 'refuse'] as const) {
      const deal = { type, with: 1, give, get };
      expect(play({ ...ready, phase }, deal)).toBeNull();
      expect(play({ ...ready, phase, mode: 'standard' }, deal)).not.toBeNull();
    }
    must({ ...ready, phase }, { type: 'exchange', give: 'stone', get: 'wood' });
  }
  // Nor does a computer player ask for anything.
  expect(proposal({ ...ready, mode: 'standard' })).not.toBeNull();
  expect(proposal(ready)).toBeNull();
});

it('pays land with a two for a twelve, and the other way around', () => {
  const corner = cornerKey(MIDDLE, 1);
  const on = (number: number): Game => ({
    ...game(),
    tiles: [tile(null, number, f, p, p, p, p, p)],
    towns: { [corner]: { player: 0, city: false } },
  });
  for (const [number, rolled] of [
    [2, 12],
    [12, 2],
    [2, 2],
  ] as const) {
    expect(harvestOf(on(number), rolled)[0]).toEqual({ ...EMPTY_HAND, wood: 1, wool: 1 });
  }
  expect(harvestOf(on(2), 11)[0]).toEqual(EMPTY_HAND);
});

it('gives everyone a gold on a seven, and takes nothing', () => {
  const gold = { ...EMPTY_HAND, gold: 1 };
  expect(harvestOf(game(), 7)).toEqual([gold, gold]);
});

it('pays whoever closed a region each time its own number is rolled', () => {
  const alone = must(must(beforeClosing([standing(1)]), CLOSE), { type: 'claim', side: null });
  const [deed] = alone.deeds;
  expect(alone.news.find(({ kind }) => kind === 'held')).toMatchObject({ number: deed?.number });
  // Away from any tile's number, so that only the region itself pays.
  const later = { ...alone, deeds: alone.deeds.map((each) => ({ ...each, number: 9 })) };
  expect(harvestOf(later, 9)).toEqual([EMPTY_HAND, { ...EMPTY_HAND, wood: 1 }]);

  const shared = must(must(beforeClosing([standing(0), standing(1)]), CLOSE), {
    type: 'claim',
    side: null,
  });
  const both = { ...shared, deeds: shared.deeds.map((each) => ({ ...each, number: 9 })) };
  expect(harvestOf(both, 9).map((hand) => hand.wood)).toEqual([1, 1]);
});

it('never gives closed land a seven, but lets a coin make it an eight or a six', () => {
  const held = Array.from({ length: 300 }, (_, seed) => {
    const before = { ...beforeClosing([standing(1)]), seed };
    const after = must(must(before, CLOSE), { type: 'claim', side: null });
    const news = after.news.find((each) => each.kind === 'held');
    if (!news) throw new Error('Nothing was closed');
    return { ...news, landed: numberFor(2, news.dice[0] + news.dice[1]) };
  });
  const flipped = held.filter(({ coin }) => coin !== null);
  expect(new Set(flipped.map(({ coin, number }) => `${coin} ${number}`))).toEqual(
    new Set(['heads 8', 'tails 6']),
  );
  expect(held.every(({ coin, landed }) => (coin !== null) === (landed === 7))).toBe(true);
  expect(held.every(({ coin, landed, number }) => coin !== null || number === landed)).toBe(true);
});

it('closes fields too: the hoplite comes home, and they still pay when the peace ends', () => {
  const farm = Array.from({ length: 6 }, (): Land => 'farm');
  const before: Game = {
    ...game(),
    // A pasture in the middle, beside a forest that is closed. A farm meets pasture everywhere.
    tiles: [
      tile(null, 5, f, p, p, p, p, p),
      tile(0, 5, p, p, p, f, p, p),
      ...SIDES.slice(1, 5).map((side) =>
        tile(side, 5, ...SIDES.map((each) => (each === (side + 3) % 6 ? a : p))),
      ),
    ],
    drawn: { lands: farm, temple: null },
    deck: [],
    hoplites: [{ player: 1, area: areaOf(0, 1), priest: false }],
    phase: 'explore',
  };
  const laid = must(before, { type: 'lay', place: neighbour(MIDDLE, 5), turn: 0 });
  const after = must(laid, { type: 'claim', side: null });
  expect(after.hoplites).toEqual([]);
  expect(after.deeds).toMatchObject([{ region: areaOf(0, 1), shares: [0, 1] }]);
  expect(after.players[1]?.score).toBe(0);
  // Each of them has one more turn first.
  const judged = must(must(after, { type: 'end' }), { type: 'end' });
  expect(judged).toMatchObject({ phase: 'verdict' });
  expect(judged.players[1]?.score).toBe(POINTS.openField);
});

const all = (land: Land) => ({ lands: Array.from({ length: 6 }, () => land), temple: null });

it('puts a tile that fits nowhere back under the pile, and draws the next', () => {
  const before: Game = {
    ...game(),
    tiles: [tile(null, 5, f, f, f, f, f, f)],
    // The last of them is on top.
    deck: [all(q), all(f), all(a), all(p)],
    phase: 'draw',
  };
  const drawn = must(before, { type: 'draw' });
  expect(drawn.drawn).toEqual(all(f));
  expect(drawn.deck).toEqual([all(a), all(p), all(q)]);
  expect(spotsOf(drawn)).toHaveLength(6);
  // One that fits somewhere can go nowhere else.
  const half: Game = { ...before, tiles: [tile(null, 5, f, f, f, f, f, p)], drawn: all(p) };
  expect(spotsOf(half)).toMatchObject([{ place: neighbour(MIDDLE, 5) }]);
  const wrong: Action = { type: 'lay', place: neighbour(MIDDLE, 0), turn: 0 };
  expect(play({ ...half, phase: 'explore' }, wrong)).toBeNull();
});

it('ends the laying when nothing left in the pile fits anywhere', () => {
  const before: Game = {
    ...game(),
    tiles: [tile(null, 5, f, f, f, f, f, f)],
    deck: [all(p), all(a)],
    phase: 'draw',
  };
  const after = must(before, { type: 'draw' });
  expect(after).toMatchObject({ phase: 'build', drawn: null, deck: [] });
  expect(must(after, { type: 'end' }).phase).toBe('last');
});

it('floods a place that no tile in the game fits, though it is still open to the sea', () => {
  // The place in the middle then lies between a quarry and whatever the new tile has on side 3.
  const before = (land: Land): Game => ({
    ...game(),
    tiles: [tile(1, 5, q, q, q, q, q, q)],
    drawn: { lands: [p, p, q, land, p, p], temple: null },
    phase: 'explore',
  });
  const place = neighbour(MIDDLE, 0);
  expect(lakesAfter(before(p), place, 0)).toEqual([]);
  // No tile has a forest right beside a quarry.
  expect(lakesAfter(before(f), place, 0)).toEqual([MIDDLE]);
  const laid = must(before(f), { type: 'lay', place, turn: 0 });
  expect(laid.news).toContainEqual({ kind: 'flooded', place: MIDDLE });
  expect(boardOf(laid.tiles).region(areaOf(1, 3))).toMatchObject({ land: f, open: 0 });
});

it('floods a gap once nothing left in the pile fits it', () => {
  // Pastures all around the middle, but for the one that is about to be laid.
  const before = (left: Land): Game => ({
    ...game(),
    tiles: SIDES.slice(0, 5).map((side) => tile(side, 5, p, p, p, p, p, p)),
    drawn: all(p),
    deck: [all(left)],
    phase: 'explore',
  });
  const place = neighbour(MIDDLE, 5);
  const after = (left: Land) => must(before(left), { type: 'lay', place, turn: 0 });
  // It is known before the tile is laid, and there before anyone is asked to claim.
  expect(lakesAfter(before(f), place, 0)).toEqual([MIDDLE]);
  expect(after(f).phase).toBe('claim');
  expect(after(f).news).toContainEqual({ kind: 'flooded', place: MIDDLE });
  expect(after(f).tiles.at(-1)).toMatchObject({ ...MIDDLE, lands: [], number: null });
  expect(lakesAfter(before('farm'), place, 0)).toEqual([]);
  expect(after('farm').tiles).toHaveLength(6);
});

it('offers no land that a new lake closes at once', () => {
  // One side of the tile faces the gap, and is a forest that nothing left in the pile meets.
  const lands: Land[] = [p, p, f, p, p, p];
  const before = (rest: Land): Game => ({
    ...game(),
    tiles: SIDES.slice(0, 5).map((side) => tile(side, 5, a, a, a, a, a, a)),
    drawn: { lands, temple: null },
    deck: [{ lands: [f, rest, rest, rest, rest, rest], temple: null }],
    phase: 'explore',
  });
  const isOffered = (rest: Land) => {
    const laid = must(before(rest), { type: 'lay', place: neighbour(MIDDLE, 5), turn: 0 });
    expect(laid.tiles[lastLaid(laid.tiles)]?.lands).toEqual(lands);
    return claims(laid).some((side) => typeof side === 'number' && lands[side] === f);
  };
  expect(isOffered(f)).toBe(false);
  expect(isOffered(a)).toBe(true);
});

it('tells whose land a tile would extend', () => {
  const before = (hoplites: Game['hoplites']): Game => ({
    ...game(),
    tiles: [tile(null, 5, f, p, p, p, p, p)],
    drawn: all(f),
    hoplites,
    phase: 'explore',
  });
  const beside = neighbour(MIDDLE, 0);
  expect(outlookOf(before([standing(0)]), beside, 0)).toMatchObject({ tone: 'mine' });
  expect(outlookOf(before([standing(1)]), beside, 0)).toMatchObject({ tone: 'theirs', leads: [1] });
  expect(outlookOf(before([]), beside, 0)).toMatchObject({ tone: 'nobody', leads: [] });
  // Beside the pasture, the forest that they hold is left as it is.
  const far = { ...before([standing(1)]), drawn: all(p) };
  expect(outlookOf(far, neighbour(MIDDLE, 3), 0)).toMatchObject({ tone: 'nobody' });
});

it('knows a road that would bring nothing', () => {
  const [here, there] = [cornerKey(MIDDLE, 0), cornerKey(MIDDLE, 3)];
  const next = edgeKey(MIDDLE, 1);
  const before: Game = {
    ...game(),
    tiles: [tile(null, 5, p, p, p, p, p, p)],
    towns: { [here]: { player: 0, city: false } },
    roads: { [edgeKey(MIDDLE, 0)]: 0 },
  };
  // There is room for a town two corners on, until someone else has one beside it.
  expect(isIdleRoad(before, 0, next)).toBe(false);
  const taken = { ...before, towns: { ...before.towns, [there]: { player: 1, city: false } } };
  expect(isIdleRoad(taken, 0, next)).toBe(true);
  // Another tile beside it pays, whoever lives there.
  const wider = { ...taken, tiles: [...taken.tiles, tile(1, 6, p, p, p, p, p, p)] };
  expect(isIdleRoad(wider, 0, next)).toBe(false);
});

it('counts the roads that lead on from a town, up to someone else’s', () => {
  const start = cornerKey(MIDDLE, 0);
  const [first = '', second = '', third = ''] = [0, 1, 2].map((side) => edgeKey(MIDDLE, side));
  const at = (towns: Game['towns'], roads: Game['roads']) =>
    roadsFrom(
      { ...game(), towns: { [start]: { player: 0, city: false }, ...towns }, roads },
      start,
    );
  expect(at({}, {})).toBe(0);
  expect(at({}, { [first]: 0, [second]: 0, [third]: 0 })).toBe(3);
  expect(at({}, { [first]: 0, [second]: 1, [third]: 0 })).toBe(1);
  const rival = { [cornerKey(MIDDLE, 2)]: { player: 1, city: false } };
  expect(at(rival, { [first]: 0, [second]: 0, [third]: 0 })).toBe(2);
});

/** The first of two players has these goods, and it is their turn to build. */
function rich(hand: Partial<Hand>, change: Partial<Game> = {}): Game {
  const ready: Game = { ...game(), phase: 'build', turns: 2, ...change };
  Object.assign(ready.players[0] ?? {}, { hand: { ...EMPTY_HAND, ...hand } });
  return ready;
}

it('opens the market on the second turn', () => {
  const trade: Action = { type: 'exchange', give: 'wood', get: 'gold' };
  expect(play(rich({ wood: 3 }, { turns: 0 }), trade)).toBeNull();
  expect(must(rich({ wood: 3 }), trade).players[0]?.hand).toEqual({ ...EMPTY_HAND, gold: 1 });
});

it('sells three more hoplites for more each time, and for a little less to whoever plays late', () => {
  const plenty = { wood: 20, stone: 20, wool: 20, food: 20, gold: 20 };
  let now = rich(plenty);
  for (const price of [3, 5, 7]) {
    const before = now.players[0]?.hand.wood ?? 0;
    now = must(now, { type: 'recruit' });
    expect(now.players[0]?.hand.wood).toBe(before - price);
  }
  expect(hoplitesOf(now, 0)).toBe(10);
  Object.assign(now.players[0] ?? {}, { hand: plenty });
  expect(play(now, { type: 'recruit' })).toBeNull();
  expect(play(rich({ ...plenty, food: 2 }), { type: 'recruit' })).toBeNull();

  // Nobody after the sixth pays more than they do.
  const nine = game(9);
  expect(recruitPrice(nine, 8)).toEqual(recruitPrice(nine, 5));

  const six = game(6);
  const goods = PATRONS.slice(0, 6).map((_, seat) => recruitPrice(six, seat));
  expect(goods.map((price) => [price?.gold, price?.food, price?.wool])).toEqual([
    [3, 3, 3],
    [3, 3, 3],
    [2, 3, 3],
    [2, 3, 3],
    [2, 2, 3],
    [2, 2, 2],
  ]);
  expect(goods.every((price) => price?.wood === 3 && price.stone === 3)).toBe(true);
});

it('asks more for each road, town, city and soldier past the limit, but always sells one', () => {
  const plenty = { wood: 99, stone: 99, wool: 99, food: 99, gold: 99 };
  const far = Array.from({ length: 40 }, (_, index) => `${200 + index * 2},1`);
  const full = (towns: number, cities: number, roads = 1) => {
    const game = rich(plenty);
    const [home = ''] = settleSites(game);
    const [way = ''] = edgesAt(home).filter((each) => boardOf(game.tiles).beside(each).length);
    game.roads = Object.fromEntries([way, ...far].slice(0, roads).map((edge) => [edge, 0]));
    game.towns = Object.fromEntries(
      far
        .slice(0, towns + cities)
        .map((corner, index) => [corner, { player: 0, city: index < cities }]),
    );
    return { game, home, way };
  };
  const spent = (before: Game, action: Action) => {
    const hand = must(before, action).players[0]?.hand ?? EMPTY_HAND;
    return Object.values(hand).map((left) => 99 - left);
  };
  const times = (price: Hand, by: number) => Object.values(price).map((each) => each * by);

  for (const [roads, by] of [
    [LIMITS.road - 1, 1],
    [LIMITS.road, 2],
    [LIMITS.road + 1, 3],
  ] as const) {
    const { game } = full(0, 0, roads);
    const [edge = ''] = roadSites(game, 0);
    expect(spent(game, { type: 'road', edge })).toEqual(times(PRICES.road, by));
  }

  for (const [towns, by] of [
    [LIMITS.town - 1, 1],
    [LIMITS.town, 2],
    [LIMITS.town + 1, 3],
  ] as const) {
    const { game, home } = full(towns, 0);
    expect(spent(game, { type: 'town', corner: home })).toEqual(times(PRICES.town, by));
  }
  for (const [cities, by] of [
    [LIMITS.city - 1, 1],
    [LIMITS.city, 2],
  ] as const) {
    // The town to be raised comes right after the cities.
    const { game } = full(1, cities);
    const corner = far[cities] ?? '';
    expect(spent(game, { type: 'city', corner })).toEqual(times(PRICES.city, by));
  }
  const army = rich(plenty);
  const [who] = army.players;
  if (who) who.armed = Array.from({ length: LIMITS.arms + 1 }, () => 0);
  expect(spent(army, { type: 'arm' })).toEqual(times(PRICES.arms, 3));
  // A price that has gone up must be paid in full.
  if (who) who.hand = { ...EMPTY_HAND, wool: 2, food: 2, gold: 2 };
  expect(play(army, { type: 'arm' })).toBeNull();
});

it('trades by itself for a soldier in the last round, wood and stone first', () => {
  const goods = { wood: 6, stone: 3, wool: 4 };
  expect(play(rich(goods), { type: 'arm' })).toBeNull();
  const armed = must(rich(goods, { phase: 'last', deck: [] }), { type: 'arm' });
  expect(armed.players[0]?.armed).toEqual([0]);
  // Six of those nine were needed, and none of the wool but what a soldier wears.
  expect(armed.players[0]?.hand).toMatchObject({ wool: 3, food: 0, gold: 0 });
  expect(play(rich({ wood: 5 }, { phase: 'last', deck: [] }), { type: 'arm' })).toBeNull();
});

it('teaches soldiers more the higher their player rolls, up to a limit', () => {
  const learned = { low: 0, high: 0 };
  for (let seed = 1; seed <= 400; seed++) {
    const before = rich({}, { phase: 'roll', seed });
    for (const player of before.players) player.armed = [0, 0, 0, 0, MOST_DRILL];
    const { players, dice } = must(before, { type: 'roll' });
    const [first, second] = players.map(({ armed }) => armed);
    const count = first?.filter((each) => each === 1).length ?? 0;
    const number = (dice?.[0] ?? 0) + (dice?.[1] ?? 0);
    if (number === 12) expect(count).toBe(4);
    if (number === 5) learned.low += count;
    if (number === 9) learned.high += count;
    expect(first?.at(-1)).toBe(MOST_DRILL);
    expect(second).toEqual([0, 0, 0, 0, MOST_DRILL]);
  }
  expect(learned.high).toBeGreaterThan(learned.low);
});

it('counts a soldier who has learned everything as two', () => {
  expect(mustered([0, 0])).toBe(2);
  expect(mustered([MOST_DRILL, MOST_DRILL])).toBe(4);
});

it('lets a computer player ask a person for a good, but never another computer', () => {
  const table = (isPerson: boolean): Game => {
    const ready = rich({ stone: 4 }, { mode: 'standard', players: game(3).players, turns: 3 });
    const hand = { ...EMPTY_HAND, wood: 3 };
    ready.players = ready.players.map((player, index) =>
      index === 0 ? { ...player, bot: true } : { ...player, hand, bot: index === 1 || !isPerson },
    );
    return ready;
  };
  const wish = proposal(table(true));
  expect(wish).toMatchObject({ with: 2, get: { wood: 1 }, give: { stone: 1 } });
  expect(wish && play(table(true), wish)).not.toBeNull();
  expect(proposal(table(false))).toBeNull();
});
