import { afterEach, beforeEach, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { roomUrl, setRoomCode, useRoomCode } from '@/rooms/address';

const go = (path: string) => history.replaceState(null, '', path);
beforeEach(() => go('/'));
afterEach(cleanup);

it.each([
  ['/BCDFGH', 'BCDFGH'],
  ['/bcdfgh/', 'BCDFGH'],
  ['/pallas/BCDFGH/', 'BCDFGH'],
  ['/', null],
  ['/pallas/', null],
])('finds the room in %s', (path, code) => {
  go(path);
  expect(renderHook(useRoomCode).result.current).toBe(code);
});

it.each(['/', '/pallas/'])('puts a room behind %s, and takes it away again', (home) => {
  go(home);
  const { result } = renderHook(useRoomCode);
  act(() => setRoomCode('BCDFGH'));
  expect(location.pathname).toBe(`${home}BCDFGH`);
  expect(result.current).toBe('BCDFGH');
  // Another room takes its place, and does not end up behind it.
  expect(roomUrl('BCDFGJ')).toBe(`${location.origin}${home}BCDFGJ`);
  act(() => setRoomCode(null));
  expect(location.pathname).toBe(home);
  expect(result.current).toBeNull();
});
