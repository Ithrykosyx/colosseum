import { expect, it, vi } from 'vitest';
import { obey, type Command } from '@colosseum/core/commands';

function setUp() {
  const give = vi.fn(() => true);
  const spawn = vi.fn(() => true);
  const skip = vi.fn(() => false);
  const commands: Command[] = [
    { name: 'give_items', takes: [{ from: 3, to: 7, all: true }], run: give },
    {
      name: 'event_spawn',
      takes: [{ from: 0, to: 600 }],
      mayTake: [{ from: 1, to: 7 }],
      run: spawn,
    },
    { name: 'skip_stage', takes: [{ from: 1, to: 1 }], run: skip },
  ];
  return { commands, give, spawn, skip };
}

it('runs a command with the values it takes', () => {
  const { commands, give, spawn } = setUp();
  expect(obey(commands, 'give_items_3')).toBe('done');
  expect(obey(commands, 'give_items_all')).toBe('done');
  expect(give.mock.calls).toEqual([[3], ['all']]);
  expect(obey(commands, 'event_spawn_10')).toBe('done');
  expect(obey(commands, 'event_spawn_0_7')).toBe('done');
  expect(spawn.mock.calls).toEqual([[10], [0, 7]]);
});

it('says when a command cannot be carried out now', () => {
  expect(obey(setUp().commands, 'skip_stage_1')).toBe('notNow');
});

it.each([
  '',
  '_',
  'give_items',
  'give_items_',
  'give_items_2',
  'give_items_8',
  'give_items_03',
  'give_items_3_3',
  'give_items_+3',
  'give_items_-3',
  'give_items_3.0',
  'give_items_3e0',
  'give_items_0x3',
  'give_items_３',
  'give_items_ALL',
  'GIVE_ITEMS_3',
  ' give_items_3',
  'give_items_3\n',
  'give_items_3;give_items_4',
  'give_items_3 && alert(1)',
  '<img src=x onerror=alert(1)>',
  '${give_items_3}',
  'event_spawn_all',
  'event_spawn_601',
  'event_spawn_1_2_3',
  'event_spawn_1_',
  '__proto__',
  'constructor',
  'toString_3',
  `give_items_${'3'.repeat(5000)}`,
])('does nothing at all for %j', (typed) => {
  const { commands, give, spawn, skip } = setUp();
  expect(obey(commands, typed)).toBe('unknown');
  for (const run of [give, spawn, skip]) expect(run).not.toHaveBeenCalled();
});
