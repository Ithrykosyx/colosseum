import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createLocalStore } from '@colosseum/core/localStore';

const make = () =>
  createLocalStore({
    name: 'test.local',
    schema: z.object({ level: z.number().max(5) }),
    fallback: { level: 1 },
  });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('createLocalStore', () => {
  it('keeps a value for the next visit', () => {
    expect(make().set({ level: 3 })).toBe(true);
    expect(make().get()).toEqual({ level: 3 });
  });

  it('follows a change made in another tab', () => {
    const store = make();
    const { result } = renderHook(() => store.useValue());
    localStorage.setItem('test.local', '{"level":4}');
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: 'test.local' })));
    expect(result.current).toEqual({ level: 4 });
  });

  it('still works for this visit when the browser refuses, and says so', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const store = make();
    expect(store.set({ level: 2 })).toBe(false);
    expect(store.get()).toEqual({ level: 2 });
    expect(make().get()).toEqual({ level: 1 });
  });
});
