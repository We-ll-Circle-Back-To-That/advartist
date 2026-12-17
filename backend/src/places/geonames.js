// Reads GeoNames "cities" files and turns them into rows for the places table.
// GeoNames data is licensed CC BY 4.0 (https://www.geonames.org/), so the
// project must credit GeoNames wherever the place names are shown or shared.
//
// Each line of a cities file is tab separated. The columns we use:
//   0 geonameid   1 name   4 latitude   5 longitude
//   8 country code   10 admin1 code (region)   14 population

const MIN_COLUMNS = 15;

// The admin1 file maps a region code such as "GB.ENG" to a name ("England").
export function parseAdmin1(text) {
  const names = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [code, name] = line.split('\t');
    if (code && name) names.set(code, name);
  }
  return names;
}

function parseLine(line, admin1) {
  const cols = line.split('\t');
  if (cols.length < MIN_COLUMNS) return null;

  const id = Number(cols[0]);
  const name = cols[1].trim();
  const lat = Number(cols[4]);
  const lon = Number(cols[5]);
  const country = cols[8].trim().toUpperCase();
  const adminCode = cols[10].trim();
  const population = cols[14].trim() === '' ? null : Number(cols[14]);

  const valid =
    Number.isSafeInteger(id) &&
    id > 0 &&
    name !== '' &&
    cols[4].trim() !== '' &&
    cols[5].trim() !== '' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    Number.isFinite(lon) &&
    lon >= -180 &&
    lon <= 180 &&
    /^[A-Z]{2}$/.test(country) &&
    (population === null ||
      (Number.isSafeInteger(population) && population >= 0));
  if (!valid) return null;

  const region = admin1.get(`${country}.${adminCode}`) ?? (adminCode || null);
  return { id, name, region, country, population, lat, lon };
}

// Returns the usable rows, plus counts so the importer can report what it did.
// `countries` is an optional list of two letter codes; other countries are left
// out (and counted as filteredOut, not as skipped).
export function parseCities(
  text,
  { admin1 = new Map(), countries = null } = {},
) {
  const wanted = countries
    ? new Set(countries.map((c) => c.trim().toUpperCase()))
    : null;
  const places = [];
  let skipped = 0;
  let filteredOut = 0;

  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const place = parseLine(line, admin1);
    if (!place) {
      skipped += 1;
    } else if (wanted && !wanted.has(place.country)) {
      filteredOut += 1;
    } else {
      places.push(place);
    }
  }
  return { places, skipped, filteredOut };
}
