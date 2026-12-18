# ZENTRO backend

NestJS 12 (ESM: relative imports end in `.js`) REST API with Prisma 7 on Supabase PostgreSQL. Global prefix `/api`; responses look like `{ data, meta? }`; money is a decimal string.

```powershell
copy .env.example .env     # fill it in; JWT_SECRET must be a long random value you generate
npm ci
npx prisma migrate deploy  # create the tables (uses DIRECT_URL)
npm run db:seed            # development demo data only
npm run start:dev          # http://localhost:4000/api , docs at /api/docs
```

| Script | Purpose |
|--------|---------|
| `npm run start:dev` / `start:prod` | watch mode / run the built app (`node dist/main`) |
| `npm run build` | compile to `dist/` |
| `npm run lint` | oxlint (type-aware) over `src`, `test`, `scripts` |
| `npm test` | unit tests (`src/**/*.spec.ts`, no database) |
| `npm run test:e2e` | end-to-end tests in `test/` against the **real database in `DATABASE_URL`**. Development database only |
| `npm run prisma:migrate` | create a new migration (development) |
| `npm run prisma:deploy` | apply existing migrations (also what production uses) |
| `npm run db:seed` | demo categories/products and an optional dev admin; refuses to run when `NODE_ENV=production` |
| `npm run admin:create` | create (or promote) an admin account, also in production. See `../docs/DEPLOYMENT.md` |

Modules in `src/`: `auth`, `users`, `categories`, `products`, `cart`, `orders`, `addresses`, `admin`, `storage` (Supabase Storage), `prisma`, `common`, `config`. Admin routes always use `JwtAuthGuard` + `RolesGuard` + `@Roles('ADMIN')`; a test fails if a route is public by accident.

`supabase/` holds SQL for a new Supabase project: `storage-setup.sql` (image bucket) and `data-api-lockdown.sql` (closes the public Data API). Environment variables are explained in `.env.example` and `../docs/DEPLOYMENT.md`.
