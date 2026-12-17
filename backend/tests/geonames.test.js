import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { parseAdmin1, parseCities } from '../src/places/geonames.js';
import { importPlaces } from '../src/places/import.js';

const read = (name) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const cities = read('cities-sample.txt');
const admin1 = parseAdmin1(read('admin1-sample.txt'));

describe('parseAdmin1', () => {
  it('maps region codes to names and ignores blank lines', () => {
    const map = parseAdmin1(
      'GB.ENG\tEngland\tEngland\t1\r\n\r\nDE.13\tSaxony\tSaxony\t2\n',
    );
    expect(map.get('GB.ENG')).toBe('England');
    expect(map.get('DE.13')).toBe('Saxony');
    expect(map.size).toBe(2);
  });
});

describe('parseCities', () => {
  it('reads valid rows and counts the bad ones', () => {
    const { places, skipped, filteredOut } = parseCities(cities, { admin1 });
    expect(places).toHaveLength(6);
    expect(skipped).toBe(2);
    expect(filteredOut).toBe(0);
  });

  it('reads every field, with longitude and latitude the right way round', () => {
    const { places } = parseCities(cities, { admin1 });
    const leipzig = places.find((p) => p.name === 'Leipzig');
    expect(leipzig).toEqual({
      id: 2879139,
      name: 'Leipzig',
      region: 'Saxony',
      country: 'DE',
      population: 504971,
      lat: 51.33962,
      lon: 12.37129,
    });
  });

  it('falls back to the region code when no name is known', () => {
    const { places } = parseCities(cities);
    expect(places.find((p) => p.name === 'Plymouth').region).toBe('ENG');
  });

  it('can keep only some countries', () => {
    const { places, filteredOut, skipped } = parseCities(cities, {
      admin1,
      countries: ['gb'],
    });
    expect(places.map((p) => p.name)).toEqual([
      'London',
      'Plymouth',
      'Manchester',
    ]);
    expect(filteredOut).toBe(3);
    expect(skipped).toBe(2);
  });

  it('rejects out of range coordinates, bad ids and bad country codes', () => {
    const row = (over) => {
      const cols = [
        '5',
        'X',
        'X',
        '',
        '10',
        '20',
        'P',
        'PPL',
        'GB',
        '',
        'ENG',
        '',
        '',
        '',
        '100',
        '',
        '',
        'Z',
        '',
      ];
      for (const [i, v] of Object.entries(over)) cols[i] = v;
      return cols.join('\t');
    };
    const text = [
      row({}),
      row({ 4: '91' }),
      row({ 5: '-181' }),
      row({ 0: 'abc' }),
      row({ 0: '0' }),
      row({ 8: 'GBR' }),
      row({ 1: ' ' }),
      row({ 14: '-5' }),
      row({ 4: '' }),
    ].join('\n');
    const { places, skipped } = parseCities(text);
    expect(places).toHaveLength(1);
    expect(skipped).toBe(8);
  });

  it('copes with Windows line endings and blank lines', () => {
    const { places } = parseCities(cities.replace(/\n/g, '\r\n') + '\r\n\r\n', {
      admin1,
    });
    expect(places).toHaveLength(6);
  });

  it('treats a missing population as null', () => {
    const cols = [
      '5',
      'Hamlet',
      'Hamlet',
      '',
      '10',
      '20',
      'P',
      'PPL',
      'GB',
      '',
      'ENG',
      '',
      '',
      '',
      '',
      '',
      '',
      'Z',
      '',
    ];
    const { places } = parseCities(cols.join('\t'));
    expect(places[0].population).toBeNull();
  });
});

describe('importPlaces', () => {
  const place = (id) => ({
    id,
    name: `P${id}`,
    region: null,
    country: 'GB',
    population: 1,
    lat: 50,
    lon: -4,
  });

  function fakeDb(insertedFlags) {
    const query = vi.fn(async (_sql, params) => ({
      rows: params[0].map((id) => ({ inserted: insertedFlags(id) })),
    }));
    const db = { transaction: vi.fn(async (fn) => fn({ query })) };
    return { db, query };
  }

  it('saves in batches inside one transaction and counts adds and updates', async () => {
    const { db, query } = fakeDb((id) => id % 2 === 1);
    const result = await importPlaces(db, [1, 2, 3, 4, 5].map(place), {
      batchSize: 2,
    });
    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledTimes(3);
    expect(result).toEqual({ inserted: 3, updated: 2 });
  });

  it('sends longitude before latitude and keeps the arrays the same length', async () => {
    const { db, query } = fakeDb(() => true);
    await importPlaces(db, [place(1)]);
    const params = query.mock.calls[0][1];
    expect(params).toHaveLength(7);
    expect(params[5]).toEqual([-4]);
    expect(params[6]).toEqual([50]);
  });

  it('does nothing for an empty list', async () => {
    const { db } = fakeDb(() => true);
    expect(await importPlaces(db, [])).toEqual({ inserted: 0, updated: 0 });
    expect(db.transaction).not.toHaveBeenCalled();
  });
});
