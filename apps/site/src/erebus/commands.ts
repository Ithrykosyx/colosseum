import type { Command, CommandValue } from '@colosseum/core/commands';
import type { Game } from '@/erebus/game/game';
import { ITEMS } from '@/erebus/game/items';
import { OMENS } from '@/erebus/game/omens';

/** Items go by the number of their key on the belt. */
const FIRST_KEY = 3;
const KEYS = { from: FIRST_KEY, to: FIRST_KEY + ITEMS.length - 1, all: true };
/** Each doubles the one before. Any more, and they would come faster than they can be told apart. */
const RATES = { from: 1, to: 7 };
const LONGEST_DELAY = 600;

const itemsAt = (value?: CommandValue) =>
  ITEMS.filter((_, index) => value === 'all' || index + FIRST_KEY === value);

/** Omens go by their place in OMENS, from 1. All of it lasts only as long as the attempt does. */
export function commandsFor(game: Pick<Game, 'current'> | null): Command[] {
  type Run = NonNullable<Game['current']>;
  const during = (act: (run: Run, ...values: CommandValue[]) => void): Command['run'] => {
    return (...values) => {
      const run = game?.current;
      if (run) act(run, ...values);
      return Boolean(run);
    };
  };
  return [
    {
      name: 'give_items',
      takes: [KEYS],
      run: during(({ kit }, which) => itemsAt(which).forEach((id) => kit.receive(id))),
    },
    {
      name: 'remove_items',
      takes: [KEYS],
      run: during(({ kit }, which) => itemsAt(which).forEach((id) => kit.lose(id))),
    },
    {
      name: 'event_rate',
      takes: [RATES],
      run: during(({ omens }, step) => (omens.rate = 2 ** (Number(step) - 1))),
    },
    {
      name: 'event_spawn',
      takes: [{ from: 0, to: LONGEST_DELAY }],
      mayTake: [{ from: 1, to: OMENS.length }],
      run: during(({ omens }, delay, which) =>
        omens.summon(Number(delay), OMENS[Number(which) - 1] ?? null),
      ),
    },
  ];
}
