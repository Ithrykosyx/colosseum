import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AiCredentials } from '@colosseum/core/ai';
import { createGuest } from '@/trivia/guest';
import { createHost } from '@/trivia/host';
import { SILENCE_MS } from '@/rooms/messages';
import type { Message } from '@/trivia/messages';
import { DEFAULTS, newGame, type Game } from '@/trivia/rules';
import { pastStore } from '@/trivia/save';
import type { Table } from '@/trivia/table';

const KEY: AiCredentials = { provider: 'anthropic', key: 'not-a-real-key-0000' };
let tables: Table[] = [];
let isDown = false;
let last: Game | null = null;

/** Everyone in one room. While `isDown`, whatever is said is lost. */
function room(names: string[], credentials: AiCredentials | null = null, game?: Game) {
  const seats = new Map<string, Table>();
  const sender = (from: string) => (message: Message) => {
    if (isDown) return;
    const sent = JSON.stringify(message);
    for (const [id, table] of seats)
      if (id !== from) queueMicrotask(() => table.receive(from, JSON.parse(sent) as Message));
  };
  for (const [n, name] of names.entries()) {
    const id = name.toLowerCase();
    const send = sender(id);
    const start = game ?? newGame({ ...DEFAULTS, seconds: 0 }, ['Movies']);
    const table =
      n === 0
        ? createHost({
            id,
            name,
            game: start,
            send,
            credentials: () => credentials,
            keep: (next) => (last = next),
          })
        : createGuest({ id, name, send });
    seats.set(id, table);
    table.wake();
  }
  tables = [...seats.values()];
  return tables;
}
/** The game as the host last saved it. */
function kept(): Game {
  if (!last) throw new Error('Nothing was saved');
  return last;
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const phaseOf = (table?: Table) => table?.get().view?.phase;
const reply = (table: Table | undefined, text: string, wager = 5) =>
  table?.act({ do: 'answer', number: table.get().view?.number ?? 0, text, wager });

let writes = 0;
function fakeAi() {
  writes = 0;
  vi.stubGlobal('fetch', (_: string, { body }: { body: string }) => {
    const { system, messages } = JSON.parse(body) as {
      system: string;
      messages: [{ content: string }];
    };
    const { categories = [] } = JSON.parse(messages[0].content) as { categories?: string[] };
    if (system.startsWith('You write')) writes += 1;
    const questions = categories.map((_each, i) => ({
      text: `Batch ${writes}, number ${i}?`,
      answer: `Answer ${writes} ${i}`,
      accept: [],
      needs: `Answer ${writes} ${i}`,
      fact: 'True.',
    }));
    const content = [{ type: 'text', text: JSON.stringify({ questions, rulings: [] }) }];
    return Promise.resolve(new Response(JSON.stringify({ stop_reason: 'end_turn', content })));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  isDown = false;
});
afterEach(() => {
  for (const table of tables) table.leave();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('plays a whole game in one room, and then another', async () => {
  const [ada, ben, cleo] = room(['Ada', 'Ben', 'Cleo']);
  await pass(200);
  expect(cleo?.get().view?.players.map(({ name }) => name)).toEqual(['Ada', 'Ben', 'Cleo']);
  ada?.host?.start();
  for (let number = 1; number <= DEFAULTS.length; number++) {
    await pass(200);
    expect(cleo?.get().view).toMatchObject({ phase: 'asking', number });
    reply(ada, last?.question?.answer ?? '');
    reply(ben, 'no idea');
    reply(cleo, '');
    await pass(200);
    expect(phaseOf(cleo)).toBe('reveal');
    ada?.host?.next();
  }
  await pass(200);
  expect(phaseOf(ben)).toBe('over');
  expect(ben?.get().view?.players.map(({ score }) => score)).toEqual([50, 0, 0]);
  ada?.host?.start();
  await pass(200);
  expect(ben?.get().view).toMatchObject({ phase: 'asking', number: 1 });
});

it('gets an answer through although it was lost at first', async () => {
  const [ada, ben] = room(['Ada', 'Ben']);
  await pass(200);
  ada?.host?.start();
  await pass(200);
  isDown = true;
  reply(ben, 'late but here', 7);
  await pass(1500);
  isDown = false;
  await pass(3000);
  expect(kept().replies.ben).toMatchObject({ text: 'late but here', wager: 7 });
});

it('does not wait for someone who has gone, and gives them their seat when they return', async () => {
  const [ada, ben, cleo] = room(['Ada', 'Ben', 'Cleo']);
  await pass(200);
  ada?.host?.start();
  await pass(200);
  const acts = [{ at: Date.now(), action: { do: 'leave' as const } }];
  ada?.receive('cleo', { kind: 'guest', name: 'Cleo', rev: 0, acts });
  await pass(100);
  expect(kept().players[2]).toMatchObject({ gone: true });
  reply(ada, 'a');
  reply(ben, 'b');
  await pass(200);
  expect(phaseOf(ben)).toBe('reveal');
  cleo?.wake();
  await pass(200);
  expect(kept().players[2]).toMatchObject({ gone: false, name: 'Cleo' });
});

it('tells guests when the host has gone silent, and when they are back', async () => {
  const [, ben] = room(['Ada', 'Ben']);
  await pass(200);
  isDown = true;
  await pass(SILENCE_MS + 2000);
  expect(ben?.get().link).toBe('lost');
  isDown = false;
  await pass(12_000);
  expect(ben?.get().link).toBe('open');
});

it('stops waiting when the time is up', async () => {
  const [ada, ben] = room(['Ada', 'Ben'], null, newGame({ ...DEFAULTS, seconds: 45 }, ['Movies']));
  await pass(200);
  ada?.host?.start();
  await pass(200);
  reply(ben, 'in time');
  await pass(40_000);
  expect(phaseOf(ben)).toBe('asking');
  await pass(8_000);
  expect(phaseOf(ben)).toBe('reveal');
  expect(ben?.get().view?.replies.ada).toMatchObject({ text: '', wager: 1 });
});

it('keeps out whoever was removed, and anyone who says they are the host', async () => {
  const [ada, ben, cleo] = room(['Ada', 'Ben', 'Cleo']);
  await pass(200);
  ada?.host?.remove('ben');
  await pass(200);
  expect(ben?.get().link).toBe('removed');
  const view = cleo?.get().view;
  if (!view) throw new Error('Cleo sees no table');
  const forged = { ...view, hostId: 'ben', players: view.players.slice(1) };
  cleo.receive('ben', { kind: 'view', rev: Date.now() * 2, view: forged, acks: {} });
  expect(cleo.get().view).toBe(view);
});

it('has other questions written when one was confusing, but not for every opinion', async () => {
  fakeAi();
  const [ada, ben, cleo] = room(['Ada', 'Ben', 'Cleo'], KEY);
  await pass(200);
  ada?.host?.start();
  await pass(200);
  expect(writes).toBe(1);
  for (const table of [ada, ben, cleo]) reply(table, '');
  await pass(200);
  const waiting = kept().queue[0]?.text;
  for (const table of [ben, cleo]) table?.act({ do: 'opine', number: 1, opinion: 'confusing' });
  await pass(2000);
  expect(writes).toBe(2);
  expect(kept().queue[0]?.text).not.toBe(waiting);
  // More opinions wait for the next question, however many there are.
  for (let n = 0; n < 9; n++) {
    ben?.act({ do: 'opine', number: 1, opinion: 'obscure' });
    await pass(2000);
  }
  expect(writes).toBe(2);
  ada?.host?.next();
  await pass(200);
  expect(writes).toBe(3);
  expect(last).toMatchObject({ phase: 'asking', number: 2 });
  expect(pastStore.get().verdicts[0]?.opinions).toContain('confusing');
  // Nothing was lost from the plan: this question, those waiting and those to come are all of them.
  expect(2 + kept().queue.length + kept().plan.length).toBe(DEFAULTS.length);
});

it('offers the questions kept here when the AI fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('{}', { status: 429 })));
  const [ada, ben] = room(['Ada', 'Ben'], KEY);
  await pass(200);
  ada?.host?.start();
  await pass(200);
  expect(phaseOf(ben)).toBe('stuck');
  expect(ada?.get().trouble).toBe('limited');
  ada?.host?.usePack();
  await pass(200);
  expect(ben?.get().view).toMatchObject({ phase: 'asking', written: false });
});

it('takes up a game whose page was closed while the answers were being judged', async () => {
  const [ada] = room(['Ada']);
  await pass(200);
  ada?.host?.start();
  await pass(200);
  const closed = { ...kept(), phase: 'judging' as const };
  ada?.leave();
  const [again] = room(['Ada'], null, closed);
  await pass(200);
  expect(phaseOf(again)).toBe('reveal');
});
