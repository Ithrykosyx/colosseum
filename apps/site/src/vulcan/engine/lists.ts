import type { Random } from '@colosseum/core/random';

/** The item at an index that must exist. */
export function nth<T>(list: ArrayLike<T>, index: number): T {
  if (index < 0 || index >= list.length) throw new RangeError(`No item ${index} of ${list.length}`);
  return list[index] as T;
}

export const pick = <T>(list: ArrayLike<T>, random: Random): T =>
  nth(list, Math.floor(random() * list.length));
