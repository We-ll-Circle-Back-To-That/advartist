// Bump this whenever the terms change, so we know which version each user accepted.
export const TERMS_VERSION = '2026-12-v1';

// Verification links stop working after this long.
export const VERIFICATION_HOURS = 24;

// Same reply whether or not the email was already registered, so the
// endpoint cannot be used to find out who has an account.
export const REGISTER_MESSAGE =
  'Thanks. If this email address can be registered, we have sent a verification email.';

// A login session lasts this long, then the person has to log in again.
export const SESSION_DAYS = 7;

// A person can be logged in on this many devices at once. Logging in again
// beyond this ends their oldest session.
export const MAX_SESSIONS_PER_USER = 5;

// Same reply for a wrong password, an unknown email and a closed account,
// so the endpoint cannot be used to find out who has an account.
export const LOGIN_FAILED_MESSAGE = 'Invalid email or password';
