import { newGame, play, replay } from '@/pallas/engine/game';
import { PATRONS, SEATS, type Action, type Game } from '@/pallas/engine/state';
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
  let offer: RoomOffer | null = null;
  /** The first move that somebody lacks, until it has been sent. */
  let missing: number | null = null;
  if (room.seed !== null) {
    const { actions, ...replayed } = replay(setupOf(room, room.seed), room.actions);
    game = replayed.game;
    room = { ...room, actions };
  }

  const known = () => {
    const { seats, length, mode, seed } = room;
    return { seats, length, mode, seed, hostId: id, rules: RULES, offer };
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
    else if (room.seats.length < SEATS.max && patron)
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
    for (const move of moves) {
      const next = game && play(game, move);
      if (!next) break;
      game = next;
      played.push(inOrder(move));
    }
    if (played.length === 0) return;
    // Whoever goes on without waiting for an answer has thought better of it.
    if (offer?.answer === null) offer = null;
    put({ actions: [...room.actions, ...played] });
  }

  function goAway(player: string) {
    // Nobody is left to wait for an answer from.
    if (game && offer?.answer === null && offer.action.with === turnOf(game, room.seats, player))
      offer = { ...offer, answer: false };
    change(
      room.seats.findIndex((seat) => seat.player === player),
      { gone: true },
    );
  }

  function propose(by: number, offerId: number, action: Proposal) {
    if (!game) return;
    const isPossible =
      game.turn === by &&
      !isComputer(game, room.seats, action.with) &&
      !seatOf(game, room.seats, action.with)?.gone &&
      play(game, action) !== null;
    offer = { id: offerId, by, action, answer: isPossible ? null : false };
    put({});
  }
  function withdraw(offerId: number) {
    if (offer?.id !== offerId || offer.answer !== null) return;
    offer = null;
    put({});
  }
  function answer(player: number, offerId: number, isAgreed: boolean) {
    if (offer?.id !== offerId || offer.answer !== null || offer.action.with !== player) return;
    const { action } = offer;
    offer = { ...offer, answer: isAgreed };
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
          deed.at === room.actions.length &&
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
        if (offer?.by === player) withdraw(deed.id);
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
      if (game) propose(game.turn, offerId, action);
      return answerTo({ get, subscribe }, offerId);
    },
    withdraw: () => offer && withdraw(offer.id),
    answer: (isAgreed) => game && offer && answer(turnOf(game, room.seats, id), offer.id, isAgreed),
    host: {
      arrange(next) {
        if (room.seed !== null) return;
        const { seats } = next;
        const shown = room.seats.flatMap(({ player }) => player ?? []);
        put(next);
        for (const player of shown) {
          if (seats && !seats.some((seat) => seat.player === player)) end.remove(player);
        }
      },
      start() {
        if (room.seed !== null || room.seats.some((seat) => !seat.bot && !seat.player)) return;
        const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
        game = newGame(setupOf(room, seed));
        offer = null;
        put({ seed, actions: [] });
      },
      standIn: (seat) => room.seats[seat]?.gone && change(seat, { standIn: true }),
      toLobby() {
        game = null;
        offer = null;
        const seats = room.seats.map((seat) => ({ ...seat, standIn: false }));
        put({ seed: null, actions: [], seats });
      },
    },
  };
}
