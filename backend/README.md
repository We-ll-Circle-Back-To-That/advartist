# Advartist Backend

Node.js API for Advartist.

## Getting started

Requires Node 20 or newer.

```bash
npm install
cp .env.example .env   # then adjust the values
npm start              # runs the API on PORT (default 3000)
npm test               # runs the test suite once
```

Check it works: `curl http://localhost:3000/api/health`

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

## Framework choice: Express

We use Express (v5) because it is the most widely used Node framework, so most of the team will already have seen it, and almost every tutorial, middleware package and answer online assumes it. Version 5 also forwards errors from async route handlers to the error middleware, so we do not need try/catch in every handler.

Fastify was the alternative. It is faster and has built-in request validation, but neither matters much at our size, and familiarity wins for a team working to a deadline. If we need schema validation later, a library such as Zod works fine with Express.

## Folder structure

```
src/
  app.js          Builds the Express app (no port; tests import this)
  server.js       Starts the server
  config/         Reads environment variables in one place
  routes/         HTTP layer: one router per feature, registered in routes/index.js
  services/       Business logic, independent of HTTP
  database/       Database client and queries (placeholder until we pick a database)
  middleware/     Shared Express middleware (404 and error handling)
tests/            Tests, named *.test.js
```

Rules of thumb:

- Routes stay thin. They read the request, call a service and send the response.
- Services contain the logic and never touch `req` or `res`.
- Only `src/config/index.js` reads `process.env`. Everything else imports `config`.

## Configuration

All settings come from environment variables. Copy `.env.example` to `.env` for local work. `.env` is git-ignored, so never commit it. When you add a new variable, add it to `.env.example` (with a comment) and to `src/config/index.js` in the same pull request.

| Variable       | Purpose                               | Default       |
| -------------- | ------------------------------------- | ------------- |
| `NODE_ENV`     | `development`, `test` or `production` | `development` |
| `PORT`         | Port the API listens on               | `3000`        |
| `DATABASE_URL` | Database connection string            | empty         |

## Code style

ESLint catches bugs and Prettier handles formatting, so there is nothing to argue about in reviews. Configuration lives in `eslint.config.js` and `.prettierrc`.
