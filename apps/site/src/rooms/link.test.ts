import { expect, it } from 'vitest';
import { z } from 'zod';
import { seal, secretOf, unseal } from '@/rooms/link';
import { roomSchema, type RoomMessage } from '@/rooms/messages';

const ADA = '1'.repeat(64);
const SCHEMA = roomSchema(z.object({ round: z.number() }), z.object({ do: z.literal('wave') }));
const BEAT: RoomMessage<unknown, unknown> = { kind: 'beat', rev: 7 };

it('can only be read with the room’s own code, and only as it was sent', async () => {
  const [ours, other] = await Promise.all([
    secretOf('trivia', 'BCDFGH'),
    secretOf('trivia', 'BCDFGJ'),
  ]);
  const event = seal(BEAT, ours, ADA);
  expect(unseal(event, ours, SCHEMA)).toEqual(BEAT);
  expect(unseal(event, other, SCHEMA)).toBeNull();
  expect(ours.topic).not.toBe(other.topic);
  // The same code leads to another room in another app.
  expect((await secretOf('pallas', 'BCDFGH')).topic).not.toBe(ours.topic);
  expect(JSON.stringify(event)).not.toMatch(/beat|BCDFGH/);
  const changed = event.content.replace(/^./, (first) => (first === 'A' ? 'B' : 'A'));
  expect(unseal({ ...event, content: changed }, ours, SCHEMA)).toBeNull();
});

it('does not believe someone who says they are somebody else', async () => {
  const ours = await secretOf('trivia', 'BCDFGH');
  const [mine, theirs] = [seal(BEAT, ours, ADA), seal(BEAT, ours, '2'.repeat(64))];
  expect(unseal({ ...mine, pubkey: theirs.pubkey }, ours, SCHEMA)).toBeNull();
});

it('ignores messages that make no sense', async () => {
  const ours = await secretOf('trivia', 'BCDFGH');
  const view = { kind: 'view', rev: 1, view: { round: 2 }, acks: {} };
  expect(unseal(seal(view, ours, ADA), ours, SCHEMA)).toEqual(view);
  const odd = { ...view, view: { round: 'party' } };
  expect(unseal(seal(odd, ours, ADA), ours, SCHEMA)).toBeNull();
});
