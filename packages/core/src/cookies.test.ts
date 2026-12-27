import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteCookie, readCookie, sharedDomain, writeCookie } from '@colosseum/core/cookies';

afterEach(() => {
  vi.restoreAllMocks();
  deleteCookie('test', { shared: false });
});

describe('sharedDomain', () => {
  it.each([
    ['ithrykosyx.com', 'ithrykosyx.com'],
    ['erebus.ithrykosyx.com', 'ithrykosyx.com'],
    ['localhost', null],
    ['notithrykosyx.com', null],
    ['ithrykosyx.com.evil.example', null],
  ])('maps %s to %s', (hostname, expected) => {
    expect(sharedDomain(hostname)).toBe(expected);
  });
});

describe('cookies', () => {
  it('round-trips characters that are special in a cookie string', () => {
    const value = '{"a":"x; y=z, 光"}';
    writeCookie('test', value, { shared: false, maxAgeDays: 1 });
    expect(readCookie('test')).toBe(value);
  });

  it('does not confuse a name with one that contains it', () => {
    writeCookie('test', 'mine', { shared: false, maxAgeDays: 1 });
    expect(readCookie('est')).toBeNull();
  });

  it('returns null for a value that cannot be decoded', () => {
    document.cookie = 'test=%E0%A4%A; Path=/';
    expect(readCookie('test')).toBeNull();
  });

  it('keeps an unshared cookie on its own host', () => {
    const setter = vi.spyOn(document, 'cookie', 'set');
    writeCookie('test', 'x', { shared: false, maxAgeDays: 1 });
    expect(setter.mock.calls[0]?.[0]).not.toContain('Domain');
    expect(setter.mock.calls[0]?.[0]).toContain('SameSite=Strict');
  });
});
