import { newGame, play, replay } from '@/pallas/engine/game';
import { mostSeats, PATRONS, trimSeats, type Action, type Game } from '@/pallas/engine/state';
import {
  setupOf,
  type Deed,
  type Proposal,
  type RoomGame,
  type RoomOffer,
  type RoomView,
  type Seat,
  type Send,
} from '@/pallas/room/messages';
import { answerTo, inOrder, isSame, type RoomState, type RoomTable } from '@/pallas/room/table';
import { isShared, turnsIn } from '@/pallas/engine/turns';
import { isComputer, mayPlay, seatOf, turnOf } from '@/pallas/room/turns';
import { RULES } from '@/pallas/save';
import { createHostEnd } from '@/rooms/host';
import type { Leaving } from '@/rooms/messages';
import { createState } from '@/rooms/state';

/** Moves that every message repeats, so that one that was lost is seldom missed. */
const TAIL = 24;
/** Moves in one message. Relays pass on no more than 64 KB. */
const MOST_SENT = 200;

interface HostOptions {
  id: string;
  game: RoomGame;
  send: Send;
  /** Called with every change, to save it. False if the browser would not. */
  keep: (game: RoomGame) => boolean;
}

/** A computer's seat, or one that waits for a person. */
export const emptySeat = (patron: Seat['patron'], bot: boolean): Seat => ({
  patron,
  bot,
  player: null,
  gone: false,
  standIn: false,
});

