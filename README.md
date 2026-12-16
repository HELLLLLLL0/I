# Game Hub

Static games with a server-side shared-password gate on Vercel. Every route,
including game files, passes through `proxy.js` before it is served.

## Local preview

Use Node.js 22 or later. Run `npm ci`, `npm run build`, then `npm run dev`.
The protected preview opens at `http://127.0.0.1:8766`.

Set these server-only values in ignored `.env.local` for local use, and in
Vercel's Production and Preview environment settings for deployments:

- `SITE_PASSWORD_HASH`: salted scrypt hash from `hashPassword()` in `server/auth.mjs`.
- `SITE_SESSION_SECRET`: a random signing key of at least 32 characters.

The site refuses access if either setting is missing. Do not put passwords or
signing keys in source files. Changing either value invalidates existing sessions;
Vercel environment changes need a new deployment to take effect.

Sessions last eight hours. The **Lock site** button clears the current browser's
session. Login attempts are limited per warm server instance; this is not a
distributed rate limiter. A shared password restricts website access but does not
prevent authorized visitors from saving games or accessing the public GitHub repo.

`npm test` checks the password gate and game loaders. A plain static file server
does not run the password gate; use `npm run dev` or the Vercel deployment.
