# ZENTRO — Deployment Guide

How to put ZENTRO online. It was **prepared and rehearsed locally, but never deployed**: no hosting account was used and the steps for a specific host (Vercel, Render, ...) were not run on that host. Where a step depends on the host's screens, this guide says what to set, not which button to click.

Read `docs/SECURITY.md` ("Needs the owner") as well.

## 1. What runs where
| Part | What | Needs |
|------|------|-------|
| Frontend (`frontend/`) | Next.js 16 server (`next start`), not a static site | Node 24 (developed and tested on it; use the same major version), outbound access to the API |
| Backend (`backend/`) | NestJS API (`node dist/main`) | Node 24, **one instance** (the rate limiter is in memory), HTTPS in front |
| Database | Supabase PostgreSQL | a **separate production project** is recommended (see 4) |
| Images | Supabase Storage bucket `product-images` | service-role key on the backend only |

Browser -> Frontend (HTTPS) and Browser -> Backend API (HTTPS, with cookies). The frontend never talks to the database.

## 2. Same site or different sites? (decide this first)
Login is an httpOnly cookie set by the **backend**. The browser only keeps it for the API if the cookie is allowed there:

- **Recommended: both on one registrable domain**, for example `https://shop.example.com` (frontend) and `https://api.example.com` (backend). Use `COOKIE_SAME_SITE=lax`. This is the most reliable setup.
- **Different sites** (for example `something.vercel.app` + `something.onrender.com`): set `COOKIE_SAME_SITE=none`. The cookie is then a third-party cookie. Chrome and Firefox allow it today; **Safari and browsers with strict tracking protection may refuse it, so login would silently fail for those visitors.** This was **not tested** on real hosts. Prefer a custom domain.

Whichever you choose, the data-changing requests are only accepted from the exact `FRONTEND_URL` origin (CSRF defence, answered with 403 otherwise).

## 3. Environment variables
Never commit real values. Only `*.env.example` files are in git. Set them in the host's secret/environment screen.

### Backend
| Variable | Production value | Notes |
|----------|------------------|-------|
| `NODE_ENV` | `production` | Secure cookies, HSTS, Swagger off. With it set, the app **refuses to start** unless `DATABASE_URL` and `FRONTEND_URL` (https) are set |
| `PORT` | host's port (default 4000) | many hosts set it for you |
| `FRONTEND_URL` | exact origin, e.g. `https://shop.example.com` | no path, no trailing slash. Used for CORS and the origin check |
| `DATABASE_URL` | Supabase **transaction pooler** (port 6543), `?pgbouncer=true` | what the running app uses |
| `DIRECT_URL` | Supabase **session pooler** (port 5432) | only for `prisma migrate deploy` and `admin:create`; not needed by the running app |
| `JWT_SECRET` | 32+ random characters, **new for production** | the app refuses to start with a weak one. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. Changing it logs everyone out |
| `JWT_EXPIRES_IN` | `7d` (default) | shorter is safer, e.g. `12h` |
| `COOKIE_SAME_SITE` | `lax` (same site) or `none` (different sites) | see 2 |
| `TRUST_PROXY` | `1` on most hosts | number of proxies in front of the API. Without it every visitor looks like one IP to the rate limiter |
| `SUPABASE_URL` | `https://<ref>.supabase.co` | image upload |
| `SUPABASE_SERVICE_ROLE_KEY` | from Supabase > Project Settings > API Keys | **secret**, backend only. Without it uploads answer 503 |
| `SUPABASE_BUCKET` | `product-images` | |
| `SWAGGER_ENABLED` | leave unset | `true` publishes `/api/docs` listing every route |
| `SEED_ADMIN_*` | do not set | dev seed only; it refuses to run in production |

### Frontend
| Variable | Value | Notes |
|----------|-------|-------|
| `NEXT_PUBLIC_API_URL` | e.g. `https://api.example.com/api` (with `/api`) | **baked in at build time**: change it, then rebuild |
| `PEXELS_API_KEY` | not needed | only for the old, unused `images:fetch` script |

Public variables (`NEXT_PUBLIC_*`) are visible to every visitor. Put no secrets there.

## 4. Database (Supabase)
Use a **new project for production** so test data and real orders never mix. Creating a project may cost money: decide that first.

On the new project, once:
1. Get the two connection strings (Dashboard > Connect): pooler 6543 -> `DATABASE_URL`, pooler 5432 -> `DIRECT_URL`.
2. Create the tables: from your computer, in `backend/`, with `DIRECT_URL` set to the production string (in the shell or a private `.env`, never committed):
   ```powershell
   npm ci
   npx prisma migrate deploy
   ```
   `migrate deploy` only applies the existing migrations (2 today). Never use `migrate dev` or `migrate reset` on production.
