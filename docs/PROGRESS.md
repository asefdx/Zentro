# ZENTRO — Progress

**Current phase:** Phase 2 complete — awaiting approval for Phase 3.

## Completed
- Phase 0: inspected folder (empty), tools (Node v24.15.0, npm 11.12.1, Git 2.47.1), Supabase MCP (connected, 0 projects), wrote docs.

- Phase 1: frontend (Next.js 16, React 19, Tailwind 4, shadcn/ui, TanStack Query, RHF, Zod, Lucide) and backend (NestJS 12 ESM, config, Swagger, helmet, cookie-parser, class-validator, global /api prefix, CORS) set up. Both run: frontend :3000 (HTTP 200), backend :4000 (`/api/health` ok, `/api/docs` 200).
- Phase 2: frontend UI with mock data — Navbar, Logo, SearchBar, CategoryNavigation, Footer, ProductCard/Grid, PriceDisplay, RatingStars, CartButton, ProductFilters, Pagination, LoadingSkeleton, EmptyState, ErrorState, ConfirmationDialog; pages: Home, Products (search/filter/sort/pagination via URL), Product detail (gallery, related), Not Found, plus placeholder /cart and /login.

## Pending
- Phases 3–13 (see PROJECT_PLAN.md).

## Known issues / risks
- Phase 2 product images are stand-ins from picsum.photos (random photos, do not match products). Replace with real images in seed/Storage phases.
- Add-to-cart button is disabled and /cart, /login are placeholders until Phases 7 and 4/11.
- Product listing filters mock data in the browser; Phase 11 swaps it for API calls.
- Currency symbol ৳ falls back to a system font (Plus Jakarta Sans has no Bengali glyphs).
- `ErrorState` and `ConfirmationDialog` are built but not used by any page yet (used from Phase 7+).
- (Resolved) Project moved to E:\ZENTRO with its own git repo (git init done, no commits yet).
- No Supabase project exists yet — must be created (free tier is fine; creating one may incur cost on paid orgs → ask first).
- Node 24 is very new; verify NestJS/Next.js compatibility in Phase 1 (Node 22 LTS is the safer fallback).

## Technical decisions
- NestJS 12 is ESM-only: relative imports end in `.js`; tests use Vitest; lint uses oxlint (generated defaults, kept).
- Removed the generated `@nestjs/observe` telemetry module (not needed). `backend/CLAUDE.md`/`AGENTS.md` (generated) still mention it; ignore.
- `npm audit` on backend: 0 production vulnerabilities; remaining ones are in dev tooling (Nest CLI/mau).
- httpOnly-cookie JWT (pending owner approval). COD only. Single store.

## Required configuration
backend/.env: `DATABASE_URL` (pooled), `DIRECT_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET=product-images`, `FRONTEND_URL`, `PORT=4000`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`.
frontend/.env.local: `NEXT_PUBLIC_API_URL=http://localhost:4000/api`.

## Testing status
Phase 1 — backend: build, lint, unit test (1), e2e test (1) pass. Frontend: tsc, eslint, production build pass. Both servers started and responded. Phase 2: tsc, eslint and production build pass; manually viewed home, listing (filter+sort) and detail pages on desktop and mobile in the browser pane, no console errors. No automated component tests yet.
