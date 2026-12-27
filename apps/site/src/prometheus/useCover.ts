import { useEffect, useState } from 'react';
import { loadFlag } from '@/prometheus/countries';
import type { Flag } from '@/prometheus/engine/paint';
import type { Picture } from '@/prometheus/engine/picture';
import type { Country } from '@/prometheus/flags';

/** What to paint with: null while a country's flag is being fetched, or if that failed. */
export function useCover(flag: Flag | Country | null): {
  cover: Flag | Picture | null;
  failed: boolean;
} {
  const [fetched, setFetched] = useState<{ country: string; picture: Picture | null } | null>(null);
  const country = flag && 'country' in flag ? flag.country : null;

  useEffect(() => {
    if (!country) return;
    let stale = false;
    const finish = (picture: Picture | null) => {
      if (!stale) setFetched({ country, picture });
    };
    loadFlag(country).then(finish, (error: unknown) => {
      console.error('A flag could not be loaded', error);
      finish(null);
    });
    return () => {
      stale = true;
    };
  }, [country]);

  if (!flag || !('country' in flag)) return { cover: flag, failed: false };
  if (fetched?.country !== country) return { cover: null, failed: false };
  return { cover: fetched.picture, failed: fetched.picture === null };
}