3. Run `backend/supabase/storage-setup.sql` (creates the public `product-images` bucket: 5 MB, JPEG/PNG/WebP, only the backend can write).
4. Run `backend/supabase/data-api-lockdown.sql` (closes Supabase's public Data API for every table; the app does not use it). Afterwards the Supabase advisor should list no ERROR.
5. **Do not run `npm run db:seed` and never `npm run test:e2e` against production.** The seed refuses to run in production; the e2e tests create and delete data in whatever database `DATABASE_URL` points at.
6. Check backups: look at what your Supabase plan includes, and test a restore before you have real orders. This project has no backup job of its own.

## 5. Build and start commands
Backend (`backend/`):
```
install: npm ci --include=dev        (the build needs the dev tools; `npm ci` alone is fine only if the host keeps dev dependencies)
build:   npm run build
start:   npm run start:prod          (= node dist/main)
health:  GET /api/health             (200 when the process is up), GET /api/health/db (checks the database)
```
`npm ci` runs `prisma generate` automatically; it needs no database or env values.

Frontend (`frontend/`):
```
install: npm ci
build:   npm run build               (needs NEXT_PUBLIC_API_URL set at this moment)
start:   npm run start               (next start; the host's port variable is used automatically)
```
Next.js sends its own security headers (see `frontend/next.config.ts`). Put no CDN rule in front that strips them.

## 6. The first admin account
There is no admin after a fresh deploy and no sign-up path creates one. Create it from your computer (in `backend/`) with `DIRECT_URL` pointing to the **production** database:
```powershell
$env:ADMIN_EMAIL = "owner@your-shop.example"
$env:ADMIN_PASSWORD = "a long random passphrase, 12+ characters"
npm run admin:create
Remove-Item Env:ADMIN_PASSWORD
```
- It prints the database host first, so you can see which database it is about to change. The password is never printed.
- It creates the account if the email is new. If the email is already a customer it stops, unless you add `$env:ADMIN_PROMOTE = "true"`; then that account becomes an admin and **its password is not touched**.
- Max 72 bytes for the password (bcrypt). Do not reuse a password from anywhere else. There is no password-reset email: if you forget it, set a new one with the same script on a new email, or change it from the account page while logged in.
- Then log in at `/login` and open `/admin`.
- The shop starts **empty** (the 8 demo categories and 32 demo products exist only in the development database). Add categories, products and photos in the admin area.

## 7. Release checklist
Before the first real customer:
- [ ] Production Supabase project created; `migrate deploy`, `storage-setup.sql`, `data-api-lockdown.sql` run; advisor shows no ERROR
- [ ] Backend env complete (section 3) with a **new** `JWT_SECRET`; backend starts and `/api/health/db` answers 200
- [ ] `FRONTEND_URL` equals the real website origin exactly; `/api/docs` answers 404
- [ ] Frontend built with the real `NEXT_PUBLIC_API_URL`
- [ ] Admin account created; you can log in and open `/admin`
- [ ] Browser check on the real URLs: register a test customer, add to cart, place a COD order, see it in `/admin/orders`, move it to DELIVERED, cancel another one (stock comes back). Then delete the test data. Also try login in **Safari** if you chose `COOKIE_SAME_SITE=none`
- [ ] Upload one product photo from the admin product page (needs the service-role key)
- [ ] `docs/SECURITY.md` "Known limitations" read and accepted (no password reset, no 2FA, no admin audit log, no account lockout)
- [ ] **The site has no terms, privacy, return-policy or contact page and no contact details anywhere** (the footer only has shop links). A real shop needs them: write them (and get legal advice for Bangladesh) before selling; adding the pages is a small frontend task for a later phase
- [ ] Someone watches the logs / uptime (a free uptime check on `/api/health` is enough to start)

## 8. Updating later
1. Merge and test locally (`npm test`, `npm run test:e2e` against the **dev** database only).
2. New database migration? Apply it to production first with `npx prisma migrate deploy` (additive changes keep the old code working), then deploy the backend.
3. Deploy backend, then frontend. If `NEXT_PUBLIC_API_URL` changed, the frontend must be rebuilt.
4. Check `/api/health/db`, log in, open `/admin`.

## 9. Troubleshooting
| Symptom | Likely cause |
|---------|--------------|
| Backend exits at start: "JWT_SECRET ...", "DATABASE_URL is required", "FRONTEND_URL is required ..." | variable missing or placeholder (section 3) |
| Browser console: CORS error, or every POST answers 403 "Cross-site request blocked" | `FRONTEND_URL` is not the exact origin the browser shows (scheme, host, port; no trailing slash) |
| Login works but you are logged out on the next page / `/api/auth/me` is 401 | cookie not stored: `COOKIE_SAME_SITE` wrong for your setup, API not on HTTPS, or the browser blocks third-party cookies (section 2) |
| Many users get `429` | `TRUST_PROXY` not set, so all visitors share one IP |
| `500` on everything touching data, `/api/health/db` fails | wrong `DATABASE_URL`, database paused (Supabase free projects pause when idle), or the password changed |
| Image upload answers 503 | `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_URL` missing, or the bucket SQL was not run |
| Product photos do not show | image is not from your project's `product-images` bucket (the frontend only allows `https://<ref>.supabase.co/storage/v1/object/public/product-images/**`) |
| First request after idle is slow | free hosts put the server to sleep; a paid plan or an uptime ping avoids it |
