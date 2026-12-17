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
- **Still open:** cancelling and status changes have no HTTP endpoint yet (Phase 10 adds them behind JwtAuthGuard + RolesGuard(ADMIN)).

## Customer account (Phase 9)
- **No privilege escalation through the profile:** `UpdateProfileDto` accepts only `name` and `phone`; the global whitelist rejects `role`, `email`, `password` and `id` with 400 (tested, and the DB row is checked afterwards).
- **Password change** requires the current password (bcrypt compare), a different 8–72 character new password, and is rate-limited (5/min). The new hash uses the same cost factor as registration. Tested: new password logs in, old one gets 401.
- **Known limitation:** tokens are stateless JWTs, so after a password change other devices stay signed in until their token expires (`JWT_EXPIRES_IN`). Revoking them needs a `tokenVersion` column on `User` (a schema change, to be approved first). Recommended before production.
- **Ownership:** addresses and orders are always filtered by the JWT user id; address update/delete use `updateMany/deleteMany` with `userId` in the filter, so even a race cannot touch another user's row. Foreign ids are 404.
- **Cancel is atomic:** a customer can cancel only `PENDING` orders; the status change is a conditional update, so a customer cancel racing with the shop confirming the order has exactly one winner (tested 3 rounds) and the stock always matches.
- Frontend: the checkout "saved address" picker only fills the form; the server still validates everything again and prices the order itself.
