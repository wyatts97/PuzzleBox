# Puzzlebox

A free, open-source, self-hosted collection of daily word and logic puzzles. You run it with Docker Compose and install it on phones as an app (PWA). It works offline and syncs scores to a shared leaderboard for your household or friends.

> Not affiliated with, or a copy of, any newspaper's games. Every game has its own name, look and puzzle data. Word lists come from [SCOWL](http://wordlist.aspell.net/).

## Games

| Game | Status | Idea |
|---|---|---|
| **Fiver** | Playable | Find a hidden five-letter word in six guesses |
| **Wordwheel** | Playable | Make 4+ letter words from seven letters; always use the centre |
| Clusters | planned | Sort 16 words into four hidden groups |
| **Four Sides** | Playable | Use all 12 letters around a square in chained words; no two letters in a row from one side |
| Weave | planned | Trace themed words through a letter grid |
| Spots | planned | Place dominoes so every region's rule holds |
| **Pocket Crossword** | Playable | 5×5 daily crossword, filled automatically from open data, with autocheck, check and reveal |
| Sudoku | planned | Classic 9×9 |

## Run it

Needs Docker or a Docker-compatible runtime (Kiri, Podman, OrbStack…). With Kiri, `kiri compose …` and `docker compose …` are interchangeable.

```sh
cp .env.example .env          # then edit the passwords and PUZZLE_SECRET
docker compose up -d --build  # or: kiri compose up -d --build
```

Open http://localhost:4817, or `http://<server-ip>:4817` from another device on your network. If 4817 is taken, set `APP_PORT` in `.env`.

### Getting it onto phones

Any phone browser can play over plain HTTP. Installing it as an app and playing offline are different: browsers only allow those over **HTTPS with a certificate the phone trusts**. Put HTTPS in front of port 4817 with whatever you already use:

