/** Holds a state and tells whoever listens when it changes. */
export function createState<T extends object>(first: T) {
  let state = first;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (change: Partial<T>) => {
      state = { ...state, ...change };
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
