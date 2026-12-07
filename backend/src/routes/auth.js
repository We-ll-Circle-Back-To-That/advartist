import { Router } from 'express';
import { hashPassword } from '../auth/password.js';
import { newToken, hashToken } from '../auth/tokens.js';
import {
  registerSchema,
  verifyEmailSchema,
  formatIssues,
} from '../auth/validation.js';
import {
  TERMS_VERSION,
  VERIFICATION_HOURS,
  REGISTER_MESSAGE,
} from '../auth/constants.js';

const PASS_THROUGH = (req, res, next) => next();

// POST /api/auth/register      create an account (starts as pending_email)
// POST /api/auth/verify-email  activate the account using the emailed token
export function createAuthRouter({
  db,
  mailer,
  registerLimiter = PASS_THROUGH,
  verifyLimiter = PASS_THROUGH,
}) {
  const router = Router();

  router.post('/register', registerLimiter, async (req, res, next) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({
          error: 'Validation failed',
          details: formatIssues(parsed.error),
        });
    }
    const { email, password, role } = parsed.data;

    try {
      // Hash first, so the work done is the same whether or not the email is taken.
      const passwordHash = await hashPassword(password);
      const token = newToken();

      await db.transaction(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO users (email, password_hash, role, over_18_confirmed_at, terms_accepted_at, terms_version)
           VALUES ($1, $2, $3, now(), now(), $4)
           RETURNING id`,
          [email, passwordHash, role, TERMS_VERSION],
        );
        await client.query(
          `INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at)
           VALUES ($1, 'email_verification', $2, now() + make_interval(hours => $3))`,
          [rows[0].id, hashToken(token), VERIFICATION_HOURS],
        );
      });

      // An email failure must not change the response, or it would reveal the account is new.
      try {
        await mailer.sendVerificationEmail({ to: email, token });
      } catch (err) {
        console.error('Could not send verification email:', err.name);
      }
    } catch (err) {
      // 23505 = unique violation, meaning this email is already registered.
      // Say nothing different to the caller.
      if (err.code !== '23505') return next(err);
    }

    return res.status(202).json({ message: REGISTER_MESSAGE });
  });

  router.post('/verify-email', verifyLimiter, async (req, res, next) => {
    const parsed = verifyEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    try {
      const activated = await db.transaction(async (client) => {
        // One statement checks the token and marks it used, so it works only once.
        const { rows } = await client.query(
          `UPDATE auth_tokens
              SET used_at = now()
            WHERE token_hash = $1
              AND purpose = 'email_verification'
              AND used_at IS NULL
              AND expires_at > now()
            RETURNING user_id`,
          [hashToken(parsed.data.token)],
        );
        if (rows.length === 0) return false;

        await client.query(
          `UPDATE users
              SET status = 'active', email_verified_at = now()
            WHERE id = $1 AND status = 'pending_email'`,
          [rows[0].user_id],
        );
        return true;
      });

      if (!activated)
        return res.status(400).json({ error: 'Invalid or expired token' });
      return res.status(200).json({ message: 'Email verified' });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
