# ZENTRO — Project Plan

## Architecture
Next.js (3000) → REST /api → NestJS (4000) → Prisma → Supabase PostgreSQL. Product images in Supabase Storage (uploaded only through admin backend endpoints).

## Folder structure
```
E:\ZENTRO\ (project root)
  frontend/   src/app, src/components, src/lib/api, src/hooks
  backend/    src/{auth,users,products,categories,cart,orders,admin,upload,prisma,common}, prisma/{schema.prisma,seed.ts}
  docs/
  CLAUDE.md  README.md
```

## Token strategy (implemented in Phase 4, hardened in Phase 12)
Backend issues a JWT and sets it as an **httpOnly, Secure, SameSite cookie**; frontend never reads the token with JavaScript (protects against XSS theft). CORS allows only the frontend origin with credentials. Logout clears the cookie. Because frontend (Vercel) and backend (Render) are on different domains in production, SameSite=None+Secure is needed (browser support is weaker, see `docs/DEPLOYMENT.md` section 2); a browser-origin check on data-changing requests is the CSRF defence (see `docs/SECURITY.md`).

## Phases
| # | Phase | Effort |
|---|-------|--------|
| 0 | Inspection, planning, docs | done |
| 1 | Project setup (both apps run) | 0.5 day |
| 2 | Frontend UI with mock data | 3–4 days |
| 3 | Supabase + Prisma + seed | 1–2 days |
| 4 | Authentication | 2 days |
| 5 | Product & category APIs | 2 days |
| 6 | Supabase Storage | 1 day |
| 7 | Cart | 1.5 days |
| 8 | Checkout & orders | 2 days |
| 9 | Customer dashboard | 1.5 days |
| 10 | Admin dashboard | 3 days |
| 11 | Frontend integration | 2–3 days |
| 12 | Testing & security | 2 days |
| 13 | Final docs & deploy prep | 1 day |

Total ≈ 23–27 working days of focused work (much less wall-clock time with Claude Code doing most coding).

**Status:** phases 0-13 are done (see `docs/PROGRESS.md`). Nothing is deployed yet.

## Technical challenges
- Cross-domain cookie auth (Vercel ↔ Render).
- Race conditions on stock during checkout (use transaction + conditional stock decrement).
- Duplicate order submission (idempotency key / disabled button + server check).
- Order status transition rules.
- Realistic product images without broken URLs (use stable image hosting or upload seed images to Storage).
- Prisma + Supabase connection pooling (pooled URL for app, direct URL for migrations).
