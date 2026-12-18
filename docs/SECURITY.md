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
- **No privilege escalation:** registration accepts only `name, email, password, phone` (global `forbidNonWhitelisted` → `role` in the body is a 400) and always creates a `CUSTOMER`. There is no public admin registration; the dev admin comes from `npm run db:seed` and production admins from `npm run admin:create` (run by the owner on their own computer; takes email and password from environment variables, needs 12+ characters, never prints the password, refuses to change the password of an existing account; unit-tested and tried against the dev database).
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
No claim of complete security is made. Open items after the Phase 12 review (details in the Phase 12 section):
- **Supabase Data API lock-down applied to the dev project on 2026-12-18** (`backend/supabase/data-api-lockdown.sql`). **Any new Supabase project (staging, production) needs the same script run once.**
- No audit log of admin actions, no 2FA, no password reset or email verification.
- Login is limited per IP (10/min), not per account: there is no account lockout. The limiter is in memory (one instance) and needs `TRUST_PROXY` behind a proxy.
- Passwords are checked for length only (8 to 72). bcrypt reads only the first 72 **bytes**, so for non-ASCII passwords (e.g. Bangla, 3 bytes per character) only the first 24 characters count. No common-password list.
- Tokens last `JWT_EXPIRES_IN` (default 7d). They can be ended early only by changing the password.
- The frontend CSP has no `script-src` (needs per-request nonces); image uploads are not re-encoded or virus-scanned.
- Register tells a visitor that an email already exists (409).
- Dev-only `npm audit` findings remain (see Phase 12).

## Environment note
The project lives in E:\ZENTRO with its own Git repository, separate from the user home folder.

## Catalogue endpoints (Phase 5)
- All `/api/admin/*` catalogue routes use `JwtAuthGuard` + `RolesGuard('ADMIN')` at class level; e2e tests assert 401 for anonymous and 403 for customers on create, list and delete.
- Query and body DTOs whitelist fields and reject unknown ones (`forbidNonWhitelisted`), so a client cannot set `slug`, `role`-like fields or other internals. Limits: page size max 50, search text max 100 chars, price/stock upper bounds.
- Search uses Prisma parameterised queries (no string-built SQL); `%`, `_` and `\` in search text are escaped so they match literally. An e2e test sends a SQL-injection-style string and checks it is treated as plain text.
- Inactive products are invisible to public endpoints (404) but kept in the database; products in past orders are never hard-deleted.
- Prices are never taken from the client for orders: later phases must read `price` from the database (Phase 7/8).

## Image uploads (Phase 6)
- Only ADMIN users can upload, reorder or delete images (`JwtAuthGuard` + `RolesGuard`, evaluated before the multipart body is parsed). The bucket has **no** write policies, so the public `anon`/`authenticated` API keys cannot upload or delete; only the backend's service-role key can. That key lives only in `backend/.env` and is never sent to the frontend.
- Validation on every upload: allowed type (JPEG/PNG/WebP), matching file extension, **real content checked by magic bytes** (a spoofed `Content-Type`, an HTML or SVG file renamed to .png, or `photo.jpg.php` are rejected), size limit 5 MB (enforced by multer while streaming and again in the service), one file per request, max 8 images per product. SVG and GIF are deliberately not allowed (SVG can carry scripts).
- The storage path is generated server-side from a UUID, so file names and path traversal tricks from the client have no effect. A file is removed again if its database row cannot be saved.
- The bucket itself also enforces 5 MB and the three MIME types as a second line of defence.
- Known limits: images are not re-encoded or virus-scanned (magic bytes prove the format starts correctly, not that the whole file is a harmless image); public bucket URLs are guessable only through random UUIDs but are not secret; no per-admin upload rate limit beyond the global 100 requests/minute.

## Cart (Phase 7)
- Prices, line totals and the subtotal are calculated in `CartService` from database prices with `Prisma.Decimal`; the request DTOs have no price field and unknown fields are rejected (400), so a client cannot send or tamper with prices. An e2e test also proves a later price change shows up in the cart immediately.
- Every cart query is scoped by the authenticated user's id (from the JWT, never from the request body). Another user's line is a 404; e2e tests cover read/update/delete across two users.
- Stock and `isActive` are validated server-side on add and update. The cart is **not** a stock reservation: Phase 8 must re-check stock and prices inside the checkout transaction.
- Frontend: the login token is in an httpOnly cookie (never in JavaScript, localStorage or the URL). The post-login `?next=` redirect only accepts paths on this site (`/...`, not `//host` or full URLs), preventing open redirects.

