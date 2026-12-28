import { createGuestEnd } from '@/rooms/guest';
import { createState } from '@/rooms/state';
import type { Action, Send } from '@/trivia/messages';
import type { View } from '@/trivia/rules';
import type { Table, TableState } from '@/trivia/table';

/** A seat at somebody else's table: shows what the host sends, and sends what is done here. */
export function createGuest({ id, name, send }: { id: string; name: string; send: Send }): Table {
  const { get, set, subscribe } = createState<TableState>({
    me: id,
    view: null,
    endsAt: null,
    link: 'joining',
    trouble: null,
  });
  const end = createGuestEnd<View, Action>({
    id,
    name,
    send,
    isSeated: ({ players }) => players.some((player) => player.id === id),
    onView: (view) => set({ view, endsAt: view.left === null ? null : Date.now() + view.left }),
    onLink: (link) => set({ link }),
  });
  return { ...end, get, subscribe, host: null };
}
