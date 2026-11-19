# Artisto

Artisto is a full stack web platform that connects creatives with event organisers. Artists build their own profile pages to show their work, and organisers search for them by location, instrument or medium, expected compensation and travel expenses, then get in touch through on-site messaging.

> **Status:** early development (sprint 1). Details below will change as the stack and design are agreed.

## Features

**For artists and creatives**
- Profile builder with themes, galleries, music and video embeds, and links (for example Patreon)
- Set compensation details and whether travel expenses are covered
- Control what is public, including an approximate location

**For event organisers**
- Search within a radius of a location (for example 50km)
- Filter by instrument or medium, compensation range and travel expenses
- Contact artists through the on-site inbox

**Platform**
- Separate artist and organiser accounts
- Reporting, blocking and basic moderation tools
- Payments are arranged between users off the platform

## Team

| Name | Role |
| --- | --- |
| Megan Sweet | Project lead |
| Sam Vincent | Backend, database, security |
| Willow Lane | UI/UX design, frontend, backend |
| Alice Ireland | UI/UX design, frontend, database |

## Tech stack

To be confirmed in sprint 1. Current proposal:

| Area | Choice |
| --- | --- |
| Frontend | HTML, CSS and JavaScript, or React (to be decided) |
| Backend | Node |
| Database | PostgreSQL 16 (PostGIS to be added for radius search) |
| Maps | MapLibre GL or Leaflet |
| Environment | Docker Compose |

## Getting started

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows or Mac) or Docker Engine with the Compose plugin (Linux)
- Git

### Run the database locally

```bash
# 1. Clone the repository
git clone https://github.com/We-ll-Circle-Back-To-That/artisto.git
cd artisto

# 2. Create your own environment file and set a password
cp .env.example .env

# 3. Start the database
docker compose up -d

# 4. Check it is healthy
docker compose ps
```

On Windows PowerShell, use `Copy-Item .env.example .env` for step 2. Open `.env` and replace `change-me` with your own password (letters, numbers and hyphens). Never commit `.env`.

The first start creates the database and runs the SQL files in `db/init/` in order: the schema first, then the starter tags. Check it worked:

```bash
docker compose exec db psql -U app_dev -d app_dev -c "\dt"
```

You should see six tables.

### Everyday commands

| Task | Command |
| --- | --- |
| Stop (keeps data) | `docker compose stop` |
| Start again | `docker compose up -d` |
| View logs | `docker compose logs db` |
| Open a SQL shell | `docker compose exec db psql -U app_dev -d app_dev` |
| Reset the database | `docker compose down -v` then `docker compose up -d` |

The SQL in `db/init/` only runs when the database is first created. If someone changes the schema, everyone needs to reset with `docker compose down -v`, which **deletes all local data**.

### Connecting from code

Use `postgres://app_dev:<your-password>@localhost:5432/app_dev`, kept in an environment variable and never written into the code. The database only accepts connections from your own machine.

Never commit `.env` files, keys or passwords. Use `.env.example` to show which variables are needed, with no real values.

## Contributing

1. Make sure an issue exists for the work and that it is assigned to you.
2. Create a branch from `main` using a clear name:
   - `feature/profile-editor`
   - `fix/search-radius-bug`
   - `docs/update-readme`
3. Make small, focused commits with clear messages.
4. Run the tests and linting locally before pushing.
5. Open a pull request and describe what changed, why, and how to test it.
6. Another team member reviews it. At least one approval is needed before merging.
7. Never push directly to `main`.

### Definition of done

- Code reviewed by a second person
- Tests passing
- Runs in Docker
- Documented where needed
- Demoable to the client

## Project management

- Work is tracked with GitHub Issues and the project board.
- Sprints last two weeks, with a demo at the end of each one.
- Sprint 1 focuses on the foundations: repository, environments, database, authentication and designs.

## Security

- Do not commit secrets, credentials or personal data.
- Report suspected vulnerabilities privately to the team (Sam leads on security) rather than opening a public issue.

## Licence

This project is proprietary and all rights are reserved by the Artisto development team. No licence is granted to use, copy or distribute the code without written permission. Licensing terms for the client will be agreed separately.