## Checkout & orders (Phase 8)
- **No client-controlled money:** `CreateOrderDto` has no price/total/shipping/user/status fields and unknown fields are rejected (400). Prices come from the database inside the checkout transaction; shipping from `calculateShippingFee`.
- **Overselling is impossible:** stock is reduced with a conditional update (`stock >= quantity`, same price, still active). A concurrency e2e test sends two checkouts for the last item at the same moment: exactly one succeeds, stock ends at 0.
- **All-or-nothing:** one transaction; a test proves that when the second item fails, the first item's stock is unchanged and no order exists. Products are locked in a fixed (id) order to avoid deadlocks between two checkouts.
- **Duplicate submissions:** `idempotencyKey` is unique per user; sending it twice (even simultaneously) returns the same order and takes stock once (tested).
- **Privacy:** orders are always filtered by the JWT user id; another customer's order is 404, so ids cannot be probed. Order numbers use random characters (not a counter), so they cannot be guessed or used to estimate sales.
- **History is preserved:** order items snapshot name and price; `Order.userId` is `Restrict`, so customers with orders cannot be deleted. The shipping address is stored as a snapshot on the order.
- Rate limit: 10 checkouts per minute per client. Payment: Cash on Delivery only; no card data is ever handled.
- Cancelling and status changes for admins are in the Phase 10 section.

