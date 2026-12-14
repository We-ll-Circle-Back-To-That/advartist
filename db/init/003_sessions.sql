/*
  Login sessions (schema v1.1).

  After a successful login the server sets a random token in a cookie. Only a
  hash of the token is stored here, never the token itself, so a database leak
  does not give anyone working logins. A session ends when it expires, when the
  user logs out, or when the user is deleted.
*/

CREATE TABLE sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash   bytea NOT NULL UNIQUE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  CONSTRAINT session_expires_after_created CHECK (expires_at > created_at)
);

CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);
