import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createDbHealthRouter } from '../src/routes/health-db.js';
import { readConfig } from '../src/db.js';

// A tiny app with only the database health router and a fake database,
// so these tests need no Docker and no real Postgres.
function appWith(db) {
  const app = express();
  app.use('/api/health/db', createDbHealthRouter({ db }));
  return app;
}

describe('GET /api/health/db', () => {
  it('returns 200 when the database is up', async () => {
    const res = await request(appWith({ isHealthy: async () => true })).get(
      '/api/health/db',
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('returns 503 with no error details when the database is down', async () => {
    const res = await request(appWith({ isHealthy: async () => false })).get(
      '/api/health/db',
    );

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'unavailable', database: 'down' });
  });
});

describe('readConfig', () => {
  it('fails fast when settings are missing', () => {
    expect(() => readConfig({})).toThrow(/Missing database settings/);
  });

  it('reads the settings when they are all present', () => {
    const config = readConfig({
      DB_HOST: 'localhost',
      DB_PORT: '5432',
      DB_NAME: 'x',
      DB_USER: 'u',
      DB_PASSWORD: 'p',
    });
    expect(config.port).toBe(5432);
    expect(config.database).toBe('x');
  });
});
