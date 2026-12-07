# Advartist

Advartist is a full stack web platform that connects creatives with event organisers. Artists build their own profile pages to show their work, and organisers search for them by location, medium, expected compensation and travel expenses, then get in touch through on-site messaging.

> **Status:** early development. Details below will change as the stack and design are agreed. Sprint plans are in [`docs/sprints`](docs/sprints).

## Features

These are the planned features. Not all of them exist yet.

**For artists and creatives**
- Profile builder with themes, galleries, music and video embeds, and links (for example Patreon)
- Mediums that describe what you do (anything from poetry to cello), with one main medium
- Set compensation details and whether travel expenses are covered
- Control what is public, including an approximate location

**For event organisers**
- Search within a radius of a location (for example 50km)
- Filter by medium, compensation range and travel expenses
- Contact artists through the on-site inbox once the account has been checked

**Platform**
- Separate artist and organiser accounts, for people aged 18 and over
- Reporting, blocking and basic moderation tools
- Payments are arranged between users off the platform

## What works so far

- Sign-up and email verification (the verification link is printed in the backend terminal in development; real email sending is not built yet)
- Health checks for the server and the database
- The database design (schema v1) with automated tests

## Team

| Name | Role |
| --- | --- |
| Megan Sweet | Project lead, security, project coordination |
| Sam Vincent | Backend, database |
| Willow Lane | UI/UX design |
| Alice Ireland | Frontend |

## Tech stack

To be confirmed. Current plan:

| Area | Choice |
| --- | --- |
| Frontend | HTML, CSS and JavaScript, or React (decision pending) |
| Backend | Node and Express |
| Database | PostgreSQL 16 with PostGIS (used for locations and radius search) |
| Maps | MapLibre GL or Leaflet |
| Environment | Docker Compose |

## Getting started

You need [Git](https://git-scm.com/), [Docker Desktop](https://www.docker.com/products/docker-desktop/) and [Node.js](https://nodejs.org/) 22 or newer.

### 1. Get the code and start the database

```bash
# Clone the repository
git clone https://github.com/We-ll-Circle-Back-To-That/advartist.git
cd advartist

# Copy the example environment file
cp .env.example .env
```

Open `.env` and set your own values. The `POSTGRES_` lines set up the database, and the `DB_` lines tell the backend how to connect to it, so `DB_NAME`, `DB_USER` and `DB_PASSWORD` must match `POSTGRES_DB`, `POSTGRES_USER` and `POSTGRES_PASSWORD`. Then:

```bash
# Start the database in the background (the first start downloads the image)
docker compose up -d

# Check that it is running and healthy
docker compose ps
```

The database listens on `127.0.0.1:5432` (this computer only). Connect with any PostgreSQL client using the values in your `.env`.

The SQL files in `db/init` run only the first time the database is created. After pulling a schema change, rebuild your local database. This deletes your local data, which is only development data:

```bash
docker compose down -v
docker compose up -d
```

### 2. Run the backend

```bash
cd backend
npm install
node --env-file=../.env src/server.js
```

You should see "Database connection OK". Then check it in a browser:

- http://localhost:3000/api/health (is the server running?)
- http://localhost:3000/api/health/db (can the server reach the database?)

### 3. Run the checks

Run these in the `backend` folder before opening a pull request. CI runs the same checks on every pull request.

```bash
npm run lint
npm run format:check
npm test
```

### Database schema tests

The schema test checks the rules the database enforces (18+ confirmation, the 72 hour organiser hold, one live subscription per artist, and more). It adds sample rows, so run it on a throwaway database and not your development one.

```bash
docker compose exec db createdb -U app_dev schema_test
docker compose exec -T db psql -U app_dev -d schema_test -v ON_ERROR_STOP=1 -q < db/init/001_schema_v1.sql
docker compose exec -T db psql -U app_dev -d schema_test -v ON_ERROR_STOP=1 -q < db/init/002_seed_mediums.sql
docker compose exec -T db psql -U app_dev -d schema_test -v ON_ERROR_STOP=1 -q < db/tests/schema_test.sql
docker compose exec db dropdb -U app_dev schema_test
```

It prints PASS or FAIL for each check and ends with a count. On Windows PowerShell, use `Get-Content file.sql | docker compose exec -T ...` in place of `< file.sql`. If your `.env` uses a different `POSTGRES_USER`, use that name in place of `app_dev`.

Never commit `.env` files, keys or passwords. `.env.example` shows which variables are needed, with no real values.

## API (so far)

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/health` | Is the server running? |
| GET | `/api/health/db` | Can the server reach the database? |
| POST | `/api/auth/register` | Create an account. It stays pending until the email is verified. |
| POST | `/api/auth/verify-email` | Activate an account with the emailed token. |

Registration needs `email`, `password` (10 to 128 characters), `role` (`artist` or `organiser`), `over18` and `acceptedTerms` (both `true`). A fuller API guide will be added to the docs.

## Contributing

1. Make sure a task exists on the project board and that it is assigned to you.
2. Create a branch from `main` using a clear name:
   - `feature/profile-editor`
   - `fix/search-radius-bug`
   - `docs/update-readme`
3. Make small, focused commits with clear messages.
4. Run the checks locally before pushing (see "Run the checks" above).
5. Open a pull request and describe what changed, why, and how to test it. Link the task.
6. CI must pass. Another team member reviews it, and reviewers are requested automatically from the code owners. One approval from someone other than the last person to push is needed, and all review comments must be resolved.
7. Merge with squash or rebase. Never push directly to `main`; the repository enforces this.

### Definition of done

- Code reviewed by a second person
- Tests passing
- Runs in Docker
- Documented where needed
- Demoable to the client

## Project management

- Code and pull requests live in this GitHub repository; tasks are tracked on the team's Trello board.
- Sprints last two weeks, with a demo at the end of each one.
- Sprint plans are kept in [`docs/sprints`](docs/sprints).

## Security

- Do not commit secrets, credentials or personal data.
- Report suspected vulnerabilities privately rather than opening a public issue: use the repository's Security tab ("Report a vulnerability"), or contact the team directly. Megan leads on security.

## Licence

All rights reserved. No licence is granted to use, copy or distribute the code without written permission. Ownership and licensing terms will be agreed separately with the client.
