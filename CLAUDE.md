# MediTime

Medication management app. npm workspaces monorepo, Node >= 22.12.

## Layout

| Path | What |
| --- | --- |
| `apps/api` | Backend: TypeScript, Drizzle, PostgreSQL. All new server code goes here. |
| `apps/web` | Web client (Vite). |
| `apps/mobile` | Mobile client (Expo). |
| `packages/client` | Typed API client, cache and authentication shared by web and mobile. |
| `packages/*` | Shared `client` (data, rules and formats of both clients), `config`, `constants`, `i18n`. |
| `apps/backend` | **Legacy** Python backend (Supabase/Firebase), replaced by `apps/api`. Read-only: do not edit it or add code to it. |

## Commands

Run from the repository root.

| App | Checks |
| --- | --- |
| api | `npm run type-check --workspace=apps/api` and `npm test --workspace=apps/api` |
| client | `npm run type-check --workspace=packages/client` and `npm test --workspace=packages/client` (same database as the API tests, not at the same time) |
| web | `npm run type-check --workspace=apps/web` and `npm run build --workspace=apps/web` |
| mobile | `npm run type-check --workspace=apps/mobile` |

- `npm run lint` (ESLint) covers `apps/api`, `packages/client`, `apps/web` and `apps/mobile`; scope and rules are in `eslint.config.mjs`.
- Run the checks of every app a change touches before committing; CI runs the same ones.
- API tests wipe their database: `DATABASE_URL` must name a database ending in `_test`.
- After a schema change in `apps/api/src/db/schema.ts`: `npm run generate --workspace=apps/api`, and commit the generated migration.

## Data safety

MediTime stores health data.

- Never commit a database dump, an export, or any real user data, on any branch.
- Exports go encrypted to a directory outside any git repository.
- Database passwords are typed by the user: never write one in a file, a command or a log.
- Reuse no secret from the old Supabase project.
- The history was rewritten once to remove leaked data: before pushing, `git fetch` and check the branch descends from `origin/main`.

## Translations

- Every user-visible string goes through `packages/i18n`; no hard-coded text in `apps/web` or `apps/mobile`.
- Locales live in `packages/i18n/src/locales/`. After adding or changing keys, run `npm run i18n:sync` (`npm run i18n:sync:dry` to preview); it fills the other locales through Google Translate and needs its credentials.
