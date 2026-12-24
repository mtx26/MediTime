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
| `BETTER_AUTH_SECRET` | required | Signs sessions (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | `http://localhost:3000` | Public URL of the API: OAuth callbacks and e-mail links |
| `TRUSTED_ORIGINS` | empty | Comma-separated web origins and app schemes allowed to use the API |
| `RESEND_API_KEY` | empty | Without it, e-mails are printed in the logs |
| `EMAIL_FROM` | `MediTime <noreply@localhost>` | Sender of the e-mails |
| `<PROVIDER>_CLIENT_ID`, `<PROVIDER>_CLIENT_SECRET` | empty | Enables sign-in with `GOOGLE`, `GITHUB`, `TWITTER`, `FACEBOOK`, `DISCORD` or `MICROSOFT` |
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

## Authentication

[Better Auth](https://www.better-auth.com) is mounted on `/api/auth/*`: e-mail and
password (address confirmation required), magic link, password reset and the
providers above. Its tables are in `src/db/auth-schema.ts`; every account has a
profile row with the same id in `users`.

Requests to the auth routes are rate limited per client address, read from
`X-Forwarded-For`: run the API behind a reverse proxy that sets this header.

Passwords are hashed with bcrypt so that accounts copied from Supabase keep theirs.
To copy the accounts (ids, password hashes, OAuth identities) into a migrated database:

```sh
SUPABASE_DB_URL=postgres://... DATABASE_URL=postgres://... npx tsx src/db/migrate-supabase-auth.ts
```

The copy can be run again; deleted and anonymous accounts are skipped. Sessions are
not copied: every user signs in again once.

## Leaving Supabase

1. **Export**, before anything is deleted. From any directory, without arguments:

   ```sh
   /path/to/MediTime/scripts/export-supabase.sh
   ```

   The connection is read from the running backend service (or asked), through the
   Supabase *Session pooler*; only the database password and an encryption passphrase
   are typed. Without a local `pg_dump`, the script runs itself in a PostgreSQL image.
   It refuses a directory inside a git repository, encrypts both dumps and reads them
   back: it ends with `EXPORT VERIFIED` only if every table has its data. Options are
   listed at the top of the script. Download Storage files separately if the project
   has any (the application code does not use Storage).
2. **Import** the public data (data only) into a database created by the migrations,
   then copy the accounts (see Authentication).
3. **Invalidate tokens** that may have leaked, giving the date before which they are
   considered exposed:

   ```sh
   DATABASE_URL=postgres://... npx tsx src/db/rotate-exposed-tokens.ts <ISO date>
   ```

   ICS feed and calendar share tokens are regenerated; public share links, pending
   invitations and push tokens are deleted.
4. Use new secrets everywhere: nothing from the Supabase project is reused.

Never commit a dump: the schema lives in `src/db/schema.ts` and `drizzle/`.

## Schema origin

`drizzle/0000_baseline.sql` is the Supabase `public` schema without its row-level
security policies and their helper functions: access control moves to the API
([#265](https://github.com/mtx26/MediTime/issues/265)). The `updated_at` and
default-settings triggers are kept. Production data is imported data-only into a
database created by these migrations.
