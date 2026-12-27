import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createCookieStore } from '@colosseum/core/cookieStore';
import { writeCookie } from '@colosseum/core/cookies';

const store = createCookieStore({
  name: 'test.store',
  schema: z.object({ level: z.number().min(0).max(3) }),
  fallback: { level: 1 },
});

afterEach(() => store.clear());

describe('createCookieStore', () => {
  it('falls back when the cookie is missing, corrupt or out of range', () => {
    expect(store.get()).toEqual({ level: 1 });
    writeCookie('test.store', 'not json', { shared: false, maxAgeDays: 1 });
    expect(store.get()).toEqual({ level: 1 });
    writeCookie('test.store', '{"level":99}', { shared: false, maxAgeDays: 1 });
    expect(store.get()).toEqual({ level: 1 });
  });

  it('re-renders subscribers on set and clear', () => {
    const { result } = renderHook(() => store.useValue());
    act(() => void store.set({ level: 3 }));
    expect(result.current).toEqual({ level: 3 });
    act(() => store.clear());
    expect(result.current).toEqual({ level: 1 });
  });

  it('picks up a change made elsewhere when the page becomes visible again', () => {
    const { result } = renderHook(() => store.useValue());
    writeCookie('test.store', '{"level":2}', { shared: false, maxAgeDays: 1 });
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(result.current).toEqual({ level: 2 });
  });
});
