<div align="center">

# ZENTRO

**A full-stack e-commerce store for Bangladesh** — product catalogue, cart, Cash-on-Delivery checkout, customer accounts and an admin dashboard.

[**Live demo**](https://zentro-sooty.vercel.app) · [API health](https://zentro-opk1.onrender.com/api/health) · [Documentation](docs/)

![Next.js](https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs) ![NestJS](https://img.shields.io/badge/NestJS_12-E0234E?logo=nestjs&logoColor=fff) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=fff) ![Prisma](https://img.shields.io/badge/Prisma_7-2D3748?logo=prisma) ![PostgreSQL](https://img.shields.io/badge/Supabase_Postgres-3ECF8E?logo=supabase&logoColor=fff) ![Tailwind](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=fff)

![ZENTRO home page](docs/screenshots/home.png)

</div>

> **Portfolio project.** ZENTRO is a demo store, not a real shop: the products and photos are sample data and no real orders are taken. The code, tests and security work are real.
> The API runs on a free Render plan that sleeps when idle, so the **first request can take 30–60 seconds**.

## What it does

**Shoppers**
- Browse and search products; filter by category and price; sort; paginate
- Product pages with image gallery, sale prices and live stock
- Server-side cart that survives login and refresh
- Checkout with delivery address, shipping fee by district (৳60 Dhaka / ৳120 elsewhere) and Cash on Delivery
- Account area: order history and cancellation, saved addresses, profile, password change

**Shop admin** (`/admin`, ADMIN role only)
- Dashboard: revenue (today / 7 / 30 days / all time), orders by status, low-stock list
- Orders: search, filter, and move through the status flow `PENDING → CONFIRMED → PROCESSING → SHIPPED → DELIVERED` (cancel returns stock)
- Products and categories: create, edit, deactivate, delete; upload, reorder and delete product photos
- Customers: list and order history

| Product listing | Product page | Mobile |
|---|---|---|
| ![Listing](docs/screenshots/products.png) | ![Product](docs/screenshots/product.png) | <img src="docs/screenshots/mobile.png" width="220" alt="Mobile home page"> |

## How it is built

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| F[Next.js app<br/>Vercel]
  B -->|REST + httpOnly cookie| A[NestJS API<br/>Render]
  A --> P[(Supabase PostgreSQL<br/>via Prisma)]
  A --> S[(Supabase Storage<br/>product-images)]
```

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod |
| Backend | NestJS 12, Passport JWT, class-validator, Swagger (dev), Helmet, rate limiting |
| Data | Prisma 7, PostgreSQL (Supabase), Supabase Storage for images |
| Quality | Vitest unit + end-to-end tests, oxlint, ESLint, strict TypeScript |
| Hosting | Vercel (frontend), Render (API), Supabase (database and files) |

## Engineering highlights

- **The server owns the numbers.** Prices, totals, shipping and stock are always computed in the API from the database, never trusted from the browser. Money is `Decimal`, never floating point.
- **Safe checkout.** Order creation is one database transaction. Stock is reduced with a conditional `UPDATE … WHERE stock >= qty` (and an unchanged-price check), so two buyers cannot take the last item. An idempotency key makes a double click return the same order. If any step fails, nothing is saved.
- **Order state machine.** Only valid status changes are accepted; `DELIVERED` and `CANCELLED` are final, and cancelling restores stock inside the same transaction.
- **Authentication.** Passwords hashed with bcrypt; JWT in an `httpOnly` cookie (not readable by JavaScript); the user's role is read from the database on every request, so a forged token cannot grant admin; changing the password invalidates old sessions (`tokenVersion`).
- **Authorization by default.** Every admin route sits behind `JwtAuthGuard` + `RolesGuard(ADMIN)`, and a test walks the whole route table to fail if any route is unprotected by accident.
- **Defence in depth.** Helmet and frontend security headers, strict CORS, cross-site write requests rejected (`Origin` check), rate limits on login and register, validated and whitelisted input on every endpoint, a startup check that refuses weak or missing secrets, no stack traces in errors, and Row Level Security on every Supabase table so the public Data API sees nothing.
- **Tested.** 173 unit tests and 290 end-to-end tests (real database, including concurrent-stock and security cases), plus frontend tests; `npm audit` reports 0 production vulnerabilities. See [`docs/SECURITY.md`](docs/SECURITY.md) for the review, what was found and fixed, and what is still open.

## Repository layout

| Path | Contents |
|---|---|
| [`frontend/`](frontend/) | Next.js website: `src/app` (routes), `src/components`, `src/lib/api` (typed API client and hooks) |
| [`backend/`](backend/) | NestJS API: one module per domain (`auth`, `products`, `cart`, `orders`, `admin`, …), `prisma/` schema and migrations, `test/` end-to-end tests, `scripts/create-admin.ts` |
| [`docs/`](docs/) | [Plan](docs/PROJECT_PLAN.md) · [Database](docs/DATABASE_DESIGN.md) · [API](docs/API_DOCUMENTATION.md) · [Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md) · [Progress log](docs/PROGRESS.md) · [Image credits](docs/IMAGE_SOURCES.md) |

## Run it locally

Requires **Node 24**, npm and a free Supabase project.

```bash
# 1. API
cd backend
cp .env.example .env          # fill in the values; comments inside explain each one
npm ci
npx prisma migrate deploy     # create the tables
npm run db:seed               # demo data: 8 categories, 32 products
npm run start:dev             # http://localhost:4000/api  (Swagger at /api/docs)

# 2. Website (second terminal)
cd frontend
cp .env.example .env.local
npm ci
npm run dev                   # http://localhost:3000
```

`JWT_SECRET` must be set by you (32+ random characters) or the API refuses to start:
`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

To create an admin account: set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters) and run `npm run admin:create` in `backend/`.

### Checks

| | `backend/` | `frontend/` |
|---|---|---|
| Types / lint | `npx tsc --noEmit` · `npm run lint` | `npx tsc --noEmit` · `npm run lint` |
| Unit tests | `npm test` | `npm test` |
| End-to-end | `npm run test:e2e` | — |
| Build | `npm run build` | `npm run build` |

> `npm run test:e2e` writes to the database in `DATABASE_URL`. Run it against a development database only, never production.

Deploying your own copy: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Known limitations

An honest list, also tracked in [`docs/PROGRESS.md`](docs/PROGRESS.md):
- Cash on Delivery only; no online payment gateway
- No password-reset or email verification, no order emails or SMS
- No admin audit log or two-factor login
- Rate limits are in memory (single API instance); no per-account lockout
- Product photos are generic stock images that show the kind of product, not the exact item
- Cross-site login (Vercel ↔ Render) is verified in Chrome; Safari is untested

## Author

Built by [asefdx](https://github.com/asefdx).
