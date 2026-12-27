import { expect, it } from 'vitest';
import { CODE_LENGTH, newCode, readCode, seal, secretOf, unseal } from '@/trivia/link';
import type { Message } from '@/trivia/messages';

const ADA = '1'.repeat(64);
const BEAT: Message = { kind: 'beat', rev: 7 };

it('reads a code however it was typed, and nothing else', () => {
  for (let n = 0; n < 50; n++) {
    const code = newCode();
    expect(code).toHaveLength(CODE_LENGTH);
    expect(readCode(` ${code.slice(0, 3).toLowerCase()} - ${code.slice(3)}`)).toBe(code);
  }
  for (const wrong of ['', 'BCDFG', 'BCDFGHJ', 'ABCDEF', '<BCDF>'])
    expect(readCode(wrong)).toBeNull();
});

it('can only be read with the room’s own code, and only as it was sent', async () => {
  const [ours, other] = await Promise.all([secretOf('BCDFGH'), secretOf('BCDFGJ')]);
  const event = seal(BEAT, ours, ADA);
  expect(unseal(event, ours)).toEqual(BEAT);
  expect(unseal(event, other)).toBeNull();
  expect(ours.topic).not.toBe(other.topic);
  expect(JSON.stringify(event)).not.toMatch(/beat|BCDFGH/);
  const changed = event.content.replace(/^./, (first) => (first === 'A' ? 'B' : 'A'));
  expect(unseal({ ...event, content: changed }, ours)).toBeNull();
});

it('does not believe someone who says they are somebody else', async () => {
  const ours = await secretOf('BCDFGH');
  const [mine, theirs] = [seal(BEAT, ours, ADA), seal(BEAT, ours, '2'.repeat(64))];
  expect(unseal({ ...mine, pubkey: theirs.pubkey }, ours)).toBeNull();
});

it('ignores messages that make no sense', async () => {
  const ours = await secretOf('BCDFGH');
  const odd = { kind: 'view', rev: 1, view: { phase: 'party' }, acks: {} } as unknown as Message;
  expect(unseal(seal(odd, ours, ADA), ours)).toBeNull();
});
