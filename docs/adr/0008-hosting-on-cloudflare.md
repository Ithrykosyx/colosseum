# 8. Hosting on Cloudflare

**Status:** accepted, 2026-12-27

## Decision

The static export is served by [Cloudflare Workers static assets](https://developers.cloudflare.com/workers/static-assets/), on the free plan, from the account that holds `ithrykosyx.com`. `yarn deploy` builds and publishes it. `apps/site/wrangler.json` holds the settings.

A Worker of a few lines, `apps/site/src/worker.ts`, does the routing that [ADR 1](0001-static-apps-on-subdomains.md) asks of a host:

- `<id>.ithrykosyx.com/*` serves the export's `/<id>/*`.
- `<id>.ithrykosyx.com/<room code>` serves the app itself, if it has rooms ([ADR 9](0009-rooms-in-any-app.md)).
- Every page has one address. `www` leads to the hub, and `ithrykosyx.com/<id>/` to the app's subdomain. Otherwise saves made at one address would be missing at the other.
- Pages may only be shown in a frame by the colosseum itself, because the key vault is a page that is.

It keeps nothing and knows nothing about visitors, so this is still a site without a server.

## Why

- **The domain is there already.** Cloudflare makes the DNS records and certificates by itself.
- **It can route by hostname,** which GitHub Pages cannot.
- **It costs nothing.** Files under `/_next` and `/brand` are served without the Worker, are free and have no limit. Everything else counts towards 100,000 requests a day.
- **Not a server of our own with containers,** such as EasyPanel on a rented machine. That costs money and needs updates, only to hand out files. It becomes sensible once something needs a program that keeps running. The domain can stay where it is then, too.

## Consequences

- A new app needs its address in `wrangler.json`. Cloudflare has no wildcard for this, and a test fails if one is missing.
- What people saved on localhost stays there, as the browser counts it as another site.
- After more than 100,000 requests in a day, pages stop opening until midnight UTC.
- `wrangler dev` shows every request as one to the hub while the settings have `routes`, so subdomains can only be tried with a copy that has none.
