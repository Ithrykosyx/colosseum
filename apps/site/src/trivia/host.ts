import type { AiCredentials } from '@colosseum/core/ai';
import { judge } from '@/trivia/judge';
import { BEAT_MS, SILENCE_MS, type Action, type Send } from '@/trivia/messages';
import {
  addCategory,
  answer,
  askNext,
  begin,
  edit,
  isAnswered,
  newGame,
  rule,
  sameCategory,
  seat,
  toggleOpinion,
  unseat,
  viewOf,
  WAGER,
  type Game,
  type Opinion,
  type Question,
} from '@/trivia/rules';
import { pastStore, rememberAsked, rememberVerdict } from '@/trivia/save';
import { createState, type Table } from '@/trivia/table';
import { draw, write } from '@/trivia/writer';

/** Few enough that the first arrive soon, and that little is thrown away when tastes change. */
const BATCH = 4;
/** Fetching while one is left means that people seldom wait. */
const FETCH_BELOW = 2;
/** Time for others to say what they think before new questions are written for it. */
const HEAR_ALL_MS = 1_500;
/** Time for an answer that was sent at the last moment to get here. */
const GRACE_MS = 1_500;

const RESHAPES: readonly Opinion[] = ['obscure', 'easy', 'confusing'];

interface HostOptions {
  id: string;
  name: string;
  game: Game;
  send: Send;
  credentials: () => AiCredentials | null;
  /** Called with every change, so that it can be saved. */
  keep: (game: Game) => void;
}

