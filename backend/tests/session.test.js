import { describe, it, expect, beforeAll, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createHash } from 'node:crypto';
import { createSessionRouter } from '../src/routes/session.js';
import { cookieSettings } from '../src/auth/sessions.js';
import { hashPassword } from '../src/auth/password.js';
import { LOGIN_FAILED_MESSAGE } from '../src/auth/constants.js';

const PASSWORD = 'correct horse battery';
const TOKEN = 'a'.repeat(43);
let passwordHash;

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

// A fake database and a tiny app, so these tests need no Docker and no Postgres.
function setup({ user, sessionUser, env } = {}) {
  const calls = [];
  const run = (sql, params) => {
    calls.push({ sql, params });
    if (/FROM users WHERE email/.test(sql)) return { rows: user ? [user] : [] };
    if (/FROM sessions s/.test(sql))
      return { rows: sessionUser ? [sessionUser] : [] };
    return { rows: [] };
  };
  const query = vi.fn(async (sql, params) => run(sql, params));
  const db = {
    query,
    transaction: async (fn) => fn({ query }),
  };

  const app = express();
  app.use(express.json());
  app.use(
    '/api/auth',
    createSessionRouter({
      db,
      allowedOrigins: ['http://localhost:3000'],
      cookie: cookieSettings(env),
    }),
  );
  app.use((err, req, res, _next) =>
    res.status(500).json({ error: 'Internal error' }),
  );
  return { app, calls };
}

const activeUser = () => ({
  id: 'user-1',
  email: 'ann@example.com',
  role: 'artist',
  status: 'active',
  password_hash: passwordHash,
  deleted_at: null,
});

const login = (app, body = { email: 'Ann@Example.com', password: PASSWORD }) =>
  request(app).post('/api/auth/login').send(body);

describe('POST /api/auth/login', () => {
  it('logs in and sets a secure session cookie', async () => {
    const { app, calls } = setup({ user: activeUser() });
    const res = await login(app);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: { id: 'user-1', email: 'ann@example.com', role: 'artist' },
    });
    expect(res.headers['cache-control']).toBe('no-store');

    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^sid=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).toMatch(/Max-Age=604800/); // 7 days

    // Only a hash of the token is stored; the cookie holds the real one.
    const token = cookie.split(';')[0].split('=')[1];
    const insert = calls.find((c) => /INSERT INTO sessions/.test(c.sql));
    expect(
      insert.params[1].equals(createHash('sha256').update(token).digest()),
    ).toBe(true);
    expect(insert.params[0]).toBe('user-1');
  });

  it('never returns the password or its hash', async () => {
    const { app } = setup({ user: activeUser() });
    const res = await login(app);
    expect(JSON.stringify(res.body)).not.toMatch(/password|argon2/i);
  });

  it('looks the email up in lower case', async () => {
    const { app, calls } = setup({ user: activeUser() });
    await login(app);
    expect(calls[0].params).toEqual(['ann@example.com']);
  });

  it('uses a Secure, __Host- cookie in production', async () => {
    const { app } = setup({ user: activeUser(), env: 'production' });
    const res = await login(app);
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^__Host-sid=/);
    expect(cookie).toMatch(/Secure/i);
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    const wrong = await login(setup({ user: activeUser() }).app, {
      email: 'ann@example.com',
      password: 'not the password',
    });
    const unknown = await login(setup({ user: null }).app);

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual({ error: LOGIN_FAILED_MESSAGE });
    expect(unknown.body).toEqual(wrong.body);
    expect(wrong.headers['set-cookie']).toBeUndefined();
    expect(unknown.headers['set-cookie']).toBeUndefined();
  });

  it('refuses suspended and deleted accounts with the same generic 401', async () => {
    const suspended = await login(
      setup({ user: { ...activeUser(), status: 'suspended' } }).app,
    );
    const deleted = await login(
      setup({ user: { ...activeUser(), deleted_at: new Date() } }).app,
    );

    expect(suspended.status).toBe(401);
    expect(deleted.status).toBe(401);
    expect(suspended.body).toEqual({ error: LOGIN_FAILED_MESSAGE });
    expect(deleted.body).toEqual({ error: LOGIN_FAILED_MESSAGE });
  });

  it('asks for email verification when the password is right but the email is unconfirmed', async () => {
    const { app } = setup({
      user: { ...activeUser(), status: 'pending_email' },
    });
    const res = await login(app);

    expect(res.status).toBe(403);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('does not start a session for a wrong password', async () => {
    const { app, calls } = setup({ user: activeUser() });
    await login(app, { email: 'ann@example.com', password: 'nope nope nope' });
    expect(calls.some((c) => /INSERT INTO sessions/.test(c.sql))).toBe(false);
  });

  it.each([
    ['missing password', { email: 'ann@example.com' }],
    ['missing email', { password: PASSWORD }],
    [
      'password too long',
      { email: 'ann@example.com', password: 'x'.repeat(129) },
    ],
    [
      'extra field',
      { email: 'ann@example.com', password: PASSWORD, role: 'admin' },
    ],
  ])(
    'rejects %s with 400 and does not touch the database',
    async (_label, body) => {
      const { app, calls } = setup({ user: activeUser() });
      const res = await login(app, body);

      expect(res.status).toBe(400);
      expect(calls).toHaveLength(0);
    },
  );

  it('turns a database failure into a plain 500', async () => {
    const broken = express();
    broken.use(express.json());
    broken.use(
      '/api/auth',
      createSessionRouter({
        db: {
          query: async () => {
            throw new Error('connection refused to 10.0.0.5');
          },
          transaction: async () => {},
        },
      }),
    );
    broken.use((err, req, res, _next) =>
      res.status(500).json({ error: 'Internal error' }),
    );

    const res = await request(broken)
      .post('/api/auth/login')
      .send({ email: 'a@b.co', password: 'x' });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('10.0.0.5');
  });
});

