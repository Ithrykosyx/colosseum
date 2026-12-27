import { expect, it, vi } from 'vitest';
import { obey } from '@colosseum/core/commands';
import { commandsFor } from '@/erebus/commands';

function setUp() {
  const kit = { receive: vi.fn(), lose: vi.fn() };
  const omens = { rate: 1, summon: vi.fn() };
  const game = { current: { kit, omens } } as unknown as Parameters<typeof commandsFor>[0];
  return { kit, omens, say: (typed: string) => obey(commandsFor(game), typed) };
}

it('gives and takes items by their number on the belt', () => {
  const { kit, say } = setUp();
  expect(say('give_items_3')).toBe('done');
  expect(kit.receive.mock.calls).toEqual([['glasses']]);
  say('give_items_all');
  expect(kit.receive).toHaveBeenCalledTimes(6);
  say('remove_items_7');
  expect(kit.lose.mock.calls).toEqual([['tube']]);
  expect(say('give_items_2')).toBe('unknown');
});

it('doubles the rate of events for each step above the first', () => {
  const { omens, say } = setUp();
  for (const [typed, rate] of [
    ['event_rate_3', 4],
    ['event_rate_2', 2],
    ['event_rate_1', 1],
  ] as const) {
    expect(say(typed)).toBe('done');
    expect(omens.rate).toBe(rate);
  }
  expect(say('event_rate_0')).toBe('unknown');
});

it('summons any event, or a certain one, after a delay', () => {
  const { omens, say } = setUp();
  say('event_spawn_5');
  say('event_spawn_0_7');
  expect(omens.summon.mock.calls).toEqual([
    [5, null],
    [0, 'wail'],
  ]);
  expect(say('event_spawn_5_8')).toBe('unknown');
});

it('does nothing when nobody is down there', () => {
  expect(obey(commandsFor(null), 'give_items_all')).toBe('notNow');
});
