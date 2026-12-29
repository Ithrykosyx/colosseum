import { useEffect, useEffectEvent, useRef } from 'react';

const now = () => performance.now();

/**
 * Lets everyone in `movers` move, each once a while has passed since they last did, however often
 * the others move. Those who leave and come back begin anew.
 */
export function usePace(
  movers: readonly number[],
  paceOf: (mover: number) => number,
  onMove: (mover: number) => void,
): void {
  const since = useRef(new Map<number, number>());
  const pace = useEffectEvent(paceOf);
  const move = useEffectEvent(onMove);

  // After every render, as any of them may have changed how long one has to wait.
  useEffect(() => {
    const started = new Map(
      movers.map((mover, index) => [
        mover,
        // They do not all begin in the same moment.
        since.current.get(mover) ?? now() - (pace(mover) * index) / movers.length,
      ]),
    );
    since.current = started;
    const [next] = [...started]
      .map(([mover, at]) => ({ mover, at: at + pace(mover) }))
      .sort((a, b) => a.at - b.at);
    if (!next) return;
    const timer = setTimeout(
      () => {
        since.current.set(next.mover, now());
        move(next.mover);
      },
      Math.max(0, next.at - now()),
    );
    return () => clearTimeout(timer);
  });
}
