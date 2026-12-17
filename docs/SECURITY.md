# ZENTRO — Security Notes

## Planned controls
- bcrypt password hashing; JWT in httpOnly cookie; generic login errors.
- Global ValidationPipe (whitelist, forbidNonWhitelisted); role never accepted from client.
- JwtAuthGuard + RolesGuard on all admin routes; ownership checks on orders/cart/addresses.
- Rate limiting (@nestjs/throttler), stricter on auth.
- CORS restricted to frontend origin; helmet headers.
- Upload validation: MIME type, extension, size limit; admin only; service-role key backend only.
- Server-side price/stock calculation; transactional checkout; idempotency key.
- Secrets only in .env (git-ignored); `.env.example` has placeholders.

## Implemented in Phase 4 (Authentication)
- **Passwords:** bcrypt (cost 12), min 8 / max 72 chars (bcrypt ignores bytes past 72). The hash is never returned: user queries use an explicit `select` without `password`; only login reads the hash.
- **Token:** JWT (HS256, `JWT_EXPIRES_IN`, default 7d) holding only the user id. It is sent as an **httpOnly** cookie `zentro_token` (`SameSite=Lax`, `Secure` in production, path `/`). Frontend JavaScript cannot read it, so XSS cannot steal it. The strategy accepts the cookie only (no header, no query string).
- **Role is always read from the database** on every request (JwtStrategy reloads the user), never from the token. A deleted user or a role change takes effect immediately.
- **Startup check:** the app refuses to start when `JWT_SECRET` is missing, a placeholder (`change-me`) or shorter than 32 characters, or when `JWT_EXPIRES_IN` / `COOKIE_SAME_SITE` are malformed.
- **Login errors are generic:** unknown email and wrong password give the same 401 message, and an unknown email is still compared against a dummy bcrypt hash so response time does not reveal which emails exist.
- **No privilege escalation:** registration accepts only `name, email, password, phone` (global `forbidNonWhitelisted` → `role` in the body is a 400) and always creates a `CUSTOMER`. There is no public admin registration; the dev admin comes from `npm run db:seed`.
- **Guards:** `JwtAuthGuard` (401) + `RolesGuard` with `@Roles()` (403). `RolesGuard` fails closed (no user → 403).
- **Rate limiting:** `@nestjs/throttler` globally (100/min/IP); register 5/min, login 10/min.
- **Email handling:** emails are trimmed and lower-cased; the DB unique index plus a `P2002` catch makes simultaneous duplicate sign-ups return 409.

### Phase 4 notes / limitations
- **Register reveals whether an email exists** (409). This is the usual trade-off for a usable sign-up form; login does not leak it.
- **CSRF:** with `SameSite=Lax` and CORS limited to `FRONTEND_URL`, cross-site POSTs do not carry the cookie. If production uses different sites (Vercel ↔ Render) you must set `COOKIE_SAME_SITE=none` (forces `Secure`); cookies are then sent cross-site and a CSRF defence (e.g. custom header check / CSRF token) must be added before launch. Prefer putting both on one parent domain (e.g. `app.example.com` + `api.example.com`) and keeping `Lax`.
- **Behind a proxy (Render etc.)** the rate limiter sees the proxy IP unless Express `trust proxy` is configured. Set it at deploy time (Phase 13).
- **Throttler storage is in memory** (per process): fine for one instance; use a shared store if the API is scaled out.
- **No logout-everywhere / token revocation:** logout only clears the browser cookie; a stolen token stays valid until it expires (keep `JWT_EXPIRES_IN` modest). No password reset or email verification yet.
- The unit/e2e tests use their own throw-away JWT secret and delete the users they create (`e2e-*@zentro-test.example`).

## Known limitations
To be filled after the Phase 12 security review. No claim of complete security is made.

## Environment note
The project lives in E:\ZENTRO with its own Git repository, separate from the user home folder.
