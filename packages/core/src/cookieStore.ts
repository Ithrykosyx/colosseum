import { deleteCookie, readCookie, writeCookie, type CookieOptions } from '@colosseum/core/cookies';
import { createValueStore, type ValueConfig, type ValueStore } from '@colosseum/core/valueStore';

interface CookieStoreConfig<T> extends Partial<CookieOptions>, ValueConfig<T> {
  name: string;
}

/** Keeps a small value in one cookie. Browsers refuse a cookie of more than about 4 KB. */
export function createCookieStore<T>(config: CookieStoreConfig<T>): ValueStore<T> {
  const { name, shared = false, maxAgeDays = 365 } = config;
  return createValueStore(
    {
      read: () => readCookie(name),
      write(raw) {
        writeCookie(name, raw, { shared, maxAgeDays });
        return readCookie(name) === raw;
      },
      remove: () => deleteCookie(name, { shared }),
      watch(onChange) {
        // Another tab or app may have changed a shared cookie while this one was hidden.
        document.addEventListener('visibilitychange', onChange);
        return () => document.removeEventListener('visibilitychange', onChange);
      },
    },
    config,
  );
}
