# Advartist

Advartist is a full stack web platform that connects creatives with event organisers. Artists build their own profile pages to show their work, and organisers search for them by location, medium, expected compensation and travel expenses, then get in touch through on-site messaging.

> **Status:** early development (sprint 2, 26 November to 9 December 2026). Details below will change as the stack and design are agreed. Sprint plans are in [`docs/sprints`](docs/sprints).

## Features

These are the planned features. Not all of them exist yet.

**For artists and creatives**
- Profile builder with themes, galleries, music and video embeds, and links (for example Patreon)
- Tags that describe what you do (anything from poetry to cello), with one main tag
- Set compensation details and whether travel expenses are covered
- Control what is public, including an approximate location

**For event organisers**
- Search within a radius of a location (for example 50km)
- Filter by tag, compensation range and travel expenses
- Contact artists through the on-site inbox once the account has been checked

**Platform**
- Separate artist and organiser accounts, for people aged 18 and over
- Reporting, blocking and basic moderation tools
- Payments are arranged between users off the platform

## Team

| Name | Role |
| --- | --- |
| Sam Vincent | Project lead, backend, database, security |
| Megan Sweet | Project coordination |
| Willow Lane | UI/UX design |
| Alice Ireland | Frontend |

## Tech stack

To be confirmed. Current plan:

| Area | Choice |
| --- | --- |
| Frontend | HTML, CSS and JavaScript, or React (decision in sprint 2) |
| Backend | Node |
| Database | PostgreSQL 16 (PostGIS planned for radius search) |
| Maps | MapLibre GL or Leaflet |
| Environment | Docker Compose |

## Getting started

You need [Git](https://git-scm.com/) and [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
# 1. Clone the repository
git clone https://github.com/We-ll-Circle-Back-To-That/advartist.git
cd advartist

# 2. Copy the example environment file, then open .env and set your own password
cp .env.example .env

# 3. Start the database in the background
docker compose up -d

# 4. Check that it is running and healthy
docker compose ps
```

The database listens on `127.0.0.1:5432` (this computer only). Connect with any PostgreSQL client using the values in your `.env`.

The SQL files in `db/init` run only the first time the database is created. To wipe the local database and start again:

```bash
docker compose down -v
docker compose up -d
```

Never commit `.env` files, keys or passwords. `.env.example` shows which variables are needed, with no real values.

## Contributing

1. Make sure a task exists on the project board and that it is assigned to you.
2. Create a branch from `main` using a clear name:
   - `feature/profile-editor`
   - `fix/search-radius-bug`
   - `docs/update-readme`
3. Make small, focused commits with clear messages.
4. Run the tests and linting locally before pushing.
5. Open a pull request and describe what changed, why, and how to test it. Link the task.
6. Another team member reviews it. One approval from someone other than the last person to push is needed, and all review comments must be resolved.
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
- Report suspected vulnerabilities privately to the team (Sam leads on security) rather than opening a public issue.

## Licence

All rights reserved. No licence is granted to use, copy or distribute the code without written permission. Ownership and licensing terms will be agreed separately with the client.
