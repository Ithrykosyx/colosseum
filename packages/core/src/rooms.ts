/** Without letters and digits that look or sound alike, or vowels that could spell something. */
const LETTERS = 'BCDFGHJKMNPQRTVWXZ2346789';
const NOT_LETTERS = new RegExp(`[^${LETTERS}]`);
export const CODE_LENGTH = 6;

export const newCode = () =>
  Array.from(
    crypto.getRandomValues(new Uint32Array(CODE_LENGTH)),
    (value) => LETTERS[value % LETTERS.length],
  ).join('');

/** A code as someone typed or pasted it. Null if it cannot be one. */
export function readCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, '');
  return code.length === CODE_LENGTH && !NOT_LETTERS.test(code) ? code : null;
}

/** Why a host lets someone in no more. */
export const REFUSALS = ['full', 'removed', 'started'] as const;
export type Refusal = (typeof REFUSALS)[number];
/** Whether the host can be heard, or why they never will be. */
export type LinkState = 'joining' | 'open' | 'lost' | Refusal;
export const isRefused = (link: LinkState): link is Refusal =>
  REFUSALS.some((each) => each === link);
