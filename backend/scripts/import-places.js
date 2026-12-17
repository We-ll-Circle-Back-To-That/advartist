// Loads the city list into the places table.
//
//   npm run db:import-places
//
// Needs the GeoNames files in db/data/ (see docs/places.md). Options:
//   --file <path>        cities file (default db/data/cities5000.txt)
//   --admin1 <path>      region names (default db/data/admin1CodesASCII.txt)
//   --countries GB,DE    only load these countries (default: all)
//   --dry-run            read and check the files, but do not touch the database

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import '../src/config/index.js';
import { closeDb, getDb } from '../src/db.js';
import { importPlaces } from '../src/places/import.js';
import { parseAdmin1, parseCities } from '../src/places/geonames.js';

const dataFile = (name) =>
  fileURLToPath(new URL(`../../db/data/${name}`, import.meta.url));

const { values } = parseArgs({
  options: {
    file: { type: 'string', default: dataFile('cities5000.txt') },
    admin1: { type: 'string', default: dataFile('admin1CodesASCII.txt') },
    countries: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
  },
});

async function readOrExplain(path) {
  try {
    return await readFile(path, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.error(`Cannot find ${path}`);
      console.error('Download the GeoNames files first: see docs/places.md');
      process.exit(1);
    }
    throw err;
  }
}

try {
  const admin1 = parseAdmin1(await readOrExplain(values.admin1));
  const countries = values.countries ? values.countries.split(',') : null;
  const { places, skipped, filteredOut } = parseCities(
    await readOrExplain(values.file),
    {
      admin1,
      countries,
    },
  );

  console.log(`Read ${places.length} places to load`);
  if (skipped > 0) console.log(`Skipped ${skipped} lines that were not valid`);
  if (filteredOut > 0)
    console.log(`Left out ${filteredOut} places from other countries`);

  if (values['dry-run']) {
    console.log('Dry run: the database was not changed');
  } else if (places.length === 0) {
    console.log('Nothing to load');
  } else {
    const { inserted, updated } = await importPlaces(getDb(), places);
    console.log(`Done: ${inserted} added, ${updated} updated`);
  }
} catch (err) {
  console.error('Import failed:', err.message);
  process.exitCode = 1;
} finally {
  await closeDb();
}
