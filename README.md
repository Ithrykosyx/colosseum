# Colosseum

A home for my hobby projects: one interactive space where the things I've built over the years, and the things I want to build next, live together.

Colosseum lives at [ithrykosyx.com](https://ithrykosyx.com), where it will also link to the rest of my digital footprint.

## Intent

- **Gather** the apps I've worked on over the years, adding each one as I regain access to it.
- **Build** new projects here as the ideas come.
- **Make it interactive**, so projects can be used and played, not just listed.

## First projects

| Project                          | What it is                                                        | Plan                             |
| -------------------------------- | ----------------------------------------------------------------- | -------------------------------- |
| Wallpapers, as Prometheus        | Wallpapers from palettes, flags, patterns and formulas            | First version is here; expand it |
| Vocabulary game, as Mnemosyne    | Define words, name them, or find one for a meaning                | First version is here; expand it |
| DARkness, as Erebus              | A horror game: find a way up or down out of a dark, shifting cave | First version is here; expand it |
| Goals and journal, as Sophrosyne | Set goals, mark each day, and write down what helped              | First version is here; expand it |
| Strategy game, as Pallas         | Carcassonne and Catan that turn into Risk, devised with my uncle  | First version is here; expand it |
| Boom Blox, as Vulcan             | Hurl red-hot hammers at towers and castles, alone or in turns     | First version is here; expand it |
| Trivia, named for Hecate         | A quiz for family and friends, each on their own phone            | First version is here; expand it |

## Status

Early days. The hub, the shared component library, the horror game Erebus, the wallpaper maker Prometheus, the word game Mnemosyne, the journal Sophrosyne, the strategy game Pallas, the demolition game Vulcan and the quiz Trivia are online. This is the immediate intent, and I expect it to grow and change over time.

## Running it

Needs [Node.js](https://nodejs.org) 26 or later and [Corepack](https://github.com/nodejs/corepack), which fetches the right version of Yarn.

```sh
yarn install
yarn dev
```

| Address                           | What it opens          |
| --------------------------------- | ---------------------- |
| http://localhost:7777/            | The hub                |
| http://prometheus.localhost:7777/ | Prometheus             |
| http://mnemosyne.localhost:7777/  | Mnemosyne              |
| http://sophrosyne.localhost:7777/ | Sophrosyne             |
| http://pallas.localhost:7777/     | Pallas                 |
| http://vulcan.localhost:7777/     | Vulcan                 |
| http://trivia.localhost:7777/     | Trivia                 |
| http://erebus.localhost:7777/     | Erebus, on a subdomain |

Trivia and Pallas are played together in rooms. To join one from a phone on the same Wi-Fi, open `http://<this computer's address>:7777/trivia/` or `/pallas/` on it, followed by the room code. The host of a Trivia game has to use this computer, as the AI key is only shared with `localhost` addresses.

| Folder          | What is in it                                                   |
| --------------- | --------------------------------------------------------------- |
| `apps/site`     | The hub in `src/hub`, each app in its own folder, and all pages |
| `packages/ui`   | Components, icons, themes and the quick-access bar              |
| `packages/core` | App list, storage, preferences, AI keys and translations        |
| `docs/adr`      | Why things are the way they are                                 |

## Putting it online

```sh
yarn deploy
```

This builds the site and publishes it to Cloudflare, for whoever is signed in with `yarn workspace @colosseum/site wrangler login`. [ADR 8](docs/adr/0008-hosting-on-cloudflare.md) says how it is hosted.

Before changing anything, read [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE): take the code and build on it as you like.
