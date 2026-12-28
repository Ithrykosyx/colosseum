import { useSyncExternalStore } from 'react';
import { readCode } from '@colosseum/core/rooms';

/** Said by this page itself, as browsers only tell of addresses that they changed themselves. */
const MOVED = 'colosseum:room';

/** The app's own address, and the code of the room behind it: `/pallas/8MXWZT/` or `/8MXWZT`. */
function parts() {
  const steps = location.pathname.split('/').filter(Boolean);
  const code = readCode(steps.at(-1) ?? '');
  const home = code ? steps.slice(0, -1) : steps;
  return { code, home: ['', ...home, ''].join('/') };
}
const watch = (listener: () => void) => {
  window.addEventListener(MOVED, listener);
  window.addEventListener('popstate', listener);
  return () => {
    window.removeEventListener(MOVED, listener);
    window.removeEventListener('popstate', listener);
  };
};

/** The code of the room that this address leads to. */
export const useRoomCode = () =>
  useSyncExternalStore(
    watch,
    () => parts().code,
    () => null,
  );
/** Where others enter a room. */
export const roomUrl = (code: string) => `${location.origin}${parts().home}${code}`;
/** Puts a room in the address, or takes it out of it, without loading the page again. */
export function setRoomCode(code: string | null) {
  history.replaceState(null, '', `${parts().home}${code ?? ''}`);
  window.dispatchEvent(new Event(MOVED));
}
/** A room lasts for an evening, and can be taken up again for as long. */
const ROOM_LASTS_MS = 12 * 60 * 60 * 1000;
export const isRecent = (room: { at: number } | null, now: number) =>
  room !== null && now - room.at < ROOM_LASTS_MS;
