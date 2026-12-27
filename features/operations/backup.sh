#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${RUNNER_TEMP:?}" "${PGHOST:?}" "${PGUSER:?}" "${PGPASSWORD:?}" "${BACKUP_PUBLIC_KEY:?}"
[[ "$PGSSLMODE" == verify-full && "$BACKUP_PUBLIC_KEY" == "-----BEGIN PGP PUBLIC KEY BLOCK-----"* ]]
scratch="$(mktemp -d "$RUNNER_TEMP/market-backup.XXXXXXXX")"
trap 'rm -f -- "$scratch/database.dump" "$scratch/recipient.asc"' EXIT
export GNUPGHOME="$scratch/gnupg"
mkdir "$GNUPGHOME"
printf '%s\n' "$BACKUP_PUBLIC_KEY" > "$scratch/recipient.asc"
# Fail on missing privileges, excessive lock wait or an incompatible client. Keep
# comments and database contents out of logs. No connections to any restore target.
pg_dump --no-password --format=custom --lock-wait-timeout=10s \
  --schema=public --schema=split_private --schema=room_internal --schema=travel_private \
  --schema=auth --schema=storage --file="$scratch/database.dump"
unset PGPASSWORD
pg_restore --list "$scratch/database.dump" > "$scratch/index"
for relation in 'public offers' 'public messages' 'auth users' 'storage objects'; do
  grep -Fq "TABLE DATA $relation " "$scratch/index" || { echo 'Archive lacks a required relation'; exit 1; }
done
# Read all payloads without executing their SQL.
pg_restore --file=/dev/null "$scratch/database.dump"
gpg --batch --quiet --no-auto-key-locate --recipient-file "$scratch/recipient.asc" \
  --output "$RUNNER_TEMP/market.dump.gpg" --encrypt "$scratch/database.dump"
if (( $(stat -c %s "$RUNNER_TEMP/market.dump.gpg") > 100000000 )); then
  echo '::error::Encrypted backup exceeds the 100 MB artifact guard. Arrange separate secure retention.'
  exit 1
fi
