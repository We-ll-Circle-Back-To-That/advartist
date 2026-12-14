# Advartist API guide

This guide describes the backend API as it stands today. It is for anyone building the frontend or testing the backend. Sign-up, email verification, login and logout are built. Profiles, search and messaging are not.

Base URL while developing: `http://localhost:3000`

## How it works

- Requests and replies are JSON. Send `Content-Type: application/json` on every request with a body.
- Logging in sets a **session cookie**. The browser sends it back automatically. The frontend never sees or stores the token, and page scripts cannot read it.
- When calling the API from the frontend with `fetch`, include `credentials: 'include'` so the cookie is sent.
- Errors look like `{ "error": "Message" }`. Validation errors also include a `details` list naming each field.
- Passwords and password hashes are never returned by any endpoint.

## Endpoints

### GET /api/health

Is the server running?

- `200` `{ "status": "ok" }`

### GET /api/health/db

Can the server reach the database?

- `200` `{ "status": "ok", "database": "up" }`
- `503` `{ "status": "unavailable", "database": "down" }`

### POST /api/auth/register

Create an account. It starts as pending until the email is verified.

Request:

```json
{
  "email": "ann@example.com",
  "password": "at least 10 characters",
  "role": "artist",
  "over18": true,
  "acceptedTerms": true
}
```

- `email`: a valid email address (saved in lower case).
- `password`: 10 to 128 characters.
- `role`: `artist` or `organiser`.
- `over18` and `acceptedTerms`: both must be `true`.
- Any other field is rejected.

Replies:

- `202` `{ "message": "Thanks. If this email address can be registered, we have sent a verification email." }` The reply is the same whether or not the email was already registered, so the endpoint cannot be used to find out who has an account.
- `400` validation failed, with a `details` list.
- `429` too many attempts.

In development the verification link is printed in the backend terminal, because real email sending is not built yet.

### POST /api/auth/verify-email

Activate an account using the token from the email. A token works once and expires after 24 hours.

Request: `{ "token": "the token from the email link" }`

- `200` `{ "message": "Email verified" }`
- `400` `{ "error": "Invalid or expired token" }` (unknown, used or expired, all the same reply)
- `429` too many attempts.

### POST /api/auth/login

Log in. On success the reply sets the session cookie.

Request: `{ "email": "ann@example.com", "password": "..." }`

- `200` `{ "user": { "id": "...", "email": "ann@example.com", "role": "artist" } }` and a `Set-Cookie` header.
- `400` validation failed.
- `401` `{ "error": "Invalid email or password" }` for a wrong password, an unknown email, or a suspended or deleted account. The reply is identical for all of them.
- `403` `{ "error": "Please verify your email before logging in" }` when the password is right but the email has not been confirmed.
- `403` `{ "error": "Origin not allowed" }` when the request comes from a website that is not allowed (see Security).
- `429` too many attempts.

### POST /api/auth/logout

Log out. Ends the session and clears the cookie. It works the same if nobody is logged in.

- `204` no content.

### GET /api/auth/me

Who is logged in? Needs the session cookie.

- `200` `{ "user": { "id": "...", "email": "ann@example.com", "role": "artist", "status": "active" } }`
- `401` `{ "error": "Not logged in" }` (no cookie, expired session, or a closed account)

## Sessions

- A session lasts 7 days from login, then the person has to log in again.
- A person can be logged in on up to 5 devices. A sixth login ends the oldest session.
- Logging out, suspending the account or deleting the account ends the session straight away.
- Only a hash of the session token is stored in the database.

## Security notes for frontend developers

- The cookie is `HttpOnly` (scripts cannot read it) and `SameSite=Lax` (not sent on cross-site POST requests). In production it is also `Secure` (HTTPS only).
- Browsers send an `Origin` header on cross-site requests. Any POST from an origin that is not in the `ALLOWED_ORIGINS` setting is refused with `403`. For local development the default is `http://localhost:3000`.
- Cross-origin requests (a frontend on a different address from the API) also need CORS to be set up on the backend. That is not configured yet. Serving the frontend and the API from the same address avoids the problem.
- Responses from the auth endpoints are marked `no-store`, so browsers and proxies do not keep copies.

## Rate limits

Register, verify-email and login each allow 10 attempts per 15 minutes per IP address. After that the reply is `429` until the window passes.

## Try it

```bash
# Sign up
curl -i -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"ann@example.com","password":"correct horse battery","role":"artist","over18":true,"acceptedTerms":true}'

# Verify (paste the token printed in the backend terminal)
curl -i -X POST http://localhost:3000/api/auth/verify-email \
  -H "Content-Type: application/json" \
  -d '{"token":"PASTE_TOKEN_HERE"}'

# Log in and keep the cookie in a file
curl -i -c cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ann@example.com","password":"correct horse battery"}'

# Who am I (sends the saved cookie)
curl -i -b cookies.txt http://localhost:3000/api/auth/me

# Log out
curl -i -b cookies.txt -c cookies.txt -X POST http://localhost:3000/api/auth/logout
```
