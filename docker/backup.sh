#!/bin/sh
# Backs up the database every night to one file, /backups/puzzlebox.dump (./backups on the host).
# Each backup replaces the last, but only once the new one is complete and readable.
set -u
umask 077
FILE=/backups/puzzlebox.dump
AT=${BACKUP_AT:-03:30}

log() { echo "[backup] $*"; }

# How many results the current backup holds, read from the file itself so it still works on a copy.
saved_results() {
	pg_restore --data-only --table=results --file=- "$FILE" 2>/dev/null | awk '/^COPY /{on=1; next} /^\\\.$/{on=0} on{n++} END{print n+0}'
}

backup() {
	results=$(psql -XAtc 'select count(*) from results') || { log "can't read the database"; return 1; }
	# Results are never deleted, so far fewer than last time means the data was lost or the volume is
	# new. Replacing the backup now would destroy the only copy.
	saved=0
	[ ! -s "$FILE" ] || saved=$(saved_results)
	if [ "$((results * 2))" -lt "$saved" ]; then
		log "KEPT THE OLD BACKUP: the database has $results results, the backup has $saved."
		log "Restore it (see docs/hosting.md), or delete the backups folder to start over."
		return 0
	fi
	if pg_dump --format=custom --file="$FILE.new" && pg_restore --list "$FILE.new" >/dev/null; then
		mv "$FILE.new" "$FILE"
		log "saved $(du -h "$FILE" | cut -f1) with $results results"
	else
		rm -f "$FILE.new"
		log "FAILED, so the last backup was kept"
		return 1
	fi
}

# Wait in a way that still lets `docker compose stop` end the script at once.
trap 'kill $! 2>/dev/null; exit 0' TERM INT
pause() { sleep "$1" & wait $!; }

# Catch up if the machine was off last night.
[ -n "$(find "$FILE" -mmin -1440 2>/dev/null)" ] || until backup; do pause 60; done

while true; do
	now=$(date +%s)
	next=$(date -d "$AT" +%s) || { log "BACKUP_AT must look like 03:30"; exit 1; }
	[ "$next" -gt "$now" ] || next=$((next + 86400))
	pause $((next - now))
	until backup; do pause 900; done
done
