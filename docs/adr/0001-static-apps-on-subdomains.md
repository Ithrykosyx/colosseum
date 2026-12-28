# 1. Static apps on subdomains

**Status:** accepted, 2026-12-23. Revised 2026-12-24: one Next.js project instead of one per app

## Decision

Colosseum is one Next.js project, `apps/site`, exported as static files. The hub is served from `ithrykosyx.com` and each app from its own subdomain, such as `erebus.ithrykosyx.com`. An app's `id` is its subdomain and its route folder. Shared code lives in two packages: `core` (no visuals) and `ui`.

## Why

- **Subdomains.** Separate origins give each app its own cookies.
- **One project.** One dev server, port and build serve every app. Next.js splits code by route, so visiting one app does not download another. The cost is that apps are deployed together.
- **Next.js and React.** They export to static files today, and can grow a server later without a rewrite.
- **No Ruby for now.** In a browser-only project there is nothing for it to do. It becomes a real option when something needs a server.
- **Not every app must use this stack.** An app only has to be static files on a subdomain, though one that skips `packages/ui` must provide quick access itself.

## Erebus is rewritten rather than exported from Godot

DARkness uses Godot's Forward+ renderer, which [Godot cannot run in a browser](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html). An export would first need moving to the Compatibility renderer, and would still leave languages, color vision modes and cookies on the far side of a bridge. The game is mostly ray casting and one point shader, so it was ported to TypeScript with three.js. `three-mesh-bvh` replaces Godot's physics.

## Consequences

- An export has no server, so the static host must route by hostname: `<id>.ithrykosyx.com/*` serves the export's `/<id>/*`, except `/_next/*` and `/brand/*` (the icons and manifests), which are the same on every hostname. The dev server does the same in `next.config.ts`. GitHub Pages cannot do this. [ADR 8](0008-hosting-on-cloudflare.md) says who does.
- Local addresses mirror the real ones: `localhost:7777` for the hub and `<id>.localhost:7777` for each app. Browsers count these as separate sites, so preferences are saved per app locally, and the key vault has to ask for shared storage (see [ADR 2](0002-storage-and-api-keys.md)).
- Two dependencies are held back until their lint plugins catch up. `.github/dependabot.yml` says which and why.
