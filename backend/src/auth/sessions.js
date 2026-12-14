import { newToken, hashToken } from './tokens.js';
import { SESSION_DAYS, MAX_SESSIONS_PER_USER } from './constants.js';

// Cookie name and settings. In production the cookie is only sent over HTTPS,
// and the "__Host-" prefix makes browsers refuse it unless it is set securely
// for this exact site. Locally (plain http) neither can be used.
export function cookieSettings(env = process.env.NODE_ENV) {
  const secure = env === 'production';
  return {
    name: secure ? '__Host-sid' : 'sid',
    options: {
      httpOnly: true, // page scripts cannot read it
      secure,
      sameSite: 'lax', // not sent on cross-site POST requests
      path: '/',
      maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    },
  };
}

// Creates a session inside an open transaction and returns the raw token,
// which goes in the cookie. Also tidies up: expired sessions for this person
// are removed and the oldest are dropped so they never exceed the limit.
export async function createSession(client, userId) {
  await client.query(
    'DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now()',
    [userId],
  );
  await client.query(
    `DELETE FROM sessions
      WHERE user_id = $1
        AND id NOT IN (SELECT id FROM sessions WHERE user_id = $1
                       ORDER BY created_at DESC LIMIT $2)`,
    [userId, MAX_SESSIONS_PER_USER - 1],
  );

  const token = newToken();
  await client.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3))`,
    [userId, hashToken(token), SESSION_DAYS],
  );
  await client.query('UPDATE users SET last_login_at = now() WHERE id = $1', [
    userId,
  ]);
  return token;
}

// Finds the person behind a token, or null. A session only counts while it has
// not expired and the account is still active, so suspending or deleting an
// account ends its sessions straight away.
export async function findSessionUser(db, token) {
  const { rows } = await db.query(
    `SELECT s.id AS session_id, u.id, u.email, u.role, u.status
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1
        AND s.expires_at > now()
        AND u.status = 'active'
        AND u.deleted_at IS NULL`,
    [hashToken(token)],
  );
  const user = rows[0];
  if (!user) return null;

  // Record activity, but at most every five minutes, to avoid a write on every request.
  await db.query(
    `UPDATE sessions SET last_seen_at = now()
      WHERE id = $1 AND last_seen_at < now() - interval '5 minutes'`,
    [user.session_id],
  );
  return user;
}

export async function deleteSession(db, token) {
  await db.query('DELETE FROM sessions WHERE token_hash = $1', [
    hashToken(token),
  ]);
}
