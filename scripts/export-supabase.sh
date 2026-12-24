#!/usr/bin/env bash
# Encrypted export of a Supabase project before leaving it: the whole public schema
# with its data, and the accounts (auth.users, auth.identities) as data only.
#
#   scripts/export-supabase.sh <session-pooler-host> <user> <output-dir> [port] [database]
#
# The database password and the encryption passphrase are asked on the terminal and
# never written anywhere. Requires pg_dump at least as recent as the server, and gpg.
set -euo pipefail

host=${1:?session pooler host}
user=${2:?database user}
out=${3:?output directory, outside any git repository}
port=${4:-5432}
database=${5:-postgres}

mkdir -p "$out"
# A dump inside a repository ends up committed sooner or later.
if git -C "$out" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Refusing to export into a git repository: $out" >&2
  exit 1
fi
umask 077

read -rsp "Database password: " PGPASSWORD; echo >&2
read -rsp "Encryption passphrase: " passphrase; echo >&2
read -rsp "Encryption passphrase (again): " confirmation; echo >&2
[ -n "$passphrase" ] && [ "$passphrase" = "$confirmation" ] || { echo "Passphrases differ or are empty" >&2; exit 1; }
# Encrypted connection by default; set PGSSLMODE=verify-full with PGSSLROOTCERT to also
# authenticate the server.
export PGPASSWORD PGHOST=$host PGPORT=$port PGUSER=$user PGDATABASE=$database PGSSLMODE=${PGSSLMODE:-require}

encrypt() { gpg --batch --symmetric --cipher-algo AES256 --pinentry-mode loopback --passphrase-fd 3 --output "$1" 3<<<"$passphrase"; }
decrypt() { gpg --batch --quiet --decrypt --pinentry-mode loopback --passphrase-fd 3 "$1" 3<<<"$passphrase"; }

pg_dump --format=custom --schema=public --no-owner --no-privileges | encrypt "$out/public.dump.gpg"
pg_dump --format=custom --data-only --table=auth.users --table=auth.identities | encrypt "$out/auth.dump.gpg"

# The export is only trusted once it has been read back: one TABLE DATA entry per table.
expected=$(psql -At -c "select count(*) from pg_tables where schemaname = 'public'")
found=$(decrypt "$out/public.dump.gpg" | pg_restore --list | grep -c "TABLE DATA public" || true)
auth_found=$(decrypt "$out/auth.dump.gpg" | pg_restore --list | grep -c "TABLE DATA auth" || true)
echo "public: $found of $expected tables exported; auth: $auth_found of 2" >&2
if [ "$found" != "$expected" ] || [ "$auth_found" != 2 ]; then
  echo "Export incomplete: do not delete the Supabase project" >&2
  exit 1
fi
echo "Export verified in $out" >&2
