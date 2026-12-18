# ZENTRO

Single-store e-commerce MVP for Bangladesh (prices in BDT ৳, Cash on Delivery). Customers browse, add to cart, check out and track orders; admins manage products, categories, orders and customers.

**Stack:** Next.js 16 (App Router, TypeScript, Tailwind, shadcn/ui, TanStack Query) · NestJS 12 REST API (Prisma 7, Passport JWT in an httpOnly cookie) · Supabase PostgreSQL + Storage.

## Structure
| Folder | What |
|--------|------|
| `frontend/` | the website, http://localhost:3000 |
| `backend/` | the REST API, http://localhost:4000/api (interactive docs at `/api/docs` outside production) |
| `docs/` | plan, database, API, security, deployment, progress |
| `CLAUDE.md` | working rules for the AI assistant that built this with the owner |

## Run it on your computer
Needs **Node 24** and npm, and a Supabase project (free tier is enough).

1. **Backend**
   ```powershell
   cd backend
   copy .env.example .env      # then fill in the values, see the comments inside
   npm ci
   npx prisma migrate deploy   # create the tables (uses DIRECT_URL)
   npm run db:seed             # demo data: 8 categories, 32 products (+ an admin if SEED_ADMIN_* are set)
   npm run start:dev
   ```
   You must set `JWT_SECRET` yourself (32+ random characters; the app refuses to start otherwise):
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

2. **Frontend** (second terminal)
   ```powershell
   cd frontend
   copy .env.example .env.local
   npm ci
   npm run dev
   ```
3. Open http://localhost:3000. Health check: http://localhost:4000/api/health (and `/api/health/db`).

Product photos come only from the admin area (`/admin/products/<id>`) and need `SUPABASE_SERVICE_ROLE_KEY` plus the bucket from `backend/supabase/storage-setup.sql`. Without photos every product shows a grey placeholder.

## Checks
| | Backend (`backend/`) | Frontend (`frontend/`) |
|--|--|--|
| Types | `npx tsc --noEmit` | `npx tsc --noEmit` |
| Lint | `npm run lint` | `npm run lint` |
| Unit tests | `npm test` | `npm test` |
| End-to-end | `npm run test:e2e` | none (checked by hand) |
| Build | `npm run build` | `npm run build` |

**`npm run test:e2e` talks to the real database in `DATABASE_URL` and creates and deletes rows there. Run it only against a development database, never production.**

## Going live
See `docs/DEPLOYMENT.md` (environment variables, database setup, first admin account with `npm run admin:create`, release checklist). Read `docs/SECURITY.md` for what is and is not protected.

## Documentation
- `docs/PROJECT_PLAN.md` — architecture and phases
- `docs/DATABASE_DESIGN.md` — tables and rules
- `docs/API_DOCUMENTATION.md` — every endpoint
- `docs/SECURITY.md` — protections, review results, known limitations
- `docs/DEPLOYMENT.md` — production guide
- `docs/PROGRESS.md` — what was done, what was tested, known issues
- `docs/IMAGE_SOURCES.md` — where product images come from

## Status
All 13 planned phases are written and checked locally. **Nothing is deployed and no real orders have been taken.** See `docs/PROGRESS.md` for the honest list of what was not tested.
