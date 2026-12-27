/*
 * What can be typed into the console. Every command reads verb_noun_value or noun_verb_value: its
 * name, then whole numbers or "all", joined by underscores. Nothing typed is ever run, kept or
 * sent: it only picks one of the functions listed by the app, and hands it checked numbers.
 */

export type CommandValue = number | 'all';

interface Range {
  from: number;
  to: number;
  /** Whether "all" may stand in for a number. */
  all?: boolean;
}

export interface Command {
  name: string;
  takes: readonly Range[];
  /** Values that may be left out, from the last. */
  mayTake?: readonly Range[];
  /** Returns false if it cannot be done at the moment. */
  run: (...values: CommandValue[]) => boolean;
}

export type Reply = 'done' | 'notNow' | 'unknown';

export const LONGEST_COMMAND = 32;
/** Anything else cannot be part of a command. */
export const NOT_IN_COMMANDS = /[^a-z0-9_]/g;
const WHOLE = /^(?:0|[1-9][0-9]{0,2})$/;

function read(text: string, { from, to, all = false }: Range): CommandValue | null {
  if (text === 'all') return all ? 'all' : null;
  if (!WHOLE.test(text)) return null;
  const value = Number(text);
  return value >= from && value <= to ? value : null;
}

/** Carries out exactly one listed command, or nothing. */
export function obey(commands: readonly Command[], typed: string): Reply {
  if (typed.length > LONGEST_COMMAND) return 'unknown';
  const command = commands.find(({ name }) => typed.startsWith(`${name}_`));
  if (!command) return 'unknown';
  const { name, takes, mayTake = [], run } = command;
  const ranges = [...takes, ...mayTake];
  const texts = typed.slice(name.length + 1).split('_');
  if (texts.length < takes.length || texts.length > ranges.length) return 'unknown';
  const values: CommandValue[] = [];
  for (const [index, text] of texts.entries()) {
    const range = ranges[index];
    const value = range ? read(text, range) : null;
    if (value === null) return 'unknown';
    values.push(value);
  }
  return run(...values) ? 'done' : 'notNow';
}
