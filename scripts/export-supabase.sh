#!/usr/bin/env bash
# Encrypted export of a Supabase project before leaving it: the whole public schema
# with its data, and the accounts (auth.users, auth.identities) as data only.
#
# Run it from anywhere, without arguments:
#
#   /path/to/MediTime/scripts/export-supabase.sh
#
# It asks only for what it cannot find: the database password and an encryption
# passphrase, typed on the terminal and never written anywhere.
#
# Optional environment variables:
#   SUPABASE_DB_HOST, SUPABASE_DB_USER, SUPABASE_DB_NAME  connection (Session pooler);
#       by default read from the running backend service, else asked
#   SUPABASE_DB_PORT        default 5432, the Session pooler port
#   MEDITIME_SERVICE        Docker service to read the connection from
#                           (default meditime-backend_backend-api)
#   MEDITIME_EXPORT_DIR     output directory, outside any git repository
#                           (default ~/.local/share/meditime/supabase-export-<date>)
#   POSTGRES_TOOLS_IMAGE    image used when pg_dump is not installed (default postgres:17.6)
#   PGSSLMODE               default require
set -euo pipefail

service_env() {
  docker service inspect "${MEDITIME_SERVICE:-meditime-backend_backend-api}" \
    --format '{{range .Spec.TaskTemplate.ContainerSpec.Env}}{{println .}}{{end}}' 2>/dev/null \
    | sed -n "s/^$1=//p" | head -n 1
}

# Value from the environment, else from the running service, else asked.
setting() {
  local value=${!1:-}
  [ -n "$value" ] || value=$(service_env "$1" || true)
  [ -n "$value" ] || read -rp "$2: " value
  printf '%s' "$value"
}

if [ -z "${EXPORT_IN_CONTAINER:-}" ]; then
  host=$(setting SUPABASE_DB_HOST "Session pooler host (Supabase > Connect > Session pooler)")
  user=$(setting SUPABASE_DB_USER "Database user (postgres.<project ref>)")
  database=$(setting SUPABASE_DB_NAME "Database name")
  port=${SUPABASE_DB_PORT:-5432}
  out=${MEDITIME_EXPORT_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/meditime/supabase-export-$(date +%Y%m%d-%H%M%S)}

  umask 077
  mkdir -p "$out"
  # A dump inside a repository ends up committed sooner or later.
  if git -C "$out" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    echo "Refusing to export into a git repository: $out" >&2
    exit 1
  fi
  echo "Exporting $database from $host as $user into $out" >&2

  if ! command -v pg_dump >/dev/null || ! command -v gpg >/dev/null; then
    # No PostgreSQL client here: the same script runs again inside an image that has one.
    exec docker run --rm -it --user "$(id -u):$(id -g)" \
      -e HOME=/tmp -e EXPORT_IN_CONTAINER=1 -e PGSSLMODE="${PGSSLMODE:-require}" \
      -e EXPORT_HOST="$host" -e EXPORT_USER="$user" -e EXPORT_DB="$database" -e EXPORT_PORT="$port" \
      -e EXPORT_SHOWN_DIR="$out" \
      -v "$(readlink -f "${BASH_SOURCE[0]}"):/export-supabase.sh:ro" -v "$out:/export" \
      "${POSTGRES_TOOLS_IMAGE:-postgres:17.6}" bash /export-supabase.sh
  fi
else
  host=$EXPORT_HOST user=$EXPORT_USER database=$EXPORT_DB port=$EXPORT_PORT out=/export
  umask 077
fi

read -rsp "Database password: " PGPASSWORD; echo >&2
read -rsp "Encryption passphrase (keep it: the export is unreadable without it): " passphrase; echo >&2
read -rsp "Encryption passphrase (again): " confirmation; echo >&2
[ -n "$passphrase" ] && [ "$passphrase" = "$confirmation" ] || { echo "Passphrases differ or are empty" >&2; exit 1; }
# Encrypted connection by default; set PGSSLMODE=verify-full with PGSSLROOTCERT to also
# authenticate the server.
export PGPASSWORD PGHOST=$host PGPORT=$port PGUSER=$user PGDATABASE=$database PGSSLMODE=${PGSSLMODE:-require}

encrypt() { gpg --batch --yes --symmetric --cipher-algo AES256 --pinentry-mode loopback --passphrase-fd 3 --output "$1" 3<<<"$passphrase"; }
decrypt() { gpg --batch --quiet --decrypt --pinentry-mode loopback --passphrase-fd 3 "$1" 3<<<"$passphrase"; }

pg_dump --format=custom --schema=public --no-owner --no-privileges | encrypt "$out/public.dump.gpg"
pg_dump --format=custom --data-only --table=auth.users --table=auth.identities | encrypt "$out/auth.dump.gpg"

# The export is only trusted once it has been read back: one TABLE DATA entry per table.
expected=$(psql -At -c "select count(*) from pg_tables where schemaname = 'public'")
found=$(decrypt "$out/public.dump.gpg" | pg_restore --list | grep -c "TABLE DATA public" || true)
auth_found=$(decrypt "$out/auth.dump.gpg" | pg_restore --list | grep -c "TABLE DATA auth" || true)
echo "public: $found of $expected tables exported; auth: $auth_found of 2" >&2
if [ "$found" != "$expected" ] || [ "$auth_found" != 2 ]; then
  echo "EXPORT INCOMPLETE: do not delete the Supabase project" >&2
  exit 1
fi
echo "EXPORT VERIFIED in ${EXPORT_SHOWN_DIR:-$out}" >&2
