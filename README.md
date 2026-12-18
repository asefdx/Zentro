# ZENTRO

Single-store e-commerce MVP for Bangladesh (BDT ৳). Next.js frontend + NestJS REST API + Prisma + Supabase.
See `docs/` for the plan, database design, API and security notes, and `docs/PROGRESS.md` for current status.

## Structure
- `frontend/` — Next.js (App Router), Tailwind, shadcn/ui — http://localhost:3000
- `backend/` — NestJS 12 (ESM), Swagger — http://localhost:4000/api (docs at `/api/docs`)
- `docs/` — project documentation

## Run locally (Phase 1 state)
```
cd backend  && cp .env.example .env && npm install && npm run start:dev
cd frontend && cp .env.example .env.local && npm install && npm run dev
```
Health check: http://localhost:4000/api/health

## Checks
Backend: `npm run build`, `npm run lint`, `npm test`, `npm run test:e2e`  
Frontend: `npx tsc --noEmit`, `npm run lint`, `npm test` (Node's built-in test runner, no extra dependency), `npm run build`

Database, auth, Supabase and deployment instructions are added in later phases.
