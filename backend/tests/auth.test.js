import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createHash } from 'node:crypto';
import { createAuthRouter } from '../src/routes/auth.js';
import { REGISTER_MESSAGE, TERMS_VERSION } from '../src/auth/constants.js';

// A fake database and mailer, so these tests need no Docker and no Postgres.
function setup({ queryImpl } = {}) {
  const calls = [];
  const client = {
    query: vi.fn(async (sql, params) => {
      calls.push({ sql, params });
      if (queryImpl) return queryImpl(sql, params);
      return { rows: [{ id: 'user-1', user_id: 'user-1' }] };
    }),
  };
  const db = { transaction: async (fn) => fn(client) };
  const mailer = { sendVerificationEmail: vi.fn(async () => {}) };

  const app = express();
  app.use(express.json());
  app.use('/api/auth', createAuthRouter({ db, mailer }));
  // Minimal error handler for the tests.
  app.use((err, req, res, _next) =>
    res.status(500).json({ error: 'Internal error' }),
  );
  return { app, calls, mailer };
}

const valid = {
  email: 'Ann@Example.com',
  password: 'a-long-enough-password',
  role: 'artist',
  over18: true,
  acceptedTerms: true,
};

describe('POST /api/auth/register', () => {
  it('creates a pending account and a hashed verification token', async () => {
    const { app, calls, mailer } = setup();
    const res = await request(app).post('/api/auth/register').send(valid);

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ message: REGISTER_MESSAGE });

    const [insertUser, insertToken] = calls;
    expect(insertUser.params[0]).toBe('ann@example.com'); // lower-cased
    expect(insertUser.params[1]).toMatch(/^\$argon2id\$/); // hashed, never plain
    expect(insertUser.params[1]).not.toContain(valid.password);
    expect(insertUser.params[2]).toBe('artist');
    expect(insertUser.params[3]).toBe(TERMS_VERSION);

    // The database stores only a hash of the token; the email gets the real one.
    const sent = mailer.sendVerificationEmail.mock.calls[0][0];
    expect(sent.to).toBe('ann@example.com');
    const expectedHash = createHash('sha256').update(sent.token).digest();
    expect(insertToken.params[1].equals(expectedHash)).toBe(true);
  });

  it('never returns the password or hash', async () => {
    const { app } = setup();
    const res = await request(app).post('/api/auth/register').send(valid);
    expect(JSON.stringify(res.body)).not.toMatch(/password|argon2/i);
  });

  it.each([
    ['missing email', { email: undefined }],
    ['bad email', { email: 'not-an-email' }],
    ['password too short', { password: 'short' }],
    ['password too long', { password: 'x'.repeat(129) }],
    ['admin role', { role: 'admin' }],
    ['missing role', { role: undefined }],
    ['not confirmed over 18', { over18: false }],
    ['over18 missing', { over18: undefined }],
    ['terms not accepted', { acceptedTerms: false }],
    ['extra field (status)', { status: 'active' }],
    ['extra field (id)', { id: 'abc' }],
  ])(
    'rejects %s with 400 and does not touch the database',
    async (_label, change) => {
      const { app, calls, mailer } = setup();
      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...valid, ...change });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
      expect(calls).toHaveLength(0);
      expect(mailer.sendVerificationEmail).not.toHaveBeenCalled();
    },
  );

  it('gives the same reply when the email is already registered, and sends no email', async () => {
    const { app, mailer } = setup({
      queryImpl: () => {
        throw Object.assign(new Error('duplicate key'), { code: '23505' });
      },
    });
    const res = await request(app).post('/api/auth/register').send(valid);

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ message: REGISTER_MESSAGE });
    expect(mailer.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it('passes other database errors on as a 500 with no details', async () => {
    const { app } = setup({
      queryImpl: () => {
        throw Object.assign(new Error('connection refused to 10.0.0.5'), {
          code: 'ECONNREFUSED',
        });
      },
    });
    const res = await request(app).post('/api/auth/register').send(valid);

    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('10.0.0.5');
  });

  it('still replies 202 if the email provider fails', async () => {
    const { app, mailer } = setup();
    mailer.sendVerificationEmail.mockRejectedValueOnce(new Error('smtp down'));
    const res = await request(app).post('/api/auth/register').send(valid);
    expect(res.status).toBe(202);
  });
});

describe('POST /api/auth/verify-email', () => {
  const token = 'a'.repeat(43);

  it('activates the account for a valid token', async () => {
    const { app, calls } = setup();
    const res = await request(app)
      .post('/api/auth/verify-email')
      .send({ token });

    expect(res.status).toBe(200);
    expect(calls[0].sql).toMatch(/used_at IS NULL/);
    expect(calls[0].sql).toMatch(/expires_at > now\(\)/);
    expect(calls[1].sql).toMatch(/status = 'active'/);
  });

  it('rejects an unknown, used or expired token with a generic 400', async () => {
    const { app, calls } = setup({ queryImpl: () => ({ rows: [] }) });
    const res = await request(app)
      .post('/api/auth/verify-email')
      .send({ token });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Invalid or expired token' });
    expect(calls).toHaveLength(1); // never reached the user update
  });

  it('rejects a missing or malformed token without touching the database', async () => {
    const { app, calls } = setup();
    const a = await request(app).post('/api/auth/verify-email').send({});
    const b = await request(app)
      .post('/api/auth/verify-email')
      .send({ token: 'short' });

    expect(a.status).toBe(400);
    expect(b.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});
