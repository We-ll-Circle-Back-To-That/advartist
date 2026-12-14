import { Router } from 'express';
import { hashPassword, verifyPassword } from '../auth/password.js';
import { loginSchema, formatIssues } from '../auth/validation.js';
import { LOGIN_FAILED_MESSAGE } from '../auth/constants.js';
import {
  cookieSettings,
  createSession,
  deleteSession,
} from '../auth/sessions.js';
import {
  createRequireAuth,
  createOriginCheck,
  readSessionToken,
} from '../auth/middleware.js';

const PASS_THROUGH = (req, res, next) => next();

// A real hash to check against when the email does not exist, so a missing
// account takes about as long to answer as a wrong password.
let dummyHash;
function getDummyHash() {
  dummyHash ??= hashPassword('not-a-real-password-just-for-timing');
  return dummyHash;
}

// POST /api/auth/login   log in (sets the session cookie)
// POST /api/auth/logout  log out (ends the session)
// GET  /api/auth/me      who is logged in
export function createSessionRouter({
  db,
  loginLimiter = PASS_THROUGH,
  allowedOrigins = ['http://localhost:3000'],
  cookie = cookieSettings(),
}) {
  const router = Router();
  const requireAuth = createRequireAuth({ db, cookieName: cookie.name });

  // Nothing here should be stored by browsers or proxies.
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use(createOriginCheck({ allowedOrigins }));

  router.post('/login', loginLimiter, async (req, res, next) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: formatIssues(parsed.error),
      });
    }
    const { email, password } = parsed.data;

    try {
      const { rows } = await db.query(
        'SELECT id, email, role, status, password_hash, deleted_at FROM users WHERE email = $1',
        [email],
      );
      const user = rows[0];

      // Always check a hash, whether or not the account exists.
      const passwordOk = await verifyPassword(
        user?.password_hash ?? (await getDummyHash()),
        password,
      );

      if (
        !user ||
        !passwordOk ||
        user.deleted_at ||
        user.status === 'suspended'
      ) {
        return res.status(401).json({ error: LOGIN_FAILED_MESSAGE });
      }
      // Right password, but the email was never confirmed.
      if (user.status !== 'active') {
        return res
          .status(403)
          .json({ error: 'Please verify your email before logging in' });
      }

      const token = await db.transaction((client) =>
        createSession(client, user.id),
      );
      res.cookie(cookie.name, token, cookie.options);
      return res
        .status(200)
        .json({ user: { id: user.id, email: user.email, role: user.role } });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const token = readSessionToken(req, cookie.name);
      if (token) await deleteSession(db, token);
      const clearOptions = { ...cookie.options };
      delete clearOptions.maxAge;
      res.clearCookie(cookie.name, clearOptions);
      return res.status(204).end();
    } catch (err) {
      return next(err);
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    const { id, email, role, status } = req.user;
    res.status(200).json({ user: { id, email, role, status } });
  });

  return router;
}
