import { useSyncExternalStore } from 'react';
import type { ZodType } from 'zod';

export interface ValueStore<T> {
  get: () => T;
  /** Returns false if the browser refused to keep the value. */
  set: (value: T) => boolean;
  clear: () => void;
  useValue: () => T;
}

export interface ValueConfig<T> {
  schema: ZodType<T>;
  /** Used while prerendering, and in the browser when nothing valid is stored. */
  fallback: T;
  /** Overrides `fallback` in the browser, for defaults that depend on the visitor. */
  browserFallback?: () => T;
}

/** Where one string is kept. */
export interface Backing {
  read: () => string | null;
  write: (raw: string) => boolean;
  remove: () => void;
  /** Calls back when the string may have been changed from outside this page. */
  watch: (onChange: () => void) => () => void;
}

/** A validated, subscribable JSON value. */
export function createValueStore<T>(backing: Backing, config: ValueConfig<T>): ValueStore<T> {
  const { schema, fallback, browserFallback } = config;
  const listeners = new Set<() => void>();
  let cachedRaw: string | null | undefined;
  let cachedValue = fallback;

  function parse(raw: string | null): T {
    if (raw !== null) {
      try {
        const result = schema.safeParse(JSON.parse(raw));
        if (result.success) return result.data;
      } catch {
        // Not JSON: treat a corrupt value as absent.
      }
    }
    return browserFallback ? browserFallback() : fallback;
  }

  function get(): T {
    const raw = backing.read();
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedValue = parse(raw);
    }
    return cachedValue;
  }

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    const unwatch = backing.watch(listener);
    return () => {
      listeners.delete(listener);
      unwatch();
    };
  }

  return {
    get,
    set(value) {
      const kept = backing.write(JSON.stringify(value));
      notify();
      return kept;
    },
    clear() {
      backing.remove();
      notify();
    },
    useValue: () => useSyncExternalStore(subscribe, get, () => fallback),
  };
}
