export const ROOT_DOMAIN = 'ithrykosyx.com';

/** Every app in the colosseum. A live app's `id` is also its subdomain and its route folder. */
const REGISTRY = [
  { id: 'erebus', status: 'live' },
  { id: 'prometheus', status: 'live' },
  { id: 'mnemosyne', status: 'live' },
  { id: 'sophrosyne', status: 'live' },
  { id: 'pallas', status: 'live', rooms: true },
  { id: 'vulcan', status: 'live' },
  { id: 'trivia', status: 'live', rooms: true },
] as const;

export type AppId = (typeof REGISTRY)[number]['id'];
export interface LiveApp {
  id: AppId;
  status: 'live';
  /** Whether people meet in rooms, each at the app's address followed by its code. */
  rooms?: true;
}
export type App = LiveApp | { id: AppId; status: 'planned' };
export const APPS: readonly App[] = REGISTRY;

const isDev = process.env.NODE_ENV === 'development';

const SCHEME = isDev ? 'http' : 'https';
/** The hub's host, whose subdomains are the apps. */
const ROOT_HOST = isDev ? 'localhost:7777' : ROOT_DOMAIN;

export const LIVE_APPS: readonly LiveApp[] = APPS.filter((app) => app.status === 'live');
export const HUB_URL = `${SCHEME}://${ROOT_HOST}/`;

export function appUrl(app: LiveApp): string {
  return `${SCHEME}://${app.id}.${ROOT_HOST}/`;
}
