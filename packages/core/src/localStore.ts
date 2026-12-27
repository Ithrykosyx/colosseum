import { createValueStore, type ValueConfig, type ValueStore } from '@colosseum/core/valueStore';

interface LocalStoreConfig<T> extends ValueConfig<T> {
  name: string;
}

/** For values that outgrow a cookie. If the browser refuses, the value lasts until the page closes. */
export function createLocalStore<T>({ name, ...config }: LocalStoreConfig<T>): ValueStore<T> {
  /** Undefined unless the browser has refused to keep the latest value. */
  let unsaved: string | null | undefined;

  function attempt(action: () => void, value: string | null): boolean {
    try {
      action();
      unsaved = undefined;
      return true;
    } catch {
      unsaved = value;
      return false;
    }
  }

  return createValueStore(
    {
      read() {
        if (unsaved !== undefined) return unsaved;
        try {
          return localStorage.getItem(name);
        } catch {
          return null;
        }
      },
      write: (raw) => attempt(() => localStorage.setItem(name, raw), raw),
      remove: () => void attempt(() => localStorage.removeItem(name), null),
      watch(onChange) {
        window.addEventListener('storage', onChange);
        return () => window.removeEventListener('storage', onChange);
      },
    },
    config,
  );
}
