# Places (city list)

Artists and organisers choose a place when they set up a profile, and the distance search uses the place's coordinates. The list of places comes from [GeoNames](https://www.geonames.org/) and is loaded into the `places` table by a script.

## Credit

GeoNames data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Anywhere place names are shown or shared, credit it, for example: "Place data from GeoNames (geonames.org), licensed under CC BY 4.0."

## Download the data

The data files are not stored in the repo (the `db/data/` folder is git-ignored). From the repo root:

```bash
mkdir -p db/data
cd db/data
curl -LO https://download.geonames.org/export/dump/cities5000.zip
curl -LO https://download.geonames.org/export/dump/admin1CodesASCII.txt
unzip cities5000.zip
cd ../..
```

`cities5000.txt` lists every place with at least 5,000 people (around 50,000 places). `admin1CodesASCII.txt` gives region names such as "England" or "Saxony". For fewer places, use `cities15000` instead. For more, use `cities1000`. Either way, pass the file with `--file` as shown below.

## Load it

The database must be running (`docker compose up -d`). From the `backend` folder:

```bash
npm run db:import-places
```

It prints how many places it read, skipped and saved. You can run it again at any time. A place that is already there is updated, nothing is duplicated, and nothing is ever deleted, so profiles that point at a place are not affected.

Options (add them after `--`):

| Option              | What it does                                              |
| ------------------- | --------------------------------------------------------- |
| `--countries GB,DE` | Only load these countries (two letter codes)              |
| `--file path`       | Use a different cities file                               |
| `--admin1 path`     | Use a different region names file                         |
| `--dry-run`         | Check the files and report, without changing the database |

For example, to check the files without loading anything:

```bash
npm run db:import-places -- --dry-run
```

## Check it worked

From the repo root, with `.env` loaded (`set -a; source .env; set +a`):

```bash
docker compose exec -T db psql -U "$DB_USER" -d "$DB_NAME" -c "SELECT count(*) FROM places;"
docker compose exec -T db psql -U "$DB_USER" -d "$DB_NAME" -c "SELECT name, region, country_code, population FROM places WHERE name = 'Plymouth';"
```

The database is wiped whenever you run `docker compose down -v`, so run the import again after a reset.
