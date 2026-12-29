# MediTime API

The server of MediTime: accounts, calendars, reminders and the reference list of medicines.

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
| `POSTGRES_IMAGE` | `postgres:17.12-alpine` | PostgreSQL image |
| `API_IMAGE` | `ghcr.io/mtx26/meditime-api:edge` | API image |
| `API_HOST_PORT` | `3000` | Port published on the host |
| `WEB_IMAGE` | `ghcr.io/mtx26/meditime-web:edge` | Image of the web client, which also passes `/api` to the API |
| `WEB_HOST_PORT` | `8080` | Port of the web client on the host: the address people use |
| `DB_POOL_MAX` | `10` | Connections kept by the API |
| `BETTER_AUTH_SECRET` | required | Signs sessions (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | `http://localhost:3000` | Public URL of the API: OAuth callbacks and e-mail links |
| `TRUSTED_ORIGINS` | empty | Comma-separated web origins and app schemes allowed to use the API |
| `WEB_URL` | first web origin of `TRUSTED_ORIGINS` | Address of the web client, for the links in e-mails |
| `INVITATIONS_PER_HOUR` | `20` | Invitations one account may send per hour |
| `AUTH_EMAILS_PER_HOUR` | `10` | E-mails of each kind (sign-in, confirmation, reset) one address may receive per hour, whoever asks |
| `PASSWORD_ATTEMPTS_PER_HOUR` | `30` | Passwords one client may try on one address per hour |
| `UPLOAD_VOLUME` | named volume | Host directory or volume receiving uploaded files (profile pictures) |
| `ANTHROPIC_API_KEY` | empty | Enables prescription analysis (`POST /api/documents/analyze`) |
| `ANTHROPIC_MODEL` | `claude-opus-5-6` | Model reading the prescriptions |
| `AI_ANALYSES_PER_HOUR` | `20` | Analyses one account may run per hour |
| `AI_ANALYSES_PER_ACCOUNT_PER_DAY` | `20` | Analyses one account may run in 24 hours; keep it well under the next one |
| `AI_ANALYSES_PER_DAY` | `100` | Analyses all the accounts together may run in 24 hours: the ceiling of the bill. Counted in memory, from the start of the API |
| `REQUESTS_PER_MINUTE` | `300` | Requests one account may send per minute |
| `MOBILE_MINIMUM_VERSION` | none | Oldest mobile application allowed (`1.4.0`); older ones only show how to update |
| `MOBILE_IOS_URL`, `MOBILE_ANDROID_URL` | none | Store pages opened by that screen |
| `RESEND_API_KEY` | empty | Sends e-mails; without it, sending fails |
| `EMAIL_LOG` | `false` | Development only: print e-mails (they carry sign-in links) instead of failing |
| `CLIENT_IP_HEADERS` | `x-forwarded-for` | Header your reverse proxy sets with the client address (`cf-connecting-ip` behind Cloudflare) |
| `EMAIL_FROM` | `MediTime <noreply@localhost>` | Sender of the e-mails |
| `<PROVIDER>_CLIENT_ID`, `<PROVIDER>_CLIENT_SECRET` | empty | Enables sign-in with `GOOGLE`, `MICROSOFT` or `FACEBOOK` |
| `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | empty | Enables Sign in with Apple: Services ID, team, key and content of its `.p8` file, with `\n` for line breaks. The secret signed from them at start-up lasts 180 days: restart the API before |
| `APPLE_BUNDLE_ID` | empty | iOS application allowed to sign in with Apple |
| `APNS_KEY_ID`, `APNS_PRIVATE_KEY` | empty | Shows on iPhones what to take, at its hour: a key of Apple's push service, with `APPLE_TEAM_ID` and `APPLE_BUNDLE_ID`. Off without it |
| `APNS_HOST` | `https://api.push.apple.com` | `https://api.sandbox.push.apple.com` for a development build |
| `INTAKES_INTERVAL_SECONDS` | `60` | Delay between two looks at what is to be taken |
| `JOBS_INTERVAL_SECONDS` | `300` | Delay between two passes of the scheduled jobs |
| `DEFAULT_TIME_ZONE` | `UTC` | Where a day ends for an account that has not told its time zone yet (`Europe/Brussels`) |
| `DEFAULT_LANGUAGE` | `en` | Language of the reminders for an account that has not told its own yet |
| `EXPO_ACCESS_TOKEN` | empty | Only when the Expo project asks for it (enhanced push security) |
| `TRASH_RETENTION_DAYS` | `30` | Days a deleted calendar or medicine can be restored; the clients tell people 30 |
| `CATALOG_SOURCES` | `be,fr,ch` | Public lists filling the medicine catalog (`be`, `fr`, `ch`, `it`); set it empty to leave the catalog as it is |
| `CATALOG_REFRESH_DAYS` | `7` | Age at which a list is downloaded again |
| `CATALOG_RETRY_HOURS` | `6` | Delay before a list that failed is tried again |
| `CATALOG_MIN_RATIO` | `0.5` | A download holding less than this share of the rows already held for its list is refused |
| `CATALOG_TIMEOUT_SECONDS` | `600` | Longest download of one file |
| `CATALOG_BE_URL`, `CATALOG_FR_URL`, `CATALOG_CH_URL`, `CATALOG_IT_URL` | official addresses | Where each list is downloaded from (for France, the directory of its files) |
| `BACKUP_INTERVAL_SECONDS` | `86400` | Delay between two dumps |
| `BACKUP_RETENTION_DAYS` | `14` | Dumps older than this are deleted |
| `BACKUP_DIR` | named volume | Host directory receiving the dumps |

Restore a dump with `pg_restore --clean --if-exists -d <database> <file>`.

Try a dump from time to time in a throwaway database, without network, kept in memory:

```sh
docker run -d --rm --name drill --network none --memory 1g -e POSTGRES_USER=meditime \
  -e POSTGRES_PASSWORD=drill --tmpfs /var/lib/postgresql/data postgres:17.12-alpine
docker exec -i drill pg_restore -U meditime -d meditime --exit-on-error --no-owner < <file>
docker exec drill psql -U meditime -c 'select count(*) from calendars'
docker stop drill   # erases it
```

## Scheduled jobs

The `jobs` service runs `npm run jobs`: one container, apart from the API. Every pass does
all the jobs, and each one works out what is left to do, so a pass that comes late, twice
or after a restart is harmless.

| Job | What it does |
|---|---|
| Daily stock | For calendars whose stock follows the days, takes the tablets of each finished day out of the stock, in the owner's time zone. Days missed while the container was down are caught up |
| Reminders | Once a day for each account, from its reminder time and in its time zone and language: medicines to buy again, as often as the account's setting says (once, every day, every week), and the pillbox to fill on the day the account prepares it. By push (Expo's service) and by e-mail, each obeying its switch. What was told is recorded, so nothing is told twice and a send that failed is tried again at the next pass |
| Ended sessions | Erases sign-ins that expired, and with them the phones they had registered for notifications |
| Trash | Erases calendars and medicines deleted more than `TRASH_RETENTION_DAYS` ago |
| Catalog | Downloads again each list of `CATALOG_SOURCES` once it is `CATALOG_REFRESH_DAYS` old ([Medicine catalog](#medicine-catalog)) |

## Medicine catalog

`GET /api/catalog` searches the table `medicine_catalog` only: one row per pack, filled from
public lists by the scheduled jobs. A search by name offers each product (name, dose, form,
pack size) once, without regard to case; the packs of the country the person lives in
(the time zone of the account) come first, then the lists in the order of `CATALOG_SOURCES`.
Inside a country, the packs sold today come before those that no longer are (`marketed`,
null when the list does not tell); none is removed, since someone may still hold such a box.

| Source | List | Key of a pack |
|---|---|---|
| `be` | Belgium, AFMPS/FAMHP: [packs of the medicines for human use](https://basededonneesdesmedicaments.be), one CSV file | `CTI Extended`; a pack sold under several box codes is one row per code |
| `fr` | France, [BDPM](https://base-donnees-publique.medicaments.gouv.fr): `CIS_bdpm.txt`, `CIS_CIP_bdpm.txt`, `CIS_COMPO_bdpm.txt` | CIP13 |
| `ch` | Switzerland, [Swissmedic open data](https://opendata.swiss/en/dataset/daten-von-human-und-tierarzneimitteln): one zip of XML files, medicines for people only | Authorisation number and pack code |
| `it` | Italy, [AIFA](https://www.aifa.gov.it/liste-dei-farmaci): `confezioni.csv` | AIC |

`fmd_code` holds what a scan of the box reads, a GTIN of 14 digits: for France, `0` and the
CIP13; for Switzerland, `0`, `7680`, the authorisation number, the pack code and a check
digit, which is what nearly every Swiss box carries (a few use a code of their maker and
are not found by a scan). Italian boxes carry a code chosen by their maker that the list
does not give: `fmd_code` stays empty, a pack is found by its name or its AIC, and `it`
is not among the default sources. `cnk_code` holds the national code (CNK, CIP7,
Swissmedic number, AIC). `dose` is filled only with one
plain dose (`500 mg`, `1 g`, `25 µg`); several strengths or a concentration stay in the name.

A refresh reads one list as it downloads and, in one transaction, updates the packs it
knows by their key, adds the new ones and removes those the list no longer has, along with
the rows copied from Supabase that the list replaces. A download that fails, has another
format or holds far fewer packs than before (`CATALOG_MIN_RATIO`) changes nothing: it is
logged and tried again `CATALOG_RETRY_HOURS` later. The table `catalog_sources` remembers
when each list was read, so a restart downloads nothing early.

To refresh at once, whatever the age of the lists, with the environment of the `jobs` service:

```sh
npm run catalog            # every list of CATALOG_SOURCES
npm run catalog -- be      # only this one
```

## Production (Docker Swarm)

`apps/api/stack.yml` is the Swarm version of the stack: same services, secrets
read from `/run/secrets`, the API image pinned by `API_IMAGE`. Create the secrets once
on the server, with values that exist nowhere else:

```sh
openssl rand -hex 32 | docker secret create meditime_next_postgres_password -
openssl rand -base64 32 | docker secret create meditime_next_better_auth_secret -
docker secret create anthropic_api_key <file holding the key>
docker secret create meditime_next_resend_api_key <file holding the key>
# Sign-in with Google and with Apple. Without one of them, create its secret with any
# text: it is used only when the matching identifiers are set on the stack.
docker secret create meditime_next_google_client_secret <file holding the client secret>
docker secret create meditime_next_apple_private_key <the .p8 file of the Apple key>
```

Then deploy the stack with `API_IMAGE` and `WEB_IMAGE` (explicit tags published by the CI
workflow, the same commit for both) and `BETTER_AUTH_URL`. The `web` service serves the web
client and passes `/api` to the API: route the public address to its port (`WEB_HOST_PORT`,
default 5011), give that address as `BETTER_AUTH_URL` and list it in `TRUSTED_ORIGINS` with
`meditime://`. The mobile application uses the same address. The other variables of
the table above keep their defaults; the host port is `API_HOST_PORT` (default 5010).

Portainer can follow this file: turn on *GitOps updates > Webhook* on the stack and have the
address called after each push to `main`. It then applies a changed `stack.yml`. A new image is
still a change of `API_IMAGE` and `WEB_IMAGE` in the stack's variables.

### A test version beside it

Deploy the same file as a second stack, under another name: its database, pictures and dumps are
its own and start empty. Give it other ports (`API_HOST_PORT`, `WEB_HOST_PORT`), its own address and
its own secrets, created as above under another prefix, which `SECRET_PREFIX` names (default
`meditime_next`; `anthropic_api_key` is shared). Keep its address behind a login: it runs code that
has not been accepted yet. Never copy production data into it.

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
providers above. Its tables are in `src/db/auth-schema.ts`.

Requests to the auth routes are rate limited per client address, read from
`CLIENT_IP_HEADERS`: run the API behind a reverse proxy that overwrites that header, and
keep its port unreachable from anywhere else. The e-mails sent to one address are limited
too, whoever asks (`AUTH_EMAILS_PER_HOUR`), and so are the passwords one client tries on it
(`PASSWORD_ATTEMPTS_PER_HOUR`).

Passwords are hashed with bcrypt so that accounts copied from Supabase keep theirs.

People delete their own account from the settings of a client. The address is confirmed
first: the e-mailed link (`/api/auth/delete-user/return`) only leads back to the client,
where the person, signed in, confirms. The account, the calendars it owns (for the people
they were shared with too), its picture and everything attached to it are then erased at
once; calendars owned by others lose that member, with the links and
the pending invitations they had made there.

## Prescription analysis

`POST /api/documents/analyze` sends a photo or a PDF of a prescription to the Anthropic
API and returns proposed medicines with their schedules. Nothing is saved: the person
reviews the proposal, then creates the medicines. The document leaves the server for
this call; the default model requires 30-day data retention on the Anthropic account.
Accepted formats: JPEG, PNG, WebP, GIF, PDF.

## Leaving Supabase

1. **Export**, before anything is deleted, through the Supabase *Session pooler*
   with `pg_dump`: the whole `public` schema with its data, and `auth.users` and
   `auth.identities` as data only. Keep the dumps outside any git repository,
   readable by their owner only, and check them with `pg_restore --list` (one
   `TABLE DATA` entry per table). Download Storage files separately if the project
   has any (the application code does not use Storage).
2. **Transform** the Supabase project into a database created by the migrations and
   still empty. The source is the Supabase database itself, or a restored export:

   ```sh
   SUPABASE_DB_URL=postgres://... DATABASE_URL=postgres://... npx tsx src/db/migrate-supabase.ts [ISO date]
   ```

   It copies accounts (ids, password hashes, OAuth identities) and application data in
   one transaction, and prints the rows written per table. Left behind: what was
   already deleted in the old application, deleted or anonymous accounts, schedules
   that can never fire. Sessions are not copied: every user signs in again once.

   With a date, tokens created before it are treated as leaked: ICS feed and pending
   invitation tokens are regenerated; public share links, pending e-mail invitations
   and push tokens are not copied.
3. Use new secrets everywhere: nothing from the Supabase project is reused.

Never commit a dump: the schema lives in `src/db/schema.ts` and `drizzle/`.

## Data model

Defined in `src/db/schema.ts`; it is not the Supabase schema.

- **Identity** lives in the auth `user` table only; `user_settings` holds preferences.
- **`calendar_members`** is the single source of access: the owner and every person a
  calendar is shared with (roles `owner`, `admin`, `editor`, `viewer`), including
  invitations not accepted yet. **`calendar_links`** gives access without an account
  (share page, ICS feed).
- **`medicines`** and **`medicine_schedules`** describe what is taken and when.
- **`medicine_catalog`** is the reference list searched when adding a medicine; a medicine
  only keeps the box code (`fmd_code`) of the pack it was taken from.
- **`stock_movements`** records every change of stock; the stock of a medicine is the
  sum of its movements. **`pillbox_fills`** are the weekly pillboxes prepared.
- Deleting a calendar or a medicine sets `deleted_at` (trash); a scheduled job erases
  it after a configurable delay.
- No triggers and no row-level security: rules are enforced by the API and by
  constraints.