/** The host's browser is the game: it alone adds to the moves, and everyone else follows them. */
export function createHost({ id, game: first, send, keep }: HostOptions): RoomTable {
  /** Whoever opens a room sits in the first seat for a person. */
  const own = first.seats.some(({ player }) => player === id)
    ? -1
    : first.seats.findIndex((seat) => !seat.bot && seat.player === null);
  let room: RoomGame = {
    ...first,
    seats: first.seats.map((seat, at) => (at === own ? { ...seat, player: id } : seat)),
  };
  /** What the moves have led to. Null before the game begins. */
  let game: Game | null = null;
  let offers: RoomOffer[] = [];
  /** The first move that somebody lacks, until it has been sent. */
  let missing: number | null = null;
  if (room.seed !== null) {
    const { actions, ...replayed } = replay(setupOf(room, room.seed), room.actions);
    game = replayed.game;
    room = { ...room, actions };
  }

  const known = () => {
    const { seats, length, mode, seed } = room;
    return { seats, length, mode, seed, hostId: id, rules: RULES, offers };
  };
  const { get, set, subscribe } = createState<RoomState>({
    me: id,
    link: 'open',
    room: known(),
    log: room.actions,
    epoch: 0,
    kept: true,
  });
  const end = createHostEnd<RoomView, Deed>({
    id,
    send,
    view() {
      const count = room.actions.length;
      const from = Math.max(0, Math.min(missing ?? count, count - TAIL));
      missing = null;
      return {
        ...known(),
        log: { count, from, moves: room.actions.slice(from, from + MOST_SENT) },
      };
    },
    players: () =>
      room.seats.flatMap(({ player, gone }) => (player === null ? [] : [{ id: player, gone }])),
    admit(player) {
      const back = room.seats.findIndex((seat) => seat.player === player);
      if (back >= 0) change(back, { gone: false, standIn: false });
      else if (room.seed !== null) return 'started';
      else if (!seatNew(player)) return 'full';
      return null;
    },
    obey,
    goAway,
  });

  function put(next: Partial<RoomGame>) {
    room = { ...room, ...next };
    set({ room: known(), log: room.actions, kept: keep(room) });
    end.changed();
  }
  const change = (at: number, part: Partial<Seat>) =>
    put({ seats: room.seats.map((seat, index) => (index === at ? { ...seat, ...part } : seat)) });

  /** In a seat that waits for someone, or else a new one, or else a computer's. */
  function seatNew(player: string): boolean {
    const free = room.seats.findIndex((seat) => !seat.bot && seat.player === null);
    const patron = PATRONS.find((each) => !room.seats.some((seat) => seat.patron === each));
    if (free >= 0) change(free, { player });
    else if (room.seats.length < mostSeats(room.length, room.mode) && patron)
      put({ seats: [...room.seats, { ...emptySeat(patron, false), player }] });
    else {
      const last = room.seats.findLastIndex((seat) => seat.bot);
      if (last < 0) return false;
      change(last, { bot: false, player });
    }
    return true;
  }

  function add(moves: readonly Action[]) {
    const played: Action[] = [];
    const movers = new Set<number>();
    for (const move of moves) {
      const next = game && play(game, move);
      if (!game || !next) break;
      movers.add(move.by ?? game.turn);
      game = next;
      played.push(inOrder(move));
    }
    if (!game || played.length === 0) return;
    // Whoever goes on without waiting for an answer has thought better of it.
    const now = turnsIn(game);
    offers = offers.filter(
      ({ by, answer }) => answer !== null || (now.includes(by) && !movers.has(by)),
    );
    put({ actions: [...room.actions, ...played] });
  }

  function goAway(player: string) {
    // Nobody is left to wait for an answer from.
    const away = game ? turnOf(game, room.seats, player) : -1;
    offers = offers.map((each) =>
      each.answer === null && each.action.with === away ? { ...each, answer: false } : each,
    );
    change(
      room.seats.findIndex((seat) => seat.player === player),
      { gone: true },
    );
  }

  function propose(by: number, offerId: number, wish: Proposal) {
    if (!game) return;
    const action = isShared(game) ? { ...wish, by } : wish;
    const isPossible =
      turnsIn(game).includes(by) &&
      !isComputer(game, room.seats, action.with) &&
      !seatOf(game, room.seats, action.with)?.gone &&
      play(game, action) !== null;
    offers = [
      ...offers.filter((each) => each.by !== by),
      { id: offerId, by, action, answer: isPossible ? null : false },
    ];
    put({});
  }
  function withdraw(by: number) {
    offers = offers.filter((each) => each.by !== by || each.answer !== null);
    put({});
  }
  function answer(player: number, offerId: number, isAgreed: boolean) {
    const offer = offers.find((each) => each.id === offerId);
    if (offer?.answer !== null || offer.action.with !== player) return;
    const { action } = offer;
    offers = offers.map((each) => (each === offer ? { ...each, answer: isAgreed } : each));
    if (isAgreed) add([action]);
    else if (action.type === 'barter') add([{ ...action, type: 'refuse' }]);
    put({});
  }
  function choosePatron(player: string, patron: Seat['patron']) {
    if (room.seed !== null || room.seats.some((seat) => seat.patron === patron)) return;
    change(
      room.seats.findIndex((seat) => seat.player === player),
      { patron },
    );
  }

  function obey(from: string, deed: Deed | Leaving) {
    const player = game ? turnOf(game, room.seats, from) : -1;
    switch (deed.do) {
      case 'patron':
        choosePatron(from, deed.patron);
        break;
      case 'play':
        if (
          game &&
          deed.seed === room.seed &&
          (deed.at === room.actions.length || deed.move.by !== undefined) &&
          mayPlay(game, room.seats, player, deed.move)
        )
          add([deed.move]);
        // Even if it came to nothing, as they already show it and have to take it back.
        if (!isSame(room.actions[deed.at], inOrder(deed.move))) end.changed();
        break;
      case 'offer':
        if (player >= 0) propose(player, deed.id, deed.action);
        break;
      case 'withdraw':
        if (offers.some((each) => each.id === deed.id && each.by === player)) withdraw(player);
        break;
      case 'answer':
        answer(player, deed.id, deed.isAgreed);
        break;
      case 'catchUp':
        missing = Math.min(missing ?? deed.from, deed.from);
        end.changed();
        break;
      case 'leave':
        // Before the game the seat is there for someone else. Later it stays theirs.
        if (room.seed !== null) goAway(from);
        else
          change(
            room.seats.findIndex((seat) => seat.player === from),
            { player: null },
          );
        break;
    }
  }

  return {
    get,
    subscribe,
    receive: end.receive,
    wake: end.changed,
    leave: end.close,
    choose: (patron) => choosePatron(id, patron),
    play: add,
    propose(action) {
      const offerId = Date.now();
      if (game) propose(action.by ?? game.turn, offerId, action);
      return answerTo({ get, subscribe }, offerId);
    },
    withdraw: () => game && withdraw(turnOf(game, room.seats, id)),
    answer: (offerId, isAgreed) => game && answer(turnOf(game, room.seats, id), offerId, isAgreed),
    host: {
      arrange(next) {
        if (room.seed !== null) return;
        const { length, mode, seats: wanted } = { ...room, ...next };
        const most = mostSeats(length, mode);
        const seats = trimSeats(wanted, most, ({ player }) => player !== null);
        // More people have come than there would be seats for.
        if (seats.length > most) return;
        const shown = room.seats.flatMap(({ player }) => player ?? []);
        put({ length, mode, seats });
        for (const player of shown) {
          if (!seats.some((seat) => seat.player === player)) end.remove(player);
        }
      },
      start() {
        if (room.seed !== null || room.seats.some((seat) => !seat.bot && !seat.player)) return;
        const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
        game = newGame(setupOf(room, seed));
        offers = [];
        put({ seed, actions: [] });
      },
      standIn: (seat) => room.seats[seat]?.gone && change(seat, { standIn: true }),
      toLobby() {
        game = null;
        offers = [];
        const seats = room.seats.map((seat) => ({ ...seat, standIn: false }));
        put({ seed: null, actions: [], seats });
      },
    },
  };
}
