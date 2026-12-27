import type { AiFailure } from '@colosseum/core/ai';
import type { Action, Message } from '@/trivia/messages';
import type { Settings, View } from '@/trivia/rules';

/** A table as one player sees it, whether they are its host or a guest. */
export interface TableState {
  me: string;
  view: View | null;
  /** By this browser's clock. */
  endsAt: number | null;
  link: 'joining' | 'open' | 'lost' | 'full' | 'removed';
  /** Why there is no next question. Only the host is told, as only they can do something. */
  trouble: AiFailure | null;
}

export interface HostControls {
  set: (settings: Settings) => void;
  start: () => void;
  /** Stops waiting for answers. */
  close: () => void;
  next: () => void;
  /** Overrules the judge. */
  rule: (id: string, right: boolean) => void;
  remove: (id: string) => void;
  retry: () => void;
  /** Goes on with the questions kept here. */
  usePack: () => void;
  /** Back to choosing categories, with everyone still seated. */
  toLobby: () => void;
}

export interface Table {
  get: () => TableState;
  subscribe: (listener: () => void) => () => void;
  act: (action: Action) => void;
  /** Null for guests. */
  host: HostControls | null;
  receive: (from: string, message: Message) => void;
  /** For whenever this browser has just come back to life. */
  wake: () => void;
  leave: () => void;
}

/** Holds a state and tells whoever listens when it changes. */
export function createState(first: TableState) {
  let state = first;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (change: Partial<TableState>) => {
      state = { ...state, ...change };
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