/** The host's browser is the game: it alone knows the answers, asks the AI and keeps the score. */
export function createHost(options: HostOptions): Table {
  const { id, name, send, credentials, keep } = options;
  let game = seat(options.game, id, name) ?? options.game;
  let packOnly = false;
  let rev = Date.now();
  /** Whichever request is still wanted. Any other is ignored when it answers. */
  let writing: symbol | null = null;
  let judging: symbol | null = null;
  let closing: ReturnType<typeof setTimeout> | undefined;
  let hearing: ReturnType<typeof setTimeout> | undefined;
  let telling: ReturnType<typeof setTimeout> | undefined;
  /** Whether something was said about this question since the latest ones were asked for. */
  let isStale = false;
  let hasReshaped = false;
  const heardAt = new Map(game.players.map((player) => [player.id, Date.now()]));
  const acks: Record<string, number> = {};
  const removed = new Set<string>();

  const isWritten = () => !packOnly && credentials() !== null;
  const view = () => viewOf(game, id, isWritten(), Date.now());
  const { get, set, subscribe } = createState({
    me: id,
    view: view(),
    endsAt: game.endsAt,
    link: 'open',
    trouble: null,
  });

  /** Several changes in a row are sent as one. */
  function tell() {
    telling ??= setTimeout(() => {
      telling = undefined;
      send({ kind: 'view', rev, view: view(), acks: { ...acks } });
    }, 60);
  }

  function put(next: Game) {
    if (next === game) return;
    game = next;
    rev = Math.max(Date.now(), rev + 1);
    keep(game);
    set({ view: view(), endsAt: game.endsAt });
    tell();
  }

  function verdict(): { category: string; question: string; opinions: Opinion[] } | null {
    const opinions = [...new Set(Object.values(game.opinions).flat())];
    if (!game.question || opinions.length === 0) return null;
    return { category: game.question.category, question: game.question.text, opinions };
  }

  /** Puts questions in line, and takes only their categories out of the plan. */
  function queueUp(questions: Question[]) {
    const plan = [...game.plan];
    for (const { category } of questions) {
      const at = plan.findIndex((each) => sameCategory(each, category));
      // One from the pack may stand in for a category that it has nothing for.
      plan.splice(Math.max(at, 0), 1);
    }
    put({ ...game, plan, queue: [...game.queue, ...questions] });
    if (game.phase === 'writing' || game.phase === 'stuck') ask();
  }

  async function fill() {
    clearTimeout(hearing);
    const plan = game.plan.slice(0, BATCH);
    if (writing || plan.length === 0) return;
    const { asked, verdicts } = pastStore.get();
    const waiting = game.queue.map(({ answer: each }) => each);
    const key = packOnly ? null : credentials();
    if (!key) {
      const used = [...asked.map(({ text }) => text), ...game.queue.map(({ text }) => text)];
      queueUp(draw(plan, used, Math.random));
      return;
    }
    const ticket = Symbol('writing');
    writing = ticket;
    isStale = false;
    const latest = verdict();
    const result = await write(key, {
      plan,
      level: game.settings.level,
      asked: [...asked.map(({ answer: each }) => each), ...waiting],
      verdicts: latest ? [...verdicts, latest] : verdicts,
    });
    if (writing !== ticket) return;
    writing = null;
    if (result.ok) {
      set({ trouble: null });
      queueUp(result.value);
    } else if (game.phase === 'writing') {
      set({ trouble: result.reason });
      put({ ...game, phase: 'stuck' });
    }
  }

  function ask() {
    put(askNext(game, Date.now()));
    if (game.question && game.phase === 'asking') {
      rememberAsked(game.question);
      hasReshaped = false;
      waitForAnswers();
    }
    if (game.queue.length < FETCH_BELOW) void fill();
  }

  /** What was already written no longer suits the players, so other questions take its place. */
  function reshape() {
    writing = null;
    hasReshaped = true;
    const plan = [...game.queue.map(({ category }) => category), ...game.plan];
    put({ ...game, queue: [], plan });
    void fill();
  }

  function waitForAnswers() {
    clearTimeout(closing);
    if (game.endsAt !== null)
      closing = setTimeout(() => void close(), game.endsAt - Date.now() + GRACE_MS);
  }

  async function close() {
    if (game.phase !== 'asking') return;
    let next = game;
    for (const player of game.players) {
      if (!player.gone) next = answer(next, player.id, '', WAGER.least);
    }
    put({ ...next, phase: 'judging', endsAt: null });
    await settle();
  }

  async function settle() {
    clearTimeout(closing);
    if (!game.question) return;
    const ticket = Symbol('judging');
    judging = ticket;
    const given = Object.entries(game.replies);
    const rulings = await judge(
      packOnly ? null : credentials(),
      game.question,
      given.map(([, { text }]) => text),
    );
    if (judging !== ticket) return;
    judging = null;
    let next = game;
    for (const [i, [player]] of given.entries()) {
      const ruling = rulings[i];
      if (ruling) next = rule(next, player, ruling.right, ruling.remark);
    }
    put({ ...next, phase: 'reveal' });
  }

  function forget() {
    writing = null;
    judging = null;
    isStale = false;
    clearTimeout(closing);
    clearTimeout(hearing);
    set({ trouble: null });
  }

  function obey(player: string, action: Action) {
    switch (action.do) {
      case 'add':
        if (game.phase === 'lobby') put(addCategory(game, action.category));
        break;
      case 'drop':
        if (game.phase === 'lobby') {
          const { categories } = game;
          const left = categories.filter((each) => !sameCategory(each, action.category));
          if (left.length < categories.length) put({ ...game, categories: left });
        }
        break;
      case 'answer':
        if (action.number !== game.number) break;
        put(answer(game, player, action.text, action.wager));
        if (game.phase === 'asking' && isAnswered(game)) void close();
        break;
      case 'opine':
        if (action.number !== game.number || game.phase !== 'reveal') break;
        put(toggleOpinion(game, player, action.opinion));
        if (!isWritten() || !RESHAPES.includes(action.opinion)) break;
        isStale = true;
        // Once now, and once more at most before the next question, as each time costs money.
        if (!hasReshaped) {
          clearTimeout(hearing);
          hearing = setTimeout(reshape, HEAR_ALL_MS);
        }
        break;
      case 'leave':
        // Mid-game the seat is kept, with its score, in case they come back.
        if (game.phase === 'lobby') put(unseat(game, player));
        else goAway(player);
        break;
    }
  }

  function goAway(player: string) {
    put(edit(game, player, (each) => ({ ...each, gone: true })));
    if (game.phase === 'asking' && isAnswered(game)) void close();
  }

  const timer = setInterval(() => {
    send({ kind: 'beat', rev });
    for (const { id: player, gone } of game.players) {
      const heard = heardAt.get(player) ?? 0;
      if (player !== id && !gone && Date.now() - heard > SILENCE_MS) goAway(player);
    }
  }, BEAT_MS);

  // A page that was closed in the middle takes up where it was.
  if (game.phase === 'writing' || game.phase === 'stuck') void fill();
  else if (game.phase === 'asking') waitForAnswers();
  else if (game.phase === 'judging') void settle();

  return {
    get,
    subscribe,
    act: (action) => obey(id, action),
    receive(from, message) {
      if (message.kind !== 'guest' || from === id) return;
      if (removed.has(from)) {
        send({ kind: 'refused', to: from, why: 'removed' });
        return;
      }
      heardAt.set(from, Date.now());
      const seated = game.players.find((player) => player.id === from);
      const isLeaving = message.acts.some(({ action }) => action.do === 'leave');
      if ((!seated || seated.gone) && !isLeaving) {
        const next = seat(game, from, message.name);
        if (!next) {
          send({ kind: 'refused', to: from, why: 'full' });
          return;
        }
        put(next);
      }
      for (const { at, action } of message.acts) {
        if (at <= (acks[from] ?? 0)) continue;
        acks[from] = at;
        obey(from, action);
        tell();
      }
      if (message.rev < rev) tell();
    },
    wake() {
      // The host may have added a key or removed it.
      rev = Math.max(Date.now(), rev + 1);
      set({ view: view() });
      tell();
    },
    leave() {
      forget();
      clearInterval(timer);
      clearTimeout(telling);
    },
    host: {
      set: (settings) => game.phase === 'lobby' && put({ ...game, settings }),
      start() {
        if (game.categories.length === 0 || (game.phase !== 'lobby' && game.phase !== 'over'))
          return;
        forget();
        packOnly = false;
        put(begin(game, Math.random));
        void fill();
      },
      close: () => void close(),
      next() {
        if (game.phase !== 'reveal') return;
        const said = verdict();
        if (said) rememberVerdict(said);
        if (game.number >= game.settings.length) {
          forget();
          put({ ...game, phase: 'over', queue: [], plan: [] });
        } else {
          clearTimeout(hearing);
          if (isStale) reshape();
          ask();
        }
      },
      rule: (player, right) => game.phase === 'reveal' && put(rule(game, player, right)),
      remove(player) {
        if (player === id) return;
        removed.add(player);
        put(unseat(game, player));
        send({ kind: 'refused', to: player, why: 'removed' });
        if (game.phase === 'asking' && isAnswered(game)) void close();
      },
      retry() {
        if (game.phase !== 'stuck') return;
        set({ trouble: null });
        put({ ...game, phase: 'writing' });
        void fill();
      },
      usePack() {
        packOnly = true;
        set({ trouble: null });
        void fill();
      },
      toLobby() {
        forget();
        const players = game.players.map((player) => ({ ...player, score: 0 }));
        put({ ...newGame(game.settings, game.categories), players });
      },
    },
  };
}
