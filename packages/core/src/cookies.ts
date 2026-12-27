import { ROOT_DOMAIN } from '@colosseum/core/apps';

export interface CookieOptions {
  /** Share with every subdomain. Otherwise the cookie belongs to the current host only. */
  shared: boolean;
  maxAgeDays: number;
}

/** The `Domain` attribute that reaches every app, or null off the real site (e.g. localhost). */
export function sharedDomain(hostname: string): string | null {
  return hostname === ROOT_DOMAIN || hostname.endsWith(`.${ROOT_DOMAIN}`) ? ROOT_DOMAIN : null;
}

export function readCookie(name: string): string | null {
  const prefix = `${name}=`;
  const entry = document.cookie.split('; ').find((part) => part.startsWith(prefix));
  if (entry === undefined) return null;
  try {
    return decodeURIComponent(entry.slice(prefix.length));
  } catch {
    return null;
  }
}

export function writeCookie(name: string, value: string, options: CookieOptions): void {
  const domain = options.shared ? sharedDomain(location.hostname) : null;
  document.cookie = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'SameSite=Strict',
    `Max-Age=${Math.round(options.maxAgeDays * 86_400)}`,
    ...(domain === null ? [] : [`Domain=${domain}`]),
    ...(location.protocol === 'https:' ? ['Secure'] : []),
  ].join('; ');
}

export function deleteCookie(name: string, options: Pick<CookieOptions, 'shared'>): void {
  writeCookie(name, '', { ...options, maxAgeDays: 0 });
}
