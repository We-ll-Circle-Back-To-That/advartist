# Advartist Backend

Node.js API for Advartist.

## Getting started

Requires Node 22 or newer, and Docker for the database.

From the repo root:

```bash
cp .env.example .env     # then adjust the values (never commit .env)
docker compose up -d     # starts Postgres; the schema loads on a fresh volume
```

Then in `backend`:

```bash
npm install
npm run dev              # runs the API on PORT (default 3000), restarts on changes
npm test                 # runs the test suite once
```

Check it works:

```bash
curl http://localhost:3000/api/health
curl http://localhost:3000/api/health/db
```

## API

The full guide, with request and reply examples, is in [docs/api.md](../docs/api.md). Summary:

| Method | Path                     | What it does                               | Login needed |
| ------ | ------------------------ | ------------------------------------------ | ------------ |
| GET    | `/api/health`            | Is the server running?                     | No           |
| GET    | `/api/health/db`         | Can the server reach the database?         | No           |
| POST   | `/api/auth/register`     | Create an account (starts as pending)      | No           |
| POST   | `/api/auth/verify-email` | Activate an account with the emailed token | No           |
| POST   | `/api/auth/login`        | Log in; sets the session cookie            | No           |
| POST   | `/api/auth/logout`       | Log out; clears the session cookie         | No           |
| GET    | `/api/auth/me`           | Who is logged in?                          | Yes          |

Login uses server-side sessions in an `HttpOnly` cookie. The reasoning is in [docs/sessions-over-tokens.md](../docs/sessions-over-tokens.md).

## Scripts

| Command                | What it does                                |
| ---------------------- | ------------------------------------------- |
| `npm start`            | Start the API                               |
| `npm run dev`          | Start the API and restart on file changes   |
| `npm test`             | Run all tests once (Vitest)                 |
| `npm run test:watch`   | Run tests in watch mode                     |
| `npm run lint`         | Check code with ESLint                      |
| `npm run lint:fix`     | Fix what ESLint can fix automatically       |
| `npm run format`       | Format everything with Prettier             |
| `npm run format:check` | Check formatting without changing any files |

Run `npm run lint`, `npm run format:check` and `npm test` before opening a pull request.

## Database

Postgres 16 with PostGIS runs in Docker (see `docker-compose.yml` at the repo root). The SQL files in `db/init/` load automatically, in order, the first time the volume is created.

To reset the database to a clean state (this deletes all its data):

```bash
docker compose down -v
docker compose up -d
```

To run the schema checks against the running database, from the repo root:

```bash
set -a; source .env; set +a
docker compose exec -T db psql -U "$DB_USER" -d "$DB_NAME" < db/tests/schema_test.sql
```

The last table should show `failed` as `0`. Reset the database afterwards, because the checks leave test rows behind.

The unit tests use a fake database, so `npm test` does not need Docker.

## Framework choice: Express

We use Express (v5) because it is the most widely used Node framework, so most of the team will already have seen it, and almost every tutorial, middleware package and answer online assumes it. Version 5 also forwards errors from async route handlers to the error middleware, so we do not need try/catch in every handler.

Fastify was the alternative. It is faster and has built-in request validation, but neither matters much at our size, and familiarity wins for a team working to a deadline. We use Zod for request validation.

## Folder structure

```
src/
  app.js          Builds the Express app (no port; tests import this)
  server.js       Starts the server
  db.js           Database connection pool
  config/         App settings; loads the .env file from the repo root
  routes/         HTTP layer: one router per feature, registered in routes/index.js
  auth/           Passwords, tokens, sessions, validation and email for accounts
  services/       Business logic, independent of HTTP
  database/       Placeholder
  middleware/     Shared Express middleware (404 and error handling)
tests/            Tests, named *.test.js
```

Rules of thumb:

- Routes stay thin. They read the request, validate it, call the logic and send the response.
- Code that holds business logic never touches `req` or `res`.
- Never commit secrets. Real values live in `.env`; `.env.example` holds placeholders only.

## Configuration

All settings come from environment variables. `src/config/index.js` loads the `.env` file at the repo root, so the server works from any folder. Values already set in the real environment win over the file. When you add a new variable, add it to `.env.example` (with a comment) in the same pull request.

| Variable                                                  | Purpose                                                 | Default                 |
| --------------------------------------------------------- | ------------------------------------------------------- | ----------------------- |
| `NODE_ENV`                                                | `development`, `test` or `production`                   | `development`           |
| `PORT`                                                    | Port the API listens on                                 | `3000`                  |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Database connection                                     | none (required)         |
| `ALLOWED_ORIGINS`                                         | Websites allowed to send POST requests, comma separated | `http://localhost:3000` |

## Code style

ESLint catches bugs and Prettier handles formatting, so there is nothing to argue about in reviews. Configuration lives in `eslint.config.js` and `.prettierrc`.
