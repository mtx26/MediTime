# MediTime API (rewrite)

TypeScript backend that will replace `apps/backend` and Supabase
([#271](https://github.com/mtx26/MediTime/issues/271)). The current application does
not use it yet.

Hono serves HTTP, Drizzle owns the PostgreSQL schema (`src/db/schema.ts`) and its
migrations (`drizzle/`).

## Run the stack

From the repository root:

```sh
POSTGRES_PASSWORD=change-me docker compose -f apps/api/compose.yml up -d --build
curl http://127.0.0.1:3000/status
```

| Variable | Default | Purpose |
|---|---|---|
| `POSTGRES_PASSWORD` | required | Database password |
| `POSTGRES_USER`, `POSTGRES_DB` | `meditime` | Database user and name |
| `POSTGRES_IMAGE` | `postgres:17.6-alpine` | PostgreSQL image |
| `API_IMAGE` | `ghcr.io/mtx26/meditime-api:edge` | API image |
| `API_HOST_PORT` | `3000` | Port published on the host |
| `DB_POOL_MAX` | `10` | Connections kept by the API |
| `BACKUP_INTERVAL_SECONDS` | `86400` | Delay between two dumps |
| `BACKUP_RETENTION_DAYS` | `14` | Dumps older than this are deleted |
| `BACKUP_DIR` | named volume | Host directory receiving the dumps |

Restore a dump with `pg_restore --clean --if-exists -d <database> <file>`.

## Develop

Copy `.env.example`, then from `apps/api`:

```sh
npm run migrate   # apply migrations
npm run dev       # start with reload
npm test          # wipes and migrates the database, whose name must end in _test
```

After editing `src/db/schema.ts`, run `npm run generate -- --name <change>` and commit
the new file in `drizzle/`.

## Schema origin

`drizzle/0000_baseline.sql` is the Supabase `public` schema without its row-level
security policies and their helper functions: access control moves to the API
([#265](https://github.com/mtx26/MediTime/issues/265)). The `updated_at` and
default-settings triggers are kept. Production data is imported data-only into a
database created by these migrations.