describe('cross-site request protection', () => {
  it('refuses a login from an unknown origin', async () => {
    const { app, calls } = setup({ user: activeUser() });
    const res = await login(app).set('Origin', 'https://evil.example');

    expect(res.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('allows a login from a known origin', async () => {
    const { app } = setup({ user: activeUser() });
    const res = await login(app).set('Origin', 'http://localhost:3000');
    expect(res.status).toBe(200);
  });

  it('refuses a logout from an unknown origin', async () => {
    const { app } = setup();
    const res = await request(app)
      .post('/api/auth/logout')
      .set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
  });
});

describe('POST /api/auth/logout', () => {
  it('deletes the session and clears the cookie', async () => {
    const { app, calls } = setup();
    const res = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `sid=${TOKEN}`);

    expect(res.status).toBe(204);
    const del = calls.find((c) => /DELETE FROM sessions/.test(c.sql));
    expect(
      del.params[0].equals(createHash('sha256').update(TOKEN).digest()),
    ).toBe(true);
    expect(res.headers['set-cookie'][0]).toMatch(/^sid=;/);
    expect(res.headers['set-cookie'][0]).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('still succeeds when nobody is logged in', async () => {
    const { app, calls } = setup();
    const res = await request(app).post('/api/auth/logout');

    expect(res.status).toBe(204);
    expect(calls).toHaveLength(0);
  });
});

describe('GET /api/auth/me', () => {
  const sessionUser = {
    session_id: 's-1',
    id: 'user-1',
    email: 'ann@example.com',
    role: 'artist',
    status: 'active',
  };

  it('returns the logged-in person', async () => {
    const { app } = setup({ sessionUser });
    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `sid=${TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: {
        id: 'user-1',
        email: 'ann@example.com',
        role: 'artist',
        status: 'active',
      },
    });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('is 401 with no cookie, and does not query the database', async () => {
    const { app, calls } = setup({ sessionUser });
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('is 401 for a cookie that is not a valid session', async () => {
    const { app } = setup({ sessionUser: null });
    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `sid=${TOKEN}`);
    expect(res.status).toBe(401);
  });

  it('is 401 for a malformed cookie value, without querying the database', async () => {
    const { app, calls } = setup({ sessionUser });
    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', 'sid=short');

    expect(res.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('only accepts the session cookie, not other cookies', async () => {
    const { app } = setup({ sessionUser });
    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `other=${TOKEN}`);
    expect(res.status).toBe(401);
  });
});
