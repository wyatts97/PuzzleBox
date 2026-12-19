<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/hero-dark.png">
    <img src="docs/hero.png" alt="PuzzleBox: 100% free, self-hosted, daily mini games. Two phones show the homepage, one in the Ink Classic theme and one in Cozy Modern.">
  </picture>
</p>

<p align="center">
  <a href="#the-games">Games</a> ·
  <a href="#get-started">Get started</a> ·
  <a href="#install-on-your-phone">Install on your phone</a> ·
  <a href="#accounts-optional">Accounts</a> ·
  <a href="docs/hosting.md">Hosting guide</a>
</p>

PuzzleBox is a set of small daily puzzles: word games, a mini crossword, sudoku and more. You run it on your own computer or home server, and everyone you share it with gets the same fresh puzzles each day. There are no ads, no tracking and nothing to pay for.

## Why you'll like it

- **New puzzles every day.** They arrive at midnight and are made automatically, so there's nothing to manage.
- **Play together.** Daily, weekly and all-time leaderboards for your family or friends. Every score is checked on the server.
- **Works like an app.** Add it to your phone's home screen and play offline: today's and tomorrow's puzzles are saved for every game. Results sync when you're back online.
- **Yours to style.** Pick from two themes, Ink Classic and Cozy Modern, each in light and dark, with a high-contrast option. There's a light and a dark app icon too.
- **Never miss one.** Every past puzzle is in the archive, and streaks and stats are kept for each game.
- **Private.** Nobody needs an account, and the app never contacts outside services while you play.

## The games

| Game | How it plays |
|---|---|
| **Fiver** | Find the hidden five-letter word in six guesses |
| **Wordwheel** | Make as many words as you can from seven letters, always using the one in the middle |
| **Clusters** | Sort 16 words into four hidden groups, and watch out for decoys |
| **Four Sides** | Chain words around a square until you've used all 12 letters |
| **Weave** | Trace themed words through a grid until every letter is used |
| **Spots** | Place dominoes so that every region's rule holds. Easy, medium and hard |
| **Pocket Crossword** | A 5×5 crossword, with hints if you get stuck |
| **Sudoku** | The classic 9×9. Easy, medium and hard, and never any guessing |

## Get started

You need a computer that stays on while people play, with [Git](https://git-scm.com/downloads) and [Docker](https://docs.docker.com/get-started/get-docker/) installed.

**1. Download PuzzleBox**

```sh
git clone https://github.com/wyatts97/PuzzleBox.git
cd PuzzleBox
cp .env.example .env
```

**2. Choose your settings**

Open the new `.env` file in a text editor and change these two lines:

| Setting | What to put |
|---|---|
| `POSTGRES_PASSWORD` | Any password. It protects the database, and you won't need to type it again. **Set it before the first start,** because changing it later takes extra steps. |
| `PUZZLE_SECRET` | Any random text. It gives your server its own puzzles. |

While you're there, set `PUZZLE_TZ` to your [time zone](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones#List). The rest can stay as it is. The [hosting guide](docs/hosting.md#all-settings) explains every setting.

**3. Start it**

```sh
docker compose up -d --build
```

The first start takes a few minutes. Then open **http://localhost:4817** and play. On another device on your network, use `http://<your-computer's-IP-address>:4817`.

### Updating

```sh
git pull
docker compose up -d --build
```

Puzzles, scores and streaks are kept.

## Install on your phone

You can play in any phone browser right away. To install PuzzleBox as an app and play offline, it needs a secure (HTTPS) address. Two ways to get one:

- **[Tailscale](https://tailscale.com/) (simplest).** It's a private network for your own devices. Install it on the server and your phone, then run `tailscale serve --bg 4817` on the server. It shows you the address to open.
- **A reverse proxy you already use,** such as Nginx Proxy Manager, Traefik or Cloudflare Tunnel. Point a hostname at `http://<server>:4817`.

Open that address on your phone, pick the light or dark icon under **Settings → App icon**, then:

- **iPhone or iPad:** in Safari, tap Share, then *Add to Home Screen*.
- **Android:** in Chrome, tap *Install app*.

Choose the icon first: an iPhone keeps the one it was installed with until you remove the app and add it again. Removing it also deletes the progress saved in the app, unless you're signed in to an account.

## Accounts (optional)

Normally, streaks and stats stay on the device you play on. If people want the same progress on their phone and laptop, turn on accounts in `.env`:

```ini
ACCOUNTS_ENABLED=true
```

Then run `docker compose up -d`. Players can now create an account in Settings with just a username and password, no email. What they've already played comes along, and everyone else can keep playing without one.

Accounts are off by default. The [hosting guide](docs/hosting.md#accounts) covers forgotten passwords and other details.

## Admin page (optional)

Set `ADMIN_PASSWORD` in `.env`, run `docker compose up -d` and open `/admin`. You can see who's playing, check upcoming puzzles and swap any you don't like. The [hosting guide](docs/hosting.md#admin-page) has the details.

## Backups

The database is saved every night to `backups/puzzlebox.dump`. It's on the same disk as PuzzleBox itself, so copy it somewhere else now and then. See [how to restore it](docs/hosting.md#backups).

## Need a hand?

- **Something isn't working?** Check [troubleshooting](docs/hosting.md#troubleshooting), or [open an issue](https://github.com/wyatts97/PuzzleBox/issues).
- **Want to change something or add a game?** Start with the [development guide](docs/development.md) and the [design notes](docs/design.md).

## What's next

- [ ] More for the [admin page](docs/hosting.md#admin-page): turn games on and off, manage players and edit puzzles by hand
- [ ] Sign-in through Authelia or Authentik (OIDC)
- [ ] More accepted words in Fiver

## License and credits

PuzzleBox is free and open source, licensed under the [GNU AGPL-3.0-or-later](LICENSE). You're free to use, modify and self-host it. If you run a **modified** copy that other people use over a network, you must offer them its source code (AGPL §13). Point `SOURCE_URL` at your fork; Settings → About links to it.

PuzzleBox isn't affiliated with any newspaper or puzzle publisher.

Third-party data and assets keep their own licences:

- **Word lists:** [SCOWL](http://wordlist.aspell.net/), via the MIT-licensed `wordlist-english` package.
- **Crossword answer scores:** [Crossword Nexus Collaborative Word List](https://github.com/Crossword-Nexus/collaborative-word-list), MIT License, Copyright (c) 2021 Crossword-Nexus.
- **Clusters checks:** word relationships from [Open English WordNet](https://en-word.net/) by John P. McCrae et al., under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), used to check that puzzles are fair.
- **Fonts:** IBM Plex Sans and Mono, Space Grotesk, DM Serif Display and Nunito, under the SIL Open Font License 1.1, bundled through `@fontsource`.
