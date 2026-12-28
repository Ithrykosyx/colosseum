import { useEffect } from 'react';

/** Keeps the screen on while people think. Browsers that cannot are left alone. */
async function stayAwake(): Promise<WakeLockSentinel | null> {
  if (!('wakeLock' in navigator)) return null;
  try {
    return await navigator.wakeLock.request('screen');
  } catch {
    return null;
  }
}

/** Keeps the screen on for as long as someone is in a room, and wakes it when they look again. */
export function useAwake(place: { wake: () => void } | null) {
  useEffect(() => {
    if (!place) return;
    let lock: WakeLockSentinel | null = null;
    let isOver = false;
    const hold = async () => {
      const held = await stayAwake();
      if (isOver) void held?.release();
      else lock = held;
    };
    const onSight = () => {
      if (document.visibilityState !== 'visible') return;
      place.wake();
      void hold();
    };
    void hold();
    document.addEventListener('visibilitychange', onSight);
    return () => {
      isOver = true;
      document.removeEventListener('visibilitychange', onSight);
      void lock?.release();
    };
  }, [place]);
}
