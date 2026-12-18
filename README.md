<p align="center">
  <img src="docs/logo.svg" alt="Puzzlebox logo" width="112" height="112">
</p>

<h1 align="center">Puzzlebox</h1>

<p align="center">
  A free, self-hosted app of bite-sized daily brain teasers.<br>
  Word games, a mini crossword and more: a fresh set every day, on your own server.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-121212?style=flat-square"></a>
  <img alt="Self-hosted with Docker Compose" src="https://img.shields.io/badge/self--hosted-Docker%20Compose-b3122b?style=flat-square">
  <img alt="Installable PWA" src="https://img.shields.io/badge/PWA-offline%20ready-121212?style=flat-square">
</p>

<p align="center">
  <a href="#quickstart">Quickstart</a> ·
  <a href="#games">Games</a> ·
  <a href="#tech-stack">Tech stack</a> ·
  <a href="#development">Development</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

---

## Features

- **New puzzles every day** at each player's local midnight. They're generated automatically, so there's nothing to curate.
- **Install it like an app** on iPhone and Android (PWA). It works offline and syncs when you reconnect.
- **Leaderboards for your household or friends.** Every score is checked on the server, so nobody can fake one.
- **Streaks and stats** for every game, kept on each device.
- **Two themes:** Ink Classic, with clean square edges, and Cozy Modern, with rounded tiles and soft pastels. Both come in light and dark.
- **Private by default:** no accounts, no ads, no tracking, and no third-party requests. Fonts are bundled with the app.
- **Open data only:** word lists and clues come from openly licensed sources (see [Credits](#license-and-credits)).

## Games

| Game | Status | How it plays |
|---|---|---|
| **Fiver** | Playable | Find the hidden five-letter word in six guesses |
| **Wordwheel** | Playable | Make words of four or more letters from seven, always using the centre letter |
| **Four Sides** | Playable | Use all 12 letters around a square in chained words, never two letters in a row from the same side |
| **Pocket Crossword** | Playable | A 5×5 mini crossword, with autocheck, check and reveal when you're stuck |
| **Sudoku** | Playable | Classic 9×9: easy, medium and hard every day, each solvable by logic alone, with notes, undo, autocheck and reveal |
| **Spots** | Playable | Place every domino so each region's rule holds: a sum, under or over a number, all the same, or all different. Easy, medium and hard every day, with drag and drop |
| **Clusters** | Playable | Sort 16 words into four hidden groups, with decoys that look like they belong elsewhere |
| **Weave** | Playable | Trace themed words through a letter grid until every letter is used |

## Quickstart

You need Docker, or any Docker-compatible runtime such as Podman, OrbStack or Kiri.

```sh
git clone https://github.com/wyatts97/PuzzleBox.git
cd PuzzleBox
cp .env.example .env          # set POSTGRES_PASSWORD and PUZZLE_SECRET
docker compose up -d --build
```

Open **http://localhost:4817**. From another device on your network, use `http://<server-ip>:4817`.

The first build downloads the crossword word data, about 20 MB. Later builds reuse it.

### Configuration

All settings live in `.env`:

| Variable | Default | Purpose |
|---|---|---|
| `APP_PORT` | `4817` | Port the app is published on |
| `POSTGRES_PASSWORD` | `puzzlebox` | Database password |
| `PUZZLE_SECRET` | `change-me` | Seeds every puzzle generator, so your server gets its own sequence of puzzles |
| `PUZZLE_TZ` | `UTC` | Server time zone. Requests for puzzles more than a day ahead are refused. |
| `PUZZLE_DAYS_AHEAD` | `14` | How many days of puzzles to generate in advance |
| `SOURCE_URL` | *(empty)* | Link to your copy's source code, shown in Settings. The AGPL requires it if you host a modified copy for other people. |

Back up the `pgdata` Docker volume to keep leaderboards and results.

> [!IMPORTANT]
> Postgres sets its password only once, when it first creates the `pgdata` volume. Set `POSTGRES_PASSWORD` in `.env` **before** the first `docker compose up`.

### Troubleshooting

**`password authentication failed for user "puzzlebox"`:** the database volume was created with a different `POSTGRES_PASSWORD` than the one in `.env` now, for example when the first start used the default. Keep your data and set the database to the current password, then restart the app:

```sh
docker compose exec db sh -c 'psql -U puzzlebox -d puzzlebox -c "ALTER USER puzzlebox PASSWORD '"'"'$POSTGRES_PASSWORD'"'"'"'
docker compose restart app
```

Any characters are fine in the password, including `@ / % # +`.

**The installed app doesn't show an update:** the app checks for a new version each time you open it or bring it back to the front. Game pages then show a **Reload** prompt; the home page reloads by itself. The server tells CDNs and tunnels (Cloudflare and the like) not to keep old copies of the files that announce updates. If you upgraded from a version older than that, Cloudflare may still hold the old copy for up to four hours: purge the cache for your domain in the Cloudflare dashboard, or wait, then close and reopen the app.

### Install on your phone

Any phone browser can play over plain HTTP. **Installing the app and playing offline need HTTPS** with a certificate the phone trusts. Put HTTPS in front of port 4817:

- **Tailscale (simplest):** on the server, run `tailscale serve --bg 4817`. Then open `https://<machine>.<tailnet>.ts.net` on any of your devices. Only devices on your tailnet can reach it.
- **A reverse proxy you already use**, such as Nginx Proxy Manager, Traefik or Cloudflare Tunnel: point a hostname at `http://<server>:4817`.

Then add it to your home screen:
- **iPhone:** in Safari, tap Share, then *Add to Home Screen*.
- **Android:** in Chrome, tap *Install app*.

## Tech stack

| Layer | Choice |
|---|---|
| App | [SvelteKit 3](https://svelte.dev/docs/kit) with Svelte 5 runes, TypeScript and Vite 8 |
| Server | Node 24 via `@sveltejs/adapter-node`, with JSON API routes in the same app |
| Database | PostgreSQL 17, using the [`postgres`](https://github.com/porsager/postgres) client |
| Puzzle engine | Framework-free TypeScript package with generators, verifiers and scoring, shared by browser and server |
| Offline | SvelteKit service worker: prerendered pages plus today's and tomorrow's puzzles, precached |
| Tests | Vitest for the engine, `svelte-check` for types |
| Deploy | Docker Compose: the app and Postgres, nothing else |
| Fonts | Space Grotesk, IBM Plex Sans and Mono, and DM Serif Display, bundled through `@fontsource` |

## How it works

```
apps/web/          SvelteKit app: pages, API routes, service worker
packages/engine/   Game rules, generators and verifiers (pure TypeScript, unit tested)
scripts/           Icon generator
compose.yaml       App (port 4817) and Postgres
```

- **Daily puzzles** are generated deterministically from `PUZZLE_SECRET` and the date. They're stored in Postgres, so past puzzles never change. The server tops up the next 14 days at startup and every 6 hours.
- **The day rolls over at each player's local midnight.** The server refuses requests for anything more than a day ahead of its own date.
- **Scores are never trusted from the client.** The server replays the submitted moves against the stored solution and works out the score itself.
- **Answers stay off the network where possible.** Wordwheel and Four Sides send only salted hashes of the valid words, which is enough to check a guess offline.
- **Players are anonymous:** each device gets a random ID, plus a display name set in Settings.

## Development

```sh
npm install
npm test                                   # engine unit tests
docker compose -f compose.dev.yaml up -d   # Postgres on localhost:5433
DATABASE_URL=postgres://puzzlebox:puzzlebox@localhost:5433/puzzlebox npm run dev
npm run check                              # type-check
npm run build
```

In PowerShell, set the variable first: `$env:DATABASE_URL="postgres://puzzlebox:puzzlebox@localhost:5433/puzzlebox"; npm run dev`.

| Command | What it does |
|---|---|
| `npm run words` | Rebuilds every word list in `packages/engine/data/`, including crossword answers and clues, and the categories for Clusters and Weave |
| `npm run icons` | Redraws the app icons and `docs/logo.svg` |

### Adding a game

1. Write the rules in `packages/engine/src/<game>.ts`: a deterministic generator, a verifier, scoring and share text. Add unit tests next to it.
2. Register how to build and verify it in `apps/web/src/lib/server/games.ts`.
3. Add a page at `apps/web/src/routes/play/<game>/+page.svelte`, then set `ready: true` in `apps/web/src/lib/games.ts`.

Use the shared `Icon.svelte` component for any icon. The app uses SVG icons only, never emoji.

### Crossword data

`npm run words` runs `packages/engine/scripts/build-crossword.mjs`. It downloads two open datasets once into `packages/engine/.cache/`, which isn't committed:

- **Answers:** the [Crossword Nexus Collaborative Word List](https://github.com/Crossword-Nexus/collaborative-word-list). It uses 3–5 letter entries scored 50 or higher, and prefers those scored 60 or higher.
- **Clues:** the most common meaning of each answer from [Open English WordNet](https://en-word.net/), shortened to a phrase. Crude or offensive meanings, and ones that give the answer away, are skipped.

That produces about 5,000 clued answers. Each day the server fills one of seven symmetric 5×5 layouts with a backtracking search that takes about 20 ms. Clues are automatic, so some read like dictionary definitions until clue editing arrives.

### Clusters and Weave

Both games make their own puzzles, with no AI model and nothing to download while running. They draw on
[`packages/engine/bank/categories.txt`](packages/engine/bank/categories.txt), a plain text file with one category per line. The notes at
the top explain the format.

`build-categories.mjs` turns the bank into data. It also finds wordplay groups by rule ("___ ball", hidden words, palindromes) and
uses WordNet to spot words that would fit a category without being listed. The generators then do the checking:

- **Clusters** picks four categories that share some words, so there are decoys, and keeps a board only if its sixteen words can be
  split exactly one way. A category waits at least 11 days before it can come back.
- **Weave** cuts the grid into paths that never cross, writes the theme's words along them, and rejects grids that hide a theme word
  that isn't an answer. Themes rotate, so one only comes back once they've all been used.

The checks are only as good as the bank. If a puzzle seems to have two answers, add the missing word to the category's `!also` line.
To see what your changes produce:

```bash
npm run words
npm run preview -- clusters 10
npm run preview -- weave 5
```

Puzzles already in the database stay as they are. New ones use the updated bank.

### Updating the sources

To update WordNet, change the URL in `SOURCES` at the top of the script and delete `.cache/`. Only add clue sets with clear open licences.

## Roadmap

- [x] Fiver, Wordwheel, Four Sides, Pocket Crossword
- [x] Sudoku and Spots
- [x] Clusters and Weave, generated automatically from a category bank
- [x] Theme picker with Ink Classic and Cozy Modern (see [docs/design.md](docs/design.md))
- [ ] Admin page to preview, edit and schedule puzzles, including crossword clues
- [ ] Archive of past puzzles
- [ ] Optional sign-in through OIDC (Authelia, Authentik) behind a reverse proxy
- [ ] A larger list of accepted Fiver guesses, and a maintained profanity list

## License and credits

Puzzlebox is licensed under the [GNU AGPL-3.0-or-later](LICENSE). You're free to use, modify and self-host it. If you run a **modified** copy that other people use over a network, you must offer them its source code (AGPL §13). Point `SOURCE_URL` at your fork; Settings → About links to it.

Third-party data and assets keep their own licences:

- **Word lists:** [SCOWL](http://wordlist.aspell.net/), via the MIT-licensed `wordlist-english` package.
- **Crossword answers:** [Crossword Nexus Collaborative Word List](https://github.com/Crossword-Nexus/collaborative-word-list), MIT License, Copyright (c) 2021 Crossword-Nexus.
- **Crossword clues:** adapted from [Open English WordNet](https://en-word.net/) by John P. McCrae et al., under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Definitions are shortened and lightly edited. The game screen shows the same credit. Clusters also uses its word relationships to check that puzzles are fair.
- **Fonts:** IBM Plex Sans and Mono, Space Grotesk, DM Serif Display and Nunito, under the SIL Open Font License 1.1, bundled through `@fontsource`.
