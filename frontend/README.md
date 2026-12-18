# ZENTRO frontend

Next.js 16 (App Router) + TypeScript + Tailwind 4 + shadcn/ui. It talks to the backend only through the REST API (`src/lib/api`); it never touches the database.

```powershell
copy .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:4000/api
npm ci
npm run dev                    # http://localhost:3000 (start the backend first)
```

| Script | Purpose |
|--------|---------|
| `npm run dev` | development server |
| `npm run build` / `npm run start` | production build and server. `NEXT_PUBLIC_API_URL` is baked in at **build** time |
| `npm run lint` | ESLint |
| `npm test` | unit tests (Node's built-in runner, `tests/`): safe redirect, money formatting, address rules |
| `npm run images:fetch` | old demo script (Pexels); no longer used by the app |

Layout: `src/app` routes (shop, `/cart`, `/checkout`, `/account`, `/orders`, `/admin/*`), `src/components` by area, `src/lib/api` API client and TanStack Query hooks. Login is an httpOnly cookie set by the backend; the frontend cannot read it, it asks `GET /auth/me`.

Security headers are set in `next.config.ts`. See `../README.md` and `../docs/DEPLOYMENT.md`.