## Customer account (Phase 9)
- **No privilege escalation through the profile:** `UpdateProfileDto` accepts only `name` and `phone`; the global whitelist rejects `role`, `email`, `password` and `id` with 400 (tested, and the DB row is checked afterwards).
- **Password change** requires the current password (bcrypt compare), a different 8–72 character new password, and is rate-limited (5/min). The new hash uses the same cost factor as registration. Tested: new password logs in, old one gets 401.
- **Other devices are signed out on a password change:** the JWT carries `User.tokenVersion` (`tv`); a password change raises it and issues this device a fresh cookie, so older tokens (other devices, a thief's copy) get 401 on their next request. Rejected attempts and profile edits do not bump it. Still open: no "sign out everywhere" button and no revoking one session (needs a session table). Tokens issued before the feature count as version 0.
- **Ownership:** addresses and orders are always filtered by the JWT user id; address update/delete use `updateMany/deleteMany` with `userId` in the filter, so even a race cannot touch another user's row. Foreign ids are 404.
- **Cancel is atomic:** a customer can cancel only `PENDING` orders; the status change is a conditional update, so a customer cancel racing with the shop confirming the order has exactly one winner (tested 3 rounds) and the stock always matches.
- Frontend: the checkout "saved address" picker only fills the form; the server still validates everything again and prices the order itself.

## Admin back office (Phase 10)
- **Every admin route is guarded** by `JwtAuthGuard` + `RolesGuard` with `@Roles('ADMIN')` at class level (orders, customers, stats and the Phase 5-6 catalogue/image routes). The role comes from the database on every request. `test/admin.e2e-spec.ts` loops over a list of **all 18 admin routes** and asserts 401 for anonymous and 403 for a CUSTOMER on each; a further test reads the routes registered in Express and fails if an `/api/admin` route is missing from that list, so a new unguarded admin route cannot slip in unnoticed.
- **The frontend gate is only a courtesy.** `/admin` shows a sign-in prompt or a "no access" message from `GET /api/auth/me` and does not even send admin requests unless the user is an ADMIN. Hiding the link in the navbar is not security; the backend is.
- **Status changes keep the old guarantees:** one place (`OrdersService.changeStatus`) holds the state machine, the conditional update (two admins at once: one wins, the other gets 400/409), single stock return on cancel and COD-paid-on-delivery. The body accepts only `status` (extra fields such as `paymentStatus` or `total` → 400). Tested over HTTP including a 3-round race with the stock checked afterwards.
- **No password leaks:** customer queries use an explicit `select` without `password`; e2e tests scan the JSON of the customer list and detail for `password` and bcrypt hashes. The customers endpoint returns CUSTOMER accounts only; admin accounts are 404 there.
- **No customer delete/edit endpoint** by design (order history must stay; `Order.userId` is Restrict).
- **Search is literal:** `%`, `_`, `\` in order/customer search are escaped (e2e: `%`, `_` match nothing). Page size is capped at 50, search text at 100 characters.
- **Not changed / still open:** admin actions are not written to an audit log (who cancelled which order); the global rate limit (100/min) is the only brake on admin routes; if an admin account is stolen the attacker can cancel orders and edit prices, so use a strong password (no 2FA yet). Because `tokenVersion` is now in place, an admin who suspects a stolen session can change the password to end every other session. Image upload through the admin UI could not be exercised against real Storage (service-role key not set).

## Phase 12 — security review and hardening
**Method:** read every controller and guard; scripted route inventory; attacked the running API and the production build; checked dependencies and the Supabase project advisor. Findings, in order of importance:

| # | Finding | Severity | Status |
|---|---------|----------|--------|
| 1 | `public._prisma_migrations` has row level security OFF, so the public anon key can read/write it through Supabase's Data API (Supabase advisor: ERROR). The 8 shop tables are fine: RLS on, no policies = denied. | Medium | **Fixed 2026-12-18 on the dev project** with the owner's approval (`backend/supabase/data-api-lockdown.sql`); must be run again on production |
| 2 | Post-login redirect `?next=` accepted `/<TAB>/evil.example`. Browsers delete the tab, so it becomes `//evil.example` (checked: the URL parser returns `http://evil.example/`). | Medium (open redirect) | Fixed: control characters, spaces and backslashes are refused (`safe-redirect.ts`, 4 tests) |
| 3 | A correctly signed token with a missing or non-UUID `sub` caused a 500 (database error) instead of 401. Needs the JWT secret to forge, so low risk, but it is an unhandled path. | Low | Fixed in `JwtStrategy` (+ unit and e2e tests) |
| 4 | No CSRF defence beyond `SameSite=Lax`. If production must use `COOKIE_SAME_SITE=none`, a cross-site form POST would carry the cookie. | Medium for that deployment | Fixed: browser requests that change data must come from `FRONTEND_URL` (`originCheck`, 403 otherwise; no `Origin` header = not a browser cross-site request = allowed) |
| 5 | Swagger UI (`/api/docs`) listed every route, admin included, in production. | Low | Fixed: off when `NODE_ENV=production` unless `SWAGGER_ENABLED=true` |
| 6 | Behind a proxy the rate limiter would count all visitors as one IP. | Low (availability) | Fixed: `TRUST_PROXY=<hops>` (validated at startup) |
| 7 | Next.js image optimizer accepted any `*.supabase.co` path and Pexels (no longer used): usable as an image proxy. | Low | Fixed: only `/storage/v1/object/public/product-images/**` |
| 8 | Frontend sent no security headers; `X-Powered-By: Next.js`. | Low | Fixed: nosniff, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy, HSTS, CSP `frame-ancestors/base-uri/form-action/object-src`; header removed |
| 9 | `npm audit`: backend 3 high (`effect` ReDoS, pulled in by the Prisma CLI config loader, not by request handling). | Low in practice | Fixed with an npm `overrides` entry (`effect` 3.22.6; Prisma pins 3.20.0). `prisma migrate status`, `generate`, build and tests re-run fine. Frontend: 0. |
| 10 | Remaining `npm audit` items are dev tools only (`@nestjs/cli` -> minimatch, `@nestjs/mau` -> tmp/undici/inquirer). Not installed in production. | Low | Accepted, no safe fix without upgrading those tools |
| 11 | A hung database connection (pooler closed it) could block a request for minutes. | Reliability | Mitigated: pool and query timeouts (10 s connect, 25 s query, 10 s idle, keep-alive). Cause not proven, see PROGRESS.md. |

**Checked and found fine** (all by test or by running it): every route is protected unless it is on a fixed public list (adding a public route fails a test); every `/admin` route has `JwtAuthGuard` + `RolesGuard` + `@Roles('ADMIN')`; forged tokens (wrong secret, tampered payload, `alg: none`, wrong algorithm, expired, no subject, unknown user, `role: ADMIN` claim) never work; token only from the cookie (not header or URL); cookie `HttpOnly`, `SameSite=Lax`, `Secure` in production (unit-tested); helmet headers, no `X-Powered-By`; CORS only for the frontend origin with credentials; malformed JSON gives 400 with no stack, 2 MB body gives 413, unknown paths 404, bad ids 400 (no database text); SQL-looking input stays plain text and tables survive; no password hash or `tokenVersion` in any response; no raw SQL except `SELECT 1`; no `dangerouslySetInnerHTML`, `eval`, localStorage or `document.cookie` in the frontend; secrets: only `*.env.example` files are tracked, no key in `NEXT_PUBLIC_*`.

**Tests added:** `test/security.e2e-spec.ts` (25), `origin-check.spec.ts`, `auth-cookie.spec.ts`, TRUST_PROXY and token-subject unit tests, and the first frontend tests (`frontend/tests`, `npm test`: redirect safety, money formatting, address rules).

**Needs the owner:** (a) run `backend/supabase/data-api-lockdown.sql` on the production Supabase project too; (b) for production set `NODE_ENV=production`, a strong `JWT_SECRET`, `FRONTEND_URL` (exact origin), `TRUST_PROXY`, and `COOKIE_SAME_SITE=none` only if frontend and API are on different sites; (c) decide about an admin audit log (needs a new table) and about a shorter `JWT_EXPIRES_IN` for admins.

## Phase 13 — deploy preparation
- **Startup checks in production:** with `NODE_ENV=production` the API refuses to start without `DATABASE_URL`, and without `FRONTEND_URL` as an `https://` origin (`http://localhost` is accepted only for trying a production build on your own computer). Before, a forgotten value showed up later as 500 errors or browser CORS failures. Unit-tested.
- **Fresh install no longer needs database settings:** `npm ci` runs `prisma generate`, which failed on a clean machine without `DIRECT_URL`. Found by installing a clean copy of the repository; fixed in `prisma.config.ts`.
- **Cross-site cookies:** see `docs/DEPLOYMENT.md` section 2. Frontend and API on one domain is the safe setup; on different sites Safari may refuse the login cookie (not tested on real hosts).
- **Not done:** no terms, privacy, return-policy or contact page exists on the website; an e2e run must never point at the production database.
