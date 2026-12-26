<p align="center">
  <a href="https://meditime-app.com"><img src="apps/web/public/icons/og-image.png" alt="MediTime" width="420" /></a>
</p>

<p align="center">The pillbox of your family, slot by slot: what to put in each one, a warning before a box runs out, and several people to keep an eye on it.</p>

<p align="center">
  <a href="https://github.com/mtx26/MediTime/releases/latest"><img src="https://img.shields.io/github/v/release/mtx26/MediTime?label=version&color=0a6cff" alt="Version" /></a>
  <a href="https://github.com/mtx26/MediTime/actions/workflows/ci.yml"><img src="https://github.com/mtx26/MediTime/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="https://meditime-app.com"><img src="https://img.shields.io/website?url=https%3A%2F%2Fmeditime-app.com%2Fapi%2Fpublic%2Fsign-in-providers&label=meditime-app.com" alt="Site" /></a>
  <img src="https://img.shields.io/badge/languages-9-0a6cff" alt="9 languages" />
  <img src="https://img.shields.io/badge/license-all%20rights%20reserved-lightgrey" alt="All rights reserved" />
</p>

## What it does

- **Calendars** of what to take, for five moments of the day, in the unit of each form: tablets, millilitres, puffs…
- **Guided pillbox**: one medicine at a time, the seven days of the week in front of you.
- **Stock** that goes down by itself, with a reminder by notification or e-mail before the last box.
- **Several people** on one calendar, each to view or to edit, and a link to view for those without an account.
- **Less typing**: scan the code of a box, or a photo of a prescription. The medicines come from the public lists of Belgium, France, Switzerland and Italy.
- Nine languages, on the web and in an application for iPhone and Android.

## How it is made

```mermaid
flowchart LR
  web["Site<br/>apps/web"] --> client["packages/client"]
  mobile["iPhone and Android<br/>apps/mobile"] --> client
  client --> api["API<br/>apps/api"]
  api --> db[(PostgreSQL)]
  jobs["Scheduled jobs<br/>apps/api"] --> db
```

| Path | What | More |
| --- | --- | --- |
| `apps/api` | Server and scheduled jobs: Hono, Drizzle, Better Auth | [README](apps/api/README.md) |
| `apps/web` | Site: React, Vite, Tailwind | `apps/web/.env.example` |
| `apps/mobile` | Application: Expo | [README](apps/mobile/README.md) |
| `packages/client` | What the site and the application share | [README](packages/client/README.md) |
| `packages/i18n`, `config`, `constants` | Texts and languages | |
| `apps/backend` | Previous server, kept until the end of the [cutover](https://github.com/mtx26/MediTime/issues/270) | |

## Run it

The whole of it, with Docker:

```sh
POSTGRES_PASSWORD=change-me BETTER_AUTH_SECRET=$(openssl rand -base64 32) \
  docker compose -f apps/api/compose.yml up -d
```

The site is on <http://localhost:8080>. Every setting is in [apps/api/README.md](apps/api/README.md).

To work on it: Node 22.12 or later, `npm install`, then the README of the part you change, and
[CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Versions

One number for the server, the site and the application: the `version` of `package.json`. A tag
`vX.Y.Z` on `main` publishes the images `ghcr.io/mtx26/meditime-api` and `-web` under that number and
as `latest`; `main` publishes `edge` and `sha-…`.
