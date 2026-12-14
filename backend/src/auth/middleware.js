import { parseCookie } from 'cookie';
import { findSessionUser } from './sessions.js';

// Pulls the session token out of the Cookie header, or null if it is missing
// or not the right shape.
export function readSessionToken(req, cookieName) {
  const header = req.headers.cookie;
  if (!header) return null;
  const value = parseCookie(header)[cookieName];
  return typeof value === 'string' && value.length >= 20 && value.length <= 200
    ? value
    : null;
}

// Blocks the request unless there is a valid session. Sets req.user if there is.
export function createRequireAuth({ db, cookieName }) {
  return async function requireAuth(req, res, next) {
    try {
      const token = readSessionToken(req, cookieName);
      const user = token ? await findSessionUser(db, token) : null;
      if (!user) return res.status(401).json({ error: 'Not logged in' });
      req.user = user;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

// Extra protection against cross-site request forgery. Browsers always send an
// Origin header on cross-site POSTs, so a request from a site we do not know is
// refused. Requests with no Origin (curl, tests, other servers) are allowed.
export function createOriginCheck({ allowedOrigins }) {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  return function originCheck(req, res, next) {
    if (safeMethods.has(req.method)) return next();
    const origin = req.get('origin');
    if (origin && !allowedOrigins.includes(origin)) {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
    return next();
  };
}
