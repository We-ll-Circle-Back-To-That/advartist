# Why we use sessions instead of tokens

Decision date: 14 December 2026
Decided by: Sam (backend). Megan was unavailable, so this needs her review when she is back.

## The decision

When someone logs in, the server creates a **session**: a record in the `sessions` table, plus a long random value that is sent to the browser in a cookie. On every later request the browser sends the cookie back and the server looks the session up. Only a SHA-256 hash of the random value is stored, so a copy of the database cannot be used to log in as anyone.

The alternative we considered is a **signed token** (a JWT). The server hands the browser a self-contained token that proves who they are, and then does not need to look anything up.

## Why sessions

- **We can end a login straight away.** Logging out, suspending an account and deleting an account all delete the session row, and the very next request is refused. A signed token stays valid until it expires unless we build a blocklist, which brings back the database lookup we were trying to avoid.
- **The browser cannot leak it to page scripts.** The cookie is `HttpOnly`, so JavaScript on the page cannot read it. A token kept in browser storage can be stolen by any script injected into the page.
- **Fewer ways to get it wrong.** Signed tokens bring extra choices (signing algorithm, secret storage, expiry, refresh tokens) and each one is a known source of security mistakes. A random value looked up in a table has far fewer.
- **It fits what we have.** We run one backend and one database. The main benefit of tokens, not needing a database lookup, does not help us at our size.

## What it costs

- One small database lookup per request. The `last_seen_at` time is only updated every 5 minutes to keep this cheap.
- Cookies need protecting against cross-site requests. We use `SameSite=Lax` and refuse POST requests from origins that are not on our allowed list.
- If the frontend is served from a different address to the API, CORS has to be set up with credentials allowed. That is not done yet.

## Settings we chose

- Sessions last 7 days, then the person logs in again.
- At most 5 devices per person; a sixth login ends the oldest session.
- In production the cookie is also `Secure` (HTTPS only) and uses the `__Host-` prefix.

## When we would revisit

If several separate services ever need to check who is logged in without sharing our database, signed tokens become worth the extra complexity. Until then, sessions are simpler and safer.
