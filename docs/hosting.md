# Hosting guide

More detail for whoever runs the server. To get started, see the [README](../README.md).

## All settings

Settings live in `.env`. After changing one, run `docker compose up -d`.

| Variable | Default | Purpose |
|---|---|---|
| `APP_PORT` | `4817` | Port the app is published on |
| `POSTGRES_PASSWORD` | `puzzlebox` | Database password |
| `PUZZLE_SECRET` | `change-me` | Seeds every puzzle generator, so your server gets its own sequence of puzzles |
| `PUZZLE_TZ` | `UTC` | Server time zone. Requests for puzzles more than a day ahead are refused. |
| `ACCOUNTS_ENABLED` | `false` | Lets players make an account, to carry their progress between devices |
| `ADMIN_PASSWORD` | *(empty)* | Turns on the [admin page](#admin-page) and is its password (at least 8 characters). Put it in single quotes if it contains `$` or `#`. |
| `BACKUP_AT` | `03:30` | When the nightly database backup runs, in `PUZZLE_TZ` |
| `PUZZLE_DAYS_AHEAD` | `14` | How many days of puzzles to generate in advance |
| `SOURCE_URL` | *(empty)* | Link to your copy's source code, shown in Settings. The AGPL requires it if you host a modified copy for other people. |

> [!IMPORTANT]
> Postgres sets its password only once, when it first creates the `pgdata` volume. Set `POSTGRES_PASSWORD` in `.env` **before** the first `docker compose up`.

## Accounts

Set `ACCOUNTS_ENABLED=true` to let players create an account in Settings. Good to know:

- Accounts are optional for players. Anyone who can open the app can play without one, and anyone who can open it can also create one.
- Use HTTPS (see [Install on your phone](../README.md#install-on-your-phone)). Without it, passwords cross your network unencrypted.
- Ten wrong passwords in 15 minutes lock that username until the 15 minutes are up.
- Turning accounts off again deletes nothing. Signed-in devices keep playing as the same player, but stop syncing.

**Someone forgot their password?** There's no email reset. This gives them a new random password and prints it:

```sh
docker compose exec -T app node reset-password.js <username> | docker compose exec -T db psql -U puzzlebox -d puzzlebox
```

Devices that are already signed in stay signed in, even after a reset.

## Admin page

Set `ADMIN_PASSWORD` and open `/admin` on your server's address. Nothing in the app links to it, and without a password it doesn't exist.

- **Dashboard:** who played today and this week, how often each game was played, how far ahead puzzles are ready, and warnings. If puzzles are missing, one button makes them.
- **Puzzles:** every game and level by day. Open one to preview it. The answer stays hidden until you ask for it, so you can still play your own puzzles.

**Swapping a puzzle** replaces it with a newly made one. You can't get the old one back.

| Day | Can you swap it? |
|---|---|
| The day after tomorrow or later | Yes, as often as you like. Nobody has seen it yet. |
| Today and tomorrow | Only after confirming, because it may already be on people's phones. Finished games keep their result, games in progress start again, and results from the old puzzle still count. |
| Past days | No |

Good to know:

- Use HTTPS, as with accounts. Without it, the password crosses your network unencrypted.
- You stay signed in for 7 days. Changing `ADMIN_PASSWORD` signs everyone out.
- Ten wrong passwords in 15 minutes block signing in for everyone until the 15 minutes are up. Anyone already signed in stays in. Restarting the app also clears the block.
- To keep it off the internet altogether, have your proxy block every address that starts with `/admin`.

## Backups

Every night the `backup` service saves the whole database to `backups/puzzlebox.dump`, replacing the one from the night before, so it never takes more space than one copy. The old file is only replaced once the new one is complete, and never by a database that has lost most of its results.

The file is on the same disk as the database, so copy it somewhere else now and then. To back up right away, run `docker compose restart backup` after deleting or moving the file.

To restore it, for example on a new server after the first `docker compose up`:

```sh
docker compose stop app
docker compose exec backup pg_restore --clean --if-exists --no-owner --single-transaction -d puzzlebox /backups/puzzlebox.dump
docker compose start app
```

## Troubleshooting

**`password authentication failed for user "puzzlebox"`:** the database volume was created with a different `POSTGRES_PASSWORD` than the one in `.env` now, for example when the first start used the default. Keep your data and set the database to the current password, then restart the app:

```sh
docker compose exec db sh -c 'psql -U puzzlebox -d puzzlebox -c "ALTER USER puzzlebox PASSWORD '"'"'$POSTGRES_PASSWORD'"'"'"'
docker compose restart app
```

Any characters are fine in the password, including `@ / % # +`.

**The installed app doesn't show an update:** the app checks for a new version each time you open it or bring it back to the front. Game pages then show a **Reload** prompt; the home page reloads by itself. The server tells CDNs and tunnels (Cloudflare and the like) not to keep old copies of the files that announce updates. If you upgraded from a version older than that, Cloudflare may still hold the old copy for up to four hours: purge the cache for your domain in the Cloudflare dashboard, or wait, then close and reopen the app.
