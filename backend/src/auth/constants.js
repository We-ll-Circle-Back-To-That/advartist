// Bump this whenever the terms change, so we know which version each user accepted.
export const TERMS_VERSION = '2026-12-v1';

// Verification links stop working after this long.
export const VERIFICATION_HOURS = 24;

// Same reply whether or not the email was already registered, so the
// endpoint cannot be used to find out who has an account.
export const REGISTER_MESSAGE =
  'Thanks. If this email address can be registered, we have sent a verification email.';
