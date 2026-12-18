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
