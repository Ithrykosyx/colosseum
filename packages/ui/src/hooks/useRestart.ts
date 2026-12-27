import { createContext, useContext, useEffect, useEffectEvent } from 'react';

/** What each part of an app forgets when the app is restarted. */
export const RestartContext = createContext(new Set<() => void>());

/** Restarting shows an app anew. One that saves its progress must also say how to drop it. */
export function useRestart(forget: () => void): void {
  const all = useContext(RestartContext);
  const onRestart = useEffectEvent(forget);
  useEffect(() => {
    const each = () => onRestart();
    all.add(each);
    return () => void all.delete(each);
  }, [all]);
}
