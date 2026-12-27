import { useEffect, useRef, useState } from 'react';

const COUNTING = 800;

/** A number that counts its way to where it should be, for someone to watch. */
export function useTally(goal: number): number {
  const [shown, setShown] = useState(goal);
  const last = useRef(goal);
  useEffect(() => {
    const from = last.current;
    if (from === goal) return;
    let request = 0;
    let began = 0;
    const count = (now: number) => {
      began ||= now;
      const share = isStill() ? 1 : Math.min(Math.max((now - began) / COUNTING, 0), 1);
      last.current = Math.round(from + (goal - from) * share);
      setShown(last.current);
      if (share < 1) request = requestAnimationFrame(count);
    };
    request = requestAnimationFrame(count);
    return () => cancelAnimationFrame(request);
  }, [goal]);
  return shown;
}

/** Whether someone asked their device for less motion. */
export const isStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
