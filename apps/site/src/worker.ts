import { LIVE_APPS, ROOT_DOMAIN } from '@colosseum/core/apps';
import { readCode } from '@colosseum/core/rooms';

/** The static export, which Cloudflare looks files up in by path alone. */
export interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
}

const IDS: ReadonlySet<string> = new Set(LIVE_APPS.map(({ id }) => id));
const WITH_ROOMS: ReadonlySet<string> = new Set(
  LIVE_APPS.filter(({ rooms }) => rooms).map(({ id }) => id),
);

const PROTECTION = {
  // Only the colosseum may show its own pages in a frame, which the key vault depends on.
  'Content-Security-Policy': `frame-ancestors https://${ROOT_DOMAIN} https://*.${ROOT_DOMAIN}`,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

/** Gives each app its subdomain: `erebus.<domain>/*` is the export's `/erebus/*`. See ADR 8. */
const worker = {
  async fetch(request: Request, { ASSETS }: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname === `www.${ROOT_DOMAIN}`) {
      url.hostname = ROOT_DOMAIN;
      return Response.redirect(url.href, 301);
    }

    // An app opened as a folder would keep its saves apart from those on its subdomain.
    const [, folder = '', ...rest] = url.pathname.split('/');
    if (IDS.has(folder)) {
      url.hostname = `${folder}.${ROOT_DOMAIN}`;
      url.pathname = `/${rest.join('/')}`;
      return Response.redirect(url.href, 301);
    }

    const app = url.hostname.replace(`.${ROOT_DOMAIN}`, '');
    // A room has no file of its own: the app reads its code from the address.
    const isRoom = WITH_ROOMS.has(app) && rest.join('') === '' && readCode(folder) !== null;
    if (IDS.has(app)) url.pathname = isRoom ? `/${app}/` : `/${app}${url.pathname}`;
    const found = await ASSETS.fetch(new Request(url, request));
    const response = new Response(found.body, found);
    for (const [name, value] of Object.entries(PROTECTION)) response.headers.set(name, value);
    return response;
  },
};

export default worker;
