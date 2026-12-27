# 2. Storage and API keys

**Status:** accepted, 2026-12-23. Revised 2026-12-24: the AI key moved from a cookie per app to local storage shared by every app

## Decision

Everything stays in the visitor's browser.

| Stored as                                | Readable by         | Holds                                 |
| ---------------------------------------- | ------------------- | ------------------------------------- |
| Cookie `colosseum.preferences`           | Every app           | Theme, color vision mode and language |
| Other cookies, e.g. `erebus.settings`    | One app's subdomain | That app's own data                   |
| Local storage, e.g. `mnemosyne.progress` | One app's subdomain | Data too large for a cookie           |
| Local storage `colosseum.ai`, on the hub | Every app           | One AI provider and key               |

Cookies are the default. Local storage is for data that grows, such as every word someone has learned: a cookie holds about 4 KB and is sent with every request. It is also for anything private, such as the journal in `sophrosyne.journal`, because it is never sent to the host.

## How apps share the key

Browsers send cookies with every request, so a key in a cookie would reach the static host. Local storage is never sent, but belongs to a single origin and cannot be read from a subdomain.

So the key is stored on the hub's origin. Other apps load the hub's `/key-vault/` page in a hidden frame and ask it for the key with `postMessage`. The vault answers only the live apps listed in `apps.ts`, checked by exact origin, and tells open apps when the key changes. This works because every app is on the same site; a page on another domain gets no answer.

On localhost, apps count as separate sites, so in development only the vault asks for the hub's storage through the Storage Access API. Chrome grants it without a prompt. A browser that refuses keeps a separate key per app, on localhost only.

## How apps use the key

Through `askAi` in `ai.ts`, which holds the one model used for each provider. Requests cost the visitor money, so an app says when it makes them, settles what it can by itself, and still works without a key.

## What this does and does not protect

- Keys go straight from the browser to the chosen provider, and to nobody else.
- The interface only ever shows a saved key's last four characters.
- Masking is not encryption: anyone using the same browser profile can find the key with developer tools.
- Any script running on the hub or a live app can read the key. Do not add third-party scripts, and use keys with a low spending limit.

## Limits

- A cookie holds about 4 KB, which is enough for settings and small saves only.
- Safari may delete script-written cookies and local storage after seven days without a visit. An app holding what cannot be made again, such as a journal, offers a backup file.
