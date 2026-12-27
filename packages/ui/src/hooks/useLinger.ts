import { useEffect, useState } from 'react';

/** How long anything takes to come or go. global.css has the same. */
export const MOTION_MS = 200;

/** Keeps something on the page while it fades out. To everyone but the eye it is gone at once. */
export function useLinger(shown: boolean) {
  const [present, setPresent] = useState(shown);
  if (shown && !present) setPresent(true);

  useEffect(() => {
    if (shown) return;
    const timer = setTimeout(() => setPresent(false), MOTION_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  return {
    present: shown || present,
    motion: shown
      ? ({ 'data-motion': 'shown' } as const)
      : ({ 'data-motion': 'leaving', 'aria-hidden': true, inert: true } as const),
  };
}
