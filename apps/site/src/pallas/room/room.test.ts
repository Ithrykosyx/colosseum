import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { choose } from '@/pallas/engine/bot';
import { play, replay } from '@/pallas/engine/game';
import { canTrade } from '@/pallas/engine/peace';
import { EMPTY_HAND, type Game } from '@/pallas/engine/state';
import { createGuest } from '@/pallas/room/guest';
import { createHost, emptySeat } from '@/pallas/room/host';
import {
  messageSchema,
  setupOf,
  type Message,
  type Proposal,
  type RoomGame,
} from '@/pallas/room/messages';
import type { RoomTable } from '@/pallas/room/table';
import { moverOf, turnOf } from '@/pallas/room/turns';
import { SILENCE_MS } from '@/rooms/messages';

const LOBBY: RoomGame = {
  seats: [emptySeat('nike', false), emptySeat('hades', true)],
  length: 'short',
  mode: 'standard',
  seed: null,
  actions: [],
};
const SEED = 3;
const tables = new Map<string, RoomTable>();
let kept: RoomGame = LOBBY;
/** Whose messages are lost, both ways. */
let unheard: string[] = [];

/** Messages travel as they do between browsers: as text, a moment later, and checked. */
const sender = (from: string) => (message: Message) => {
  if (unheard.includes(from)) return;
  const text = JSON.stringify(message);
  for (const id of tables.keys()) {
    if (id === from || unheard.includes(id)) continue;
    setTimeout(() => tables.get(id)?.receive(from, messageSchema.parse(JSON.parse(text))), 50);
  }
};
function sit(id: string, table: RoomTable) {
  tables.get(id)?.leave();
  tables.set(id, table);
  table.wake();
  return table;
}
const hostBy = (id: string, game: RoomGame) =>
  sit(id, createHost({ id, game, send: sender(id), keep: (next) => Boolean((kept = next)) }));
const join = (id: string) => sit(id, createGuest({ id, send: sender(id) }));
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

const seatsOf = (table: RoomTable) => table.get().room?.seats ?? [];
const playersOf = (table: RoomTable) => seatsOf(table).map(({ player, bot }) => player ?? bot);
function gameOf(table: RoomTable): Game {
  const { room, log } = table.get();
  if (!room || room.seed === null || !log) throw new Error('There is no game');
  return replay(setupOf(room, room.seed), log).game;
}
const turnIn = (game: Game, table: RoomTable, id: string) => turnOf(game, seatsOf(table), id);
/** Everyone's browsers play what a computer would, until it is as it should be. */
async function playUntil(host: RoomTable, isThere: (game: Game) => boolean) {
  let game = gameOf(host);
  for (let n = 0; n < 3000; n++) {
    if (isThere(game)) return game;
    const mover = moverOf(game, seatsOf(host));
    const id = [...tables.keys()].find((each) => turnIn(game, host, each) === mover);
    const table = tables.get(mover === null ? '' : (id ?? '')) ?? host;
    const action = choose(game);
    if (!action) break;
    const count = host.get().log?.length ?? 0;
    // A guest has to have seen what came before.
    if (table !== host) await pass(500);
    table.play([action]);
    if (table !== host) await pass(200);
    const next = host.get().log?.slice(count) ?? [];
    game = next.reduce((from, move) => play(from, move) ?? from, game);
  }
  throw new Error('It never got there');
}
async function begin() {
  const ada = hostBy('ada', LOBBY);
  const ben = join('ben');
  await pass(300);
  ada.host?.start();
  await pass(300);
  return { ada, ben };
}

