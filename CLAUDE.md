# ZENTRO — Claude Code Project Guide

Single-store e-commerce MVP for Bangladesh (currency BDT ৳). Roles: CUSTOMER, ADMIN.

## Working agreement
- Owner is a beginner. Explain important decisions in simple Bangla; code, comments, docs in English.
- Work phase by phase (see docs/PROJECT_PLAN.md). Never build everything at once.
- Before each phase: read this file + docs/PROGRESS.md, inspect existing code, state a short plan.
- After each phase: typecheck, lint, tests, build; fix errors; update docs and docs/PROGRESS.md.
- Never claim something works unless it was actually run.
- Ask before: deleting data, destructive migrations, architecture changes, paid services, deploying.

## Stack
- frontend/: Next.js (App Router), TypeScript, Tailwind, shadcn/ui, Lucide, TanStack Query, React Hook Form, Zod — http://localhost:3000
- backend/: NestJS, TypeScript, Prisma, Passport JWT, class-validator, Swagger — http://localhost:4000, prefix /api
- DB: Supabase PostgreSQL. Images: Supabase Storage bucket `product-images`.

## Architecture rules
1. Frontend talks to backend only via REST. Never to the DB.
2. All business logic lives in NestJS. Prices/totals/stock are always computed server-side.
3. Money uses Prisma Decimal, never floats.
4. Service-role key and secrets never reach the frontend or Git.
5. Every admin endpoint is guarded by JwtAuthGuard + RolesGuard(ADMIN).
6. Checkout runs in a Prisma transaction.

## Conventions
- Modular NestJS (one module per domain). DTOs validated with class-validator.
- Frontend: reusable components in components/, API calls in lib/api, hooks per domain.
- Design: white background, orange primary, charcoal text, rounded cards, consistent spacing.
- Do not add dependencies without a reason. Check official docs (Context7) for current APIs.
