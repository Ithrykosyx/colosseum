# Working on Colosseum

These rules apply to everyone who changes this repository, people and AI agents alike.

## Red, then green

1. Write a test that describes the behavior you want, and run it. It must **fail**, and for the reason you expect.
2. Make the change.
3. Run the test again. It must **pass**, along with every other test.

A bug fix starts with a test that reproduces the bug. If something cannot be tested automatically, such as how a scene looks, say so in the pull request and describe how you checked it. Test behavior, edges and failures; skip tests that only repeat the implementation.

## The baseline

`master` always passes every check below. CI runs them all, and a change that breaks one is not finished.

| Command              | What it protects                                              |
| -------------------- | ------------------------------------------------------------- |
| `yarn format:check`  | Formatting (`yarn format` fixes it)                           |
| `yarn lint`          | Code quality, accessibility and the rules on this page        |
| `yarn typecheck`     | Types                                                         |
| `yarn i18n:check`    | Every string is translated, and no translation is out of date |
| `yarn test:coverage` | Behavior, with a coverage report; coverage should not go down |
| `yarn build`         | The site still exports as static files                        |

Do not lower the baseline to get a change through. An `eslint-disable` needs a comment giving the reason.

## House rules

- **No server.** The site is a static export. Anything that needs a backend needs an ADR first.
- **Storage stays in the browser.** Use a cookie, through `createCookieStore`, and `createLocalStore` only for what outgrows one. Each app keeps its own, named `<app>.<thing>`. Two things are shared by every app: display preferences, and the AI key behind `keyVault.ts`. See [ADR 2](docs/adr/0002-storage-and-api-keys.md).
- **AI calls** go through `askAi`, use the visitor's own key, and always have a way to carry on without one.
- **No text in components.** Text shown to people lives in `packages/core/src/messages/en.json`.
- **No icon libraries.** Every image is an SVG drawn for its purpose, in `packages/ui/src/icons`.
- **Reuse before you build.** Shared components live in `packages/ui` and must appear in the component library at `/components`. A test checks this.
- **People meet in rooms** through `apps/site/src/rooms`, and an app that has them says so in
  `apps.ts`. See [ADR 9](docs/adr/0009-rooms-in-any-app.md).
- **Rules look alike everywhere.** The rules of a game are written on a `Scroll` in a `Drawer`, behind
  the colored `QuestionIcon`.
- **Accessible from the start.** Everything works by keyboard, in both themes and every color vision mode, and with reduced motion. Color is never the only signal.
- **Imports** use `@/` inside `apps/site` and `@colosseum/…` for shared packages, never `./` or `../`.
- **Comments** say what or why in three lines or fewer. Delete dead code.

## Adding or changing text

1. Edit `en.json`.
2. Update `es.json`, `fr.json`, `sv.json` and `ja.json` to match. AI agents do this as part of the same change. Japanese is written without furigana.
3. Run `yarn i18n:stamp`, which records that the translations match the English.

`yarn i18n:check` fails if step 2 or 3 was missed.

## Adding an app

1. Add it to `packages/core/src/apps.ts`, and to every message file under `apps`. Its `id` becomes its subdomain.
2. Draw its icon in `packages/ui/src/icons/appIcons.tsx`.
3. Put its code in `apps/site/src/<id>` and its pages in `apps/site/src/app/<id>`, following `erebus`. `RootDocument` supplies quick access, languages, themes and color vision modes.
4. Add its address to `routes` in `apps/site/wrangler.json`, so that it can be reached online.

Significant decisions are recorded in [`docs/adr`](docs/adr).