beforeEach(() => {
  vi.useFakeTimers();
  // One and the same game every time, in which both have something to trade.
  vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
    if (array instanceof Uint32Array) array[0] = SEED;
    return array;
  });
  unheard = [];
});
afterEach(() => {
  for (const table of tables.values()) table.leave();
  tables.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('seats whoever joins: where someone is waited for, then beside the others', async () => {
  const [open, bot] = [emptySeat('pan', false), emptySeat('hades', true)];
  const ada = hostBy('ada', { ...LOBBY, seats: [emptySeat('nike', false), open, bot] });
  expect(playersOf(ada)).toEqual(['ada', false, true]);
  ada.host?.start();
  expect(ada.get().room?.seed).toBeNull();
  const ben = join('ben');
  await pass(200);
  join('cleo');
  await pass(200);
  expect(playersOf(ada)).toEqual(['ada', 'ben', true, 'cleo']);
  expect(seatsOf(ben)).toEqual(seatsOf(ada));
  ada.host?.start();
  await pass(200);
  expect(gameOf(ben)).toEqual(gameOf(ada));
});

it('gives up a computer’s seat when there is no other, and is full after that', async () => {
  const gods = ['nike', 'hades', 'pan', 'iris', 'tyche', 'hecate'] as const;
  const ada = hostBy('ada', {
    ...LOBBY,
    seats: gods.map((patron, at) => ({
      ...emptySeat(patron, at === 5),
      player: at > 0 && at < 5 ? `guest ${at}` : null,
    })),
  });
  join('ben');
  await pass(200);
  const cleo = join('cleo');
  await pass(200);
  expect(seatsOf(ada)[5]).toMatchObject({ player: 'ben', bot: false });
  expect(cleo.get().link).toBe('full');
});

it('lets each choose a god that nobody else goes by', async () => {
  const ada = hostBy('ada', LOBBY);
  const ben = join('ben');
  await pass(200);
  ben.choose('hades');
  await pass(200);
  const before = seatsOf(ada)[2]?.patron;
  expect(before).not.toBe('hades');
  ben.choose('tyche');
  await pass(200);
  expect(seatsOf(ada)[2]?.patron).toBe('tyche');
});

it('plays the same game everywhere, from the first town to the end of the peace', async () => {
  const { ada, ben } = await begin();
  await playUntil(ada, ({ phase }) => phase === 'verdict');
  await pass(200);
  expect(ben.get().log).toEqual(ada.get().log);
  expect(ben.get().epoch).toBe(0);
  expect(kept.actions).toEqual(ada.get().log);
});

it('gets a move through although it was lost at first, and shows it at once', async () => {
  const { ada, ben } = await begin();
  const game = await playUntil(
    ada,
    (each) => moverOf(each, seatsOf(ada)) === turnIn(each, ada, 'ben'),
  );
  await pass(200);
  const count = ada.get().log?.length ?? 0;
  const action = choose(game);
  if (!action) throw new Error('Nothing can be done');
  unheard = ['ben'];
  ben.play([action]);
  expect(ben.get().log).toHaveLength(count + 1);
  await pass(1000);
  expect(ada.get().log).toHaveLength(count);
  unheard = [];
  await pass(3000);
  expect(ada.get().log).toHaveLength(count + 1);
  expect(ben.get()).toMatchObject({ log: ada.get().log, epoch: 0 });
});

it('does not let a guest move for anyone else, and takes back what was shown', async () => {
  const { ada, ben } = await begin();
  const game = await playUntil(
    ada,
    (each) => moverOf(each, seatsOf(ada)) === turnIn(each, ada, 'ada'),
  );
  await pass(200);
  const log = ada.get().log;
  const action = choose(game);
  if (!action) throw new Error('Nothing can be done');
  ben.play([action]);
  await pass(500);
  expect(ada.get().log).toEqual(log);
  expect(ben.get()).toMatchObject({ log, epoch: 1 });
});

it('brings someone who was away up to date, however much they missed', async () => {
  const { ada } = await begin();
  await playUntil(ada, ({ phase }) => phase === 'roll');
  unheard = ['ben'];
  await pass(SILENCE_MS + 10_000);
  const at = seatsOf(ada).findIndex(({ player }) => player === 'ben');
  expect(seatsOf(ada)[at]).toMatchObject({ gone: true, standIn: false });
  ada.host?.standIn(at);
  await playUntil(ada, ({ war }) => (ada.get().log?.length ?? 0) > 300 || war !== null);
  unheard = [];
  // As after a reload: they are known by their key, and nothing else is left.
  const ben = join('ben');
  await pass(5000);
  expect(ben.get().log).toEqual(ada.get().log);
  expect(seatsOf(ada)[at]).toMatchObject({ gone: false, standIn: false });
});

it('keeps newcomers out of a game that has begun', async () => {
  await begin();
  const cleo = join('cleo');
  await pass(200);
  expect(cleo.get().link).toBe('started');
});

it('goes on where it was when the host’s page was closed', async () => {
  const { ada, ben } = await begin();
  await playUntil(ada, ({ phase }) => phase === 'build');
  ada.leave();
  await pass(1000);
  const again = hostBy('ada', structuredClone(kept));
  await pass(9000);
  expect(again.get().log).toEqual(kept.actions);
  expect(ben.get()).toMatchObject({ log: kept.actions, epoch: 0, link: 'open' });
  await playUntil(again, ({ turns }) => turns > 6);
});

/** A trade that both can afford: one good for another. */
function dealIn(game: Game, by: number, other: number): Proposal | null {
  const [mine, theirs] = [game.players[by]?.hand, game.players[other]?.hand];
  if (!mine?.wood || !theirs?.stone || game.turn !== by || game.phase !== 'build') return null;
  const [give, get] = [
    { ...EMPTY_HAND, wood: 1 },
    { ...EMPTY_HAND, stone: 1 },
  ];
  return canTrade(game) ? { type: 'barter', with: other, give, get } : null;
}
async function beginDeal() {
  const { ada, ben } = await begin();
  const game = await playUntil(
    ada,
    (each) => dealIn(each, turnIn(each, ada, 'ben'), turnIn(each, ada, 'ada')) !== null,
  );
  await pass(200);
  const deal = dealIn(game, turnIn(game, ada, 'ben'), turnIn(game, ada, 'ada'));
  if (!deal) throw new Error('Nothing to trade');
  return { ada, ben, deal };
}

it('trades between two people once both agree, and not before', async () => {
  const { ada, ben, deal } = await beginDeal();
  const log = ada.get().log ?? [];
  // It cannot be played without asking.
  ben.play([deal]);
  await pass(500);
  expect(ada.get().log).toEqual(log);

  const answer = ben.propose(deal);
  await pass(200);
  expect(ada.get().room?.offer).toMatchObject({ action: deal, answer: null });
  ada.answer(true);
  await pass(200);
  expect(await answer).toBe(true);
  expect(ben.get().log).toEqual([...log, deal]);
});

it('remembers a refusal, and forgets an offer that was withdrawn', async () => {
  const { ada, ben, deal } = await beginDeal();
  const log = ada.get().log ?? [];
  void ben.propose(deal);
  ben.withdraw();
  await pass(500);
  expect(ada.get()).toMatchObject({ log, room: { offer: null } });

  const answer = ben.propose(deal);
  await pass(200);
  ada.answer(false);
  await pass(200);
  expect(await answer).toBe(false);
  expect(ben.get().log).toEqual([...log, { ...deal, type: 'refuse' }]);
});

it('waits for no answer from someone who has gone', async () => {
  const { ada } = await begin();
  const game = await playUntil(
    ada,
    (each) => dealIn(each, turnIn(each, ada, 'ada'), turnIn(each, ada, 'ben')) !== null,
  );
  const deal = dealIn(game, turnIn(game, ada, 'ada'), turnIn(game, ada, 'ben'));
  if (!deal) throw new Error('Nothing to trade');
  const answer = ada.propose(deal);
  await pass(100);
  expect(ada.get().room?.offer?.answer).toBeNull();
  unheard = ['ben'];
  await pass(SILENCE_MS + 10_000);
  expect(await answer).toBe(false);
});

it('asks whoever is closest behind the leader whether there will be war', async () => {
  const { ada } = await begin();
  const game = await playUntil(ada, ({ phase }) => phase === 'verdict');
  const mover = moverOf(game, seatsOf(ada));
  const people = [turnIn(game, ada, 'ada'), turnIn(game, ada, 'ben')];
  expect(people).toContain(mover);
  const score = (player: number) => game.players[player]?.score ?? 0;
  const rival = people.find((each) => each !== mover) ?? 0;
  const isRivalFirst = game.players.every(({ score: each }) => each <= score(rival));
  // The other person either leads, or has fewer points.
  expect(isRivalFirst || score(rival) <= score(mover ?? 0)).toBe(true);
});
