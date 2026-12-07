import { randomBytes, createHash } from 'node:crypto';

// A random, unguessable token to put in the email link.
export function newToken() {
  return randomBytes(32).toString('base64url');
}

// Only this hash is stored in the database, never the token itself, so a
// database leak does not give anyone working verification links.
export function hashToken(token) {
  return createHash('sha256').update(token).digest();
}