1. **Tailscale (simplest):** on the server, run `tailscale serve --bg 4817`. Then open `https://<machine>.<tailnet>.ts.net` on any of your devices. Only devices on your tailnet can reach it. See [Tailscale Serve](https://tailscale.com/kb/1312/serve).
2. **A reverse proxy you already run** (Nginx Proxy Manager, Traefik, Cloudflare Tunnel and so on): point a hostname at `http://<server>:4817`.

Then on the phone, install it from the share or menu: **iOS** Safari, then Share, then *Add to Home Screen*. **Android** Chrome, then *Install app*.

### Configuration (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `APP_PORT` | `4817` | Host port the app is published on |
| `POSTGRES_PASSWORD` | `puzzlebox` | Database password |
| `PUZZLE_SECRET` | `change-me` | Seeds every generator, so your instance has its own puzzle sequence |
| `PUZZLE_TZ` | `UTC` | Server time zone, used to refuse requests for future puzzles |
| `PUZZLE_DAYS_AHEAD` | `14` | Days of puzzles generated in advance |
| `SOURCE_URL` | *(empty)* | Link to the source code of the version you run, shown in Settings (required by the AGPL if you host a modified copy for others) |

Back up the `pgdata` volume to keep leaderboards and history.

## How it works

```
apps/web/          SvelteKit 3 app: pages, API routes, service worker
packages/engine/   Pure TypeScript game rules, generators, verifiers (shared by browser and server)
compose.yaml       app (port 4817) + Postgres
```

- **Daily puzzles** are generated deterministically from `PUZZLE_SECRET` and the date, then **stored** in Postgres (`puzzles` table). Past puzzles stay fixed even if word lists or generators change, and an admin tool can hand-edit future ones later. The server tops up the next 14 days at startup and every 6 hours.
- **The day rolls over at the player's local midnight.** The client asks for its own local date. The server refuses anything more than one day past its own date.
- **Answers stay off the wire where possible.**
  - Wordwheel sends only salted hashes of valid words, which is enough to check a guess offline.
  - Fiver has to unseal its answer on the device to work offline, so a determined player could find it.
  - **Scores are never trusted from the client.** The server replays the submitted guesses or words against the stored solution and computes the score itself. A Fiver result can't be resubmitted.
- **Offline:** all pages are prerendered and precached by the service worker, along with today's and tomorrow's puzzles. Results queue in `localStorage` and sync when the connection returns.
- **Players** are anonymous: a random id on each device plus a display name set in Settings. There are no accounts yet (see roadmap).

## Develop

```sh
npm install
npm test                                   # engine unit tests
docker compose -f compose.dev.yaml up -d   # Postgres on localhost:5433
DATABASE_URL=postgres://puzzlebox:puzzlebox@localhost:5433/puzzlebox npm run dev
npm run check                              # svelte-check / TypeScript
npm run build
```

On Windows PowerShell, set the variable first: `$env:DATABASE_URL="postgres://puzzlebox:puzzlebox@localhost:5433/puzzlebox"; npm run dev`.

`npm run words` rebuilds the word lists in `packages/engine/data/`. `npm run icons` redraws the app icons.

### Adding a game

1. Write the rules in `packages/engine/src/<game>.ts`: a generator that is deterministic per seed, a uniqueness or quality check, a scorer, a verifier and share text. Add unit tests next to it.
2. Register how to build and verify it in `apps/web/src/lib/server/games.ts`.
3. Add a page at `apps/web/src/routes/play/<game>/+page.svelte` and flip `ready: true` in `src/lib/games.ts`.

Notes for the planned games:
- **Spots (domino logic):** generate a random domino tiling, add region rules (sum, all equal, all different, greater or less than), then remove rules while a backtracking or exact-cover solver confirms the solution is still unique.
- **Clusters and Weave:** these need human curation. Add an admin page where puzzles can be drafted (optionally with an AI's help) and scheduled.

### Pocket Crossword data

`npm run words` also runs `packages/engine/scripts/build-crossword.mjs`. It downloads two open datasets once into `packages/engine/.cache/` (about 20 MB, not committed):

- **Answers:** the [Crossword Nexus Collaborative Word List](https://github.com/Crossword-Nexus/collaborative-word-list) (MIT). Only 3–5 letter entries scored 50 or more are used. The filler prefers entries scored 60 or more.
- **Clues:** the most common sense of each answer from [Open English WordNet](https://en-word.net/) 2026 (CC BY 4.0), trimmed to a short phrase. Senses that are crude, offensive or give the answer away are skipped. Answers with no usable definition are dropped.

The result, `data/pocket-words.json`, has about 5,000 clued answers. Each day the server fills one of several symmetric 5×5 block layouts with a deterministic backtracking search, which takes around 20 ms. Clue quality is automatic, so expect some dictionary-flavoured clues. A planned admin page will let you edit them.

To move to a newer WordNet release, change the URL in `SOURCES` at the top of the script and delete `.cache/`. Do not mix in clue sets with non-commercial or unclear licences, or clues copied from published puzzles.

## Roadmap

- [x] Four Sides
- [x] Pocket Crossword (auto-generated clues)
- [ ] Clusters, Sudoku
- [ ] Spots, Weave
- [ ] Hand-edited crossword clues via the admin page
- [ ] Admin page: preview, edit and schedule puzzles
- [ ] Optional sign-in via OIDC (Authelia, Authentik) behind a reverse proxy
- [ ] Archive of past puzzles
- [ ] Larger accepted-guess list for Fiver (currently about 6.5k words) and a maintained profanity list (LDNOOBW)

## License

[GNU AGPL-3.0-or-later](LICENSE). You may use, modify and self-host Puzzlebox freely. If you run a **modified** copy that other people use over a network, you must offer them its source code (AGPL §13). Set `SOURCE_URL` to your fork's repository; Settings → About links to it.

Third-party data keeps its own license: the SCOWL word lists are used via the MIT-licensed `wordlist-english` package under SCOWL's permissive copyright notice. The fonts (IBM Plex Sans and Mono, Space Grotesk, DM Serif Display) are bundled from `@fontsource` packages under the SIL Open Font License 1.1, so the app makes no font requests to third parties.

Pocket Crossword answers come from the Crossword Nexus Collaborative Word List (MIT License, Copyright (c) 2021 Crossword-Nexus). Its clues are adapted from Open English WordNet by John P. McCrae et al., [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): definitions are shortened and lightly edited. The game screen shows the same credit.
