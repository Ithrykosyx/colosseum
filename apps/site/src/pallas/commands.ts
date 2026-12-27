import type { Command } from '@colosseum/core/commands';

/** Stages with another after them. */
const SKIPPABLE = 1;

export const skipCommands = (skipPeace: () => boolean): Command[] => [
  { name: 'skip_stage', takes: [{ from: 1, to: SKIPPABLE }], run: skipPeace },
];
