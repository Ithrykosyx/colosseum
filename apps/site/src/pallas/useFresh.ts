import { useState } from 'react';

/** State that starts over whenever the game reaches another step. */
export function useFresh<T>(step: string, initial: T): [T, (value: T) => void] {
  const [held, setHeld] = useState({ step, value: initial });
  return [held.step === step ? held.value : initial, (value: T) => setHeld({ step, value })];
}
