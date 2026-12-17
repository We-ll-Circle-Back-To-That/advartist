// Saves parsed places into the database. Safe to run again: a place that is
// already there (same GeoNames id) is updated, nothing is duplicated, and
// nothing is deleted, so accounts that point at a place are never affected.

const UPSERT = `
  INSERT INTO places (id, name, region, country_code, population, geom)
  SELECT t.id, t.name, t.region, t.country_code, t.population,
         ST_SetSRID(ST_MakePoint(t.lon, t.lat), 4326)::geography
  FROM unnest(
    $1::bigint[], $2::text[], $3::text[], $4::text[], $5::int[],
    $6::float8[], $7::float8[]
  ) AS t(id, name, region, country_code, population, lon, lat)
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    region = EXCLUDED.region,
    country_code = EXCLUDED.country_code,
    population = EXCLUDED.population,
    geom = EXCLUDED.geom
  RETURNING (xmax = 0) AS inserted
`;

export async function importPlaces(db, places, { batchSize = 1000 } = {}) {
  let inserted = 0;
  let updated = 0;
  if (places.length === 0) return { inserted, updated };

  // One transaction: if anything fails part way, nothing is saved.
  await db.transaction(async (client) => {
    for (let i = 0; i < places.length; i += batchSize) {
      const batch = places.slice(i, i + batchSize);
      const { rows } = await client.query(UPSERT, [
        batch.map((p) => p.id),
        batch.map((p) => p.name),
        batch.map((p) => p.region),
        batch.map((p) => p.country),
        batch.map((p) => p.population),
        batch.map((p) => p.lon),
        batch.map((p) => p.lat),
      ]);
      for (const row of rows) {
        if (row.inserted) inserted += 1;
        else updated += 1;
      }
    }
  });
  return { inserted, updated };
}
