# Development

How PuzzleBox is built, and how to work on it. To run your own copy, start with the [README](../README.md).

## Tech stack

| Layer | Choice |
|---|---|
| App | [SvelteKit 3](https://svelte.dev/docs/kit) with Svelte 5 runes, TypeScript and Vite 8 |
| Server | Node 24 via `@sveltejs/adapter-node`, with JSON API routes in the same app |
| Database | PostgreSQL 17, using the [`postgres`](https://github.com/porsager/postgres) client |
| Puzzle engine | Framework-free TypeScript package with generators, verifiers and scoring, shared by browser and server |
| Offline | SvelteKit service worker: prerendered pages, plus today's and tomorrow's puzzle for every game and level |
| Tests | Vitest for the engine, `svelte-check` for types |
| Deploy | Docker Compose: the app, Postgres and a nightly backup |
| Fonts | Space Grotesk, IBM Plex Sans and Mono, DM Serif Display and Nunito, bundled through `@fontsource` (woff2 only) |

## How it works

```
apps/web/          SvelteKit app: pages, API routes, service worker
packages/engine/   Game rules, generators and verifiers (pure TypeScript, unit tested)
scripts/           Icon generator
compose.yaml       App (port 4817), Postgres and the nightly backup
```

- **Daily puzzles** are generated deterministically from `PUZZLE_SECRET` and the date. They're stored in Postgres, so past puzzles never change. The server tops up the next 14 days at startup and every 6 hours.
- **Puzzles are made in a worker thread,** because a hard one can take seconds and the server has to keep answering meanwhile. The thread starts when there's something to make and stops after a quiet minute. The server doesn't wait for the top-up before it starts answering.
- **Saved puzzles come first.** Opening the app saves today's and tomorrow's puzzles (`apps/web/src/lib/offline.ts`). The service worker answers with the saved copy straight away and fetches a newer one for next time.
- **The day rolls over at each player's local midnight.** The server refuses requests for anything more than a day ahead of its own date.
- **Scores are never trusted from the client.** The server replays the submitted moves against the stored solution and works out the score itself.
- **Answers stay off the network where possible.** Wordwheel and Four Sides send only salted hashes of the valid words, which is enough to check a guess offline.
- **Players are anonymous:** each device gets a random ID, plus a display name set in Settings. That ID is a secret: it's all a device needs to post results, so the server never shows one player's ID to another.
- **Accounts are optional** and off unless `ACCOUNTS_ENABLED` is set. An account is a username and a PBKDF2 password hash that lead to a player. Signing in hands the device that player's ID, so there are no sessions or cookies, and a device stays signed in until someone signs out on it. Streaks, stats and finished boards are merged by `packages/engine/src/progress.ts` on both sides, and games still save to the device first, so everything works offline.
- **The admin page** (`/admin`) is off unless `ADMIN_PASSWORD` is set. `hooks.server.ts` guards every route under `/admin`, API included, so a new one is protected without doing anything. Changes must be JSON from the same origin. Sessions are stored as hashes that include the password.
- **Swapped puzzles:** `puzzles.swaps` picks the next puzzle made for that day. If the old one was already out, its solution is kept in `puzzles.replaced` so late results still verify, and the puzzle API sends `replaced` so devices drop progress on the old one (`apps/web/src/lib/api.ts`).

## Working on it

```sh
npm install
npm test                                   # engine unit tests
docker compose -f compose.dev.yaml up -d   # Postgres on localhost:5433
DATABASE_URL=postgres://puzzlebox:puzzlebox@localhost:5433/puzzlebox npm run dev
npm run check                              # type-check
npm run build
```

Set `ACCOUNTS_ENABLED=true` as well to work on accounts, and `ADMIN_PASSWORD` to work on the admin page.

In PowerShell, set the variable first: `$env:DATABASE_URL="postgres://puzzlebox:puzzlebox@localhost:5433/puzzlebox"; npm run dev`.

| Command | What it does |
|---|---|
| `npm run words` | Rebuilds every word list in `packages/engine/data/`, including crossword answers and clues, and the categories for Clusters and Weave |
| `npm run icons` | Redraws the light and dark app icons, the dark icon's manifest and `docs/logo*.svg` |

### Adding a game

1. Write the rules in `packages/engine/src/<game>.ts`: a deterministic generator, a verifier, scoring and share text. Add unit tests next to it.
2. Register how to verify it in `apps/web/src/lib/server/games.ts` and how to build it in `builders.ts` beside it. Only the worker thread loads `builders.ts`, so never import it from the app.
3. Add a page at `apps/web/src/routes/play/<game>/+page.svelte`, then set `ready: true` in `apps/web/src/lib/games.ts`.

Use the shared `Icon.svelte` component for any icon. The app uses SVG icons only, never emoji.

### Crossword data

Every answer and its clue is kept in [`packages/engine/bank/crossword-clues.txt`](../packages/engine/bank/crossword-clues.txt), one per line. There are about 5,000, written with Claude for this project. To change a clue, edit the line and run `npm run words`, which stops if a clue gives its answer away or an answer is listed twice. Puzzles already in the database get the new wording when the app restarts.

Each answer also has a score from the [Crossword Nexus Collaborative Word List](https://github.com/Crossword-Nexus/collaborative-word-list), so grids lean towards livelier words. Each day the server fills one of seven symmetric 5×5 layouts with a backtracking search. Answers that clash, such as "cow" and "cows", or a clue that mentions another answer, never share a grid.

`npm run words` downloads that list and WordNet (used by Clusters) once into `packages/engine/.cache/`, which isn't committed.

### Clusters and Weave

Both games make their own puzzles, with no AI model and nothing to download while running. They draw on
[`packages/engine/bank/categories.txt`](../packages/engine/bank/categories.txt), a plain text file with one category per line. The notes at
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

Puzzles already in the database stay as they are. New ones use the updated bank. You can add, change or remove categories at any time: the app looks at what past puzzles used, so new themes come up first and recent ones don't come back early.

Fiver's answers work the same way, from [`packages/engine/bank/fiver-answers.txt`](../packages/engine/bank/fiver-answers.txt).

### Repeats

The other generated word games look at past puzzles too:

- **Wordwheel** uses every set of letters once, about two years' worth, before one comes back.
- **Four Sides** keeps the same twelve letters away for two years and a solution word for six months.
- **Pocket Crossword** holds an answer back for 30 days and never repeats a whole grid.

### Adding Weave themes

Themes that only Weave uses go in [`packages/engine/bank/weave-themes.txt`](../packages/engine/bank/weave-themes.txt), one per line. Clusters needs complete lists to be sure a puzzle has one answer, so its categories stay in `categories.txt`.

To add several at once, put them in a JSON file and run `npm run words`, then `npm run add-weave -- themes.json`. It skips any theme that repeats another, gives away an answer or doesn't make clean test grids, and says why. The format is at the top of [`add-weave.mjs`](../packages/engine/scripts/add-weave.mjs).

### Updating the sources

To update WordNet, change the URL in `SOURCES` at the top of the script and delete `.cache/`. Only add clue sets with clear open licences.
