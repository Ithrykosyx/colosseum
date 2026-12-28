import { expect, it } from 'vitest';
import { APPS } from '@colosseum/core/apps';
import { CODE_LENGTH, newCode, readCode } from '@colosseum/core/rooms';

it('reads a code however it was typed, and nothing else', () => {
  for (let n = 0; n < 50; n++) {
    const code = newCode();
    expect(code).toHaveLength(CODE_LENGTH);
    expect(readCode(` ${code.slice(0, 3).toLowerCase()} - ${code.slice(3)}`)).toBe(code);
  }
  for (const wrong of ['', 'BCDFG', 'BCDFGHJ', 'ABCDEF', '<BCDF>'])
    expect(readCode(wrong)).toBeNull();
});

it('takes no app for a room, as both stand in an address', () => {
  for (const { id } of APPS) expect(readCode(id)).toBeNull();
});
