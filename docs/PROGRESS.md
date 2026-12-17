# ZENTRO — Progress

**Current phase:** Phase 4 complete — awaiting approval for Phase 5.

## Completed
- Phase 0: inspected folder (empty), tools (Node v24.15.0, npm 11.12.1, Git 2.47.1), Supabase MCP (connected, 0 projects), wrote docs.

- Phase 1: frontend (Next.js 16, React 19, Tailwind 4, shadcn/ui, TanStack Query, RHF, Zod, Lucide) and backend (NestJS 12 ESM, config, Swagger, helmet, cookie-parser, class-validator, global /api prefix, CORS) set up. Both run: frontend :3000 (HTTP 200), backend :4000 (`/api/health` ok, `/api/docs` 200).
- Phase 2: frontend UI with mock data — Navbar, Logo, SearchBar, CategoryNavigation, Footer, ProductCard/Grid, PriceDisplay, RatingStars, CartButton, ProductFilters, Pagination, LoadingSkeleton, EmptyState, ErrorState, ConfirmationDialog; pages: Home, Products (search/filter/sort/pagination via URL), Product detail (gallery, related), Not Found, plus placeholder /cart and /login.
- Phase 3 (done): Supabase project `zentro` created (ref `ibzaqerxpogxxmogsddn`, ap-southeast-1, free). Prisma 7.10.1 schema (8 models + enums), prisma.config.ts, PrismaService/Module, `GET /api/health/db`, dev seed (8 categories, 32 products, optional dev admin). Migration `20261217161346_init` applied to the Supabase DB (includes CHECK constraints stock>=0, price>=0, quantity>=1 and RLS enabled with no policies on all 8 tables so the public anon API cannot read data). Seed run: 8 categories, 32 products verified by SQL. `GET /api/health/db` returned connected. Backend build/lint/unit/e2e pass.

- Phase 4 (done): `users` + `auth` modules. `POST /api/auth/register|login|logout`, `GET /api/auth/me`. JWT in httpOnly `zentro_token` cookie (SameSite=Lax, Secure in production), Passport JwtStrategy reading the cookie and re-loading the user (role from DB), `JwtAuthGuard`, `RolesGuard` + `@Roles()`, `@CurrentUser()`. bcrypt cost 12, generic login error with dummy-hash timing protection, role never accepted from the client (400), `@nestjs/throttler` global (register 5/min, login 10/min). Startup fails if `JWT_SECRET` is missing/placeholder/<32 chars. Shared `configureApp()` (app.setup.ts) used by main.ts and the e2e tests; Swagger has cookie auth. Added deps: @nestjs/passport, @nestjs/jwt, @nestjs/throttler, passport, passport-jwt (+ types). The generated `nestjs-auth` skill suggests the new `@nestjs/authentication` package; we kept Passport as CLAUDE.md specifies.

## Pending
- **Owner action:** set a real `JWT_SECRET` (32+ random chars) in backend/.env — the server will not start with `change-me`. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` and paste it yourself.
- Phase 3 follow-up (needed to log in as admin): set SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD in backend/.env and re-run `npm run db:seed` to create the dev admin (Phase 4 needs it).
- Phases 4–13 (see PROJECT_PLAN.md).

## Known issues / risks
- Product photos: Pexels fetch script is ready (`npm run images:fetch`) but NOT yet run — needs `PEXELS_API_KEY` in frontend/.env.local. Until then products show a local placeholder. See docs/IMAGE_SOURCES.md.
- Add-to-cart button is disabled and /cart, /login are placeholders until Phases 7 and 11 (auth API exists now, but the frontend is not connected yet).
- Product listing filters mock data in the browser; Phase 11 swaps it for API calls.
- Currency symbol ৳ falls back to a system font (Plus Jakarta Sans has no Bengali glyphs).
- `ErrorState` and `ConfirmationDialog` are built but not used by any page yet (used from Phase 7+).
- (Resolved) Project moved to E:\ZENTRO with its own git repo (git init done, no commits yet).
- No Supabase project exists yet — must be created (free tier is fine; creating one may incur cost on paid orgs → ask first).
- Node 24 is very new; verify NestJS/Next.js compatibility in Phase 1 (Node 22 LTS is the safer fallback).

## Technical decisions
- DB password was shared in chat during setup; consider resetting it (Dashboard > Database) before any real data/production and update backend/.env.
- Prisma pinned to 7.10.1 (npm `latest` tag points to an 8.0 release candidate; avoided). Client generated to src/generated/prisma (git-ignored, regenerated on npm install). App uses DATABASE_URL via @prisma/adapter-pg; migrate/seed use DIRECT_URL.
- Seed has no product images yet (images deferred by owner); ProductImage rows added later.
- NestJS 12 is ESM-only: relative imports end in `.js`; tests use Vitest; lint uses oxlint (generated defaults, kept).
- Removed the generated `@nestjs/observe` telemetry module (not needed). `backend/CLAUDE.md`/`AGENTS.md` (generated) still mention it; ignore.
- `npm audit` on backend: 0 production vulnerabilities; remaining ones are in dev tooling (Nest CLI/mau).
- `npm audit --omit=dev` (checked after Phase 4): 3 high findings, all one chain `prisma` (CLI) → `@prisma/config` → `effect` ReDoS (Prisma tooling, not request-handling code; the Phase 4 packages add none). The only offered fix downgrades Prisma to 6.12 (breaking), so it is left until a Prisma upgrade is planned.
- httpOnly-cookie JWT (pending owner approval). COD only. Single store.

## Required configuration
backend/.env: `DATABASE_URL` (pooled), `DIRECT_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET=product-images`, `COOKIE_SAME_SITE` (optional, default lax), `FRONTEND_URL`, `PORT=4000`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`.
frontend/.env.local: `NEXT_PUBLIC_API_URL=http://localhost:4000/api`.

## Testing status
Phase 1 — backend: build, lint, unit test (1), e2e test (1) pass. Frontend: tsc, eslint, production build pass. Both servers started and responded. Phase 2: tsc, eslint and production build pass; manually viewed home, listing (filter+sort) and detail pages on desktop and mobile in the browser pane, no console errors. No automated component tests yet.
Phase 4 — backend: `npm run build`, `npm run lint` (0 warnings), `npm test` (17 unit tests: AuthService, RolesGuard, env validation), `npm run test:e2e` (22 tests against the real dev DB: register, duplicate/case-insensitive email, role escalation 400, validation, login ok/generic 401, /me with/without/tampered cookie, Bearer ignored, deleted user 401, logout, 401/403/200 on a test-only admin route, 429 rate limits) all pass; e2e users are deleted afterwards (verified 0 left). Also verified with curl against the running server (cookie flags, CORS, Swagger). Frontend not touched.
