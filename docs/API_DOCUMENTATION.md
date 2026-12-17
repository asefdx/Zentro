# ZENTRO — API Documentation

Base URL: `http://localhost:4000/api`. Swagger UI: `/api/docs` (added in Phase 1/4).

## Implemented
- `GET /api/health` — returns `{ status: "ok", service: "zentro-backend" }`
- `GET /api/health/db` — database connectivity check.

### Authentication (Phase 4)
The JWT lives in an **httpOnly cookie** named `zentro_token` (set by the backend, never readable by frontend JavaScript; `Secure` in production). Browser clients must send requests with `credentials: "include"` (axios: `withCredentials: true`). An `Authorization: Bearer` header is **not** accepted. Success bodies look like `{ "data": ... }`.

| Method & path | Auth | Body | Success | Errors |
|---|---|---|---|---|
| `POST /api/auth/register` | none | `{ name, email, password, phone? }` | 201 `{ data: user }` + sets cookie | 400 validation (also if `role` or any unknown field is sent), 409 email exists, 429 |
| `POST /api/auth/login` | none | `{ email, password }` | 200 `{ data: user }` + sets cookie | 400, 401 `Invalid email or password` (same message for unknown email and wrong password), 429 |
| `POST /api/auth/logout` | none | — | 200 `{ data: { message } }` + clears cookie | — |
| `GET /api/auth/me` | cookie | — | 200 `{ data: user }` | 401 |

- `user` = `{ id, name, email, phone, role, createdAt }`. The password hash is never returned.
- Validation: `name` 2–100 chars; `email` valid (stored lower-case); `password` 8–72 chars; `phone` optional Bangladeshi mobile (`01XXXXXXXXX`, optional `+88`).
- Role is always `CUSTOMER` on registration. Admin accounts exist only via the dev seed.
- Rate limits (per IP): register 5/min, login 10/min, everything else 100/min. Exceeded → `429`.
- Protecting a future route: `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles('ADMIN')` → no/invalid cookie `401`, wrong role `403`.
- Swagger documents these under the **Auth** tag with cookie auth (`/api/docs`).

Only implemented endpoints are listed here.

## Planned (see master prompt §17)
Products: list, by id, by slug · Categories: list · Cart: CRUD · Orders: create, my-orders, by id · Admin: dashboard, products CRUD, orders, order status, customers, categories CRUD, upload.

Response format (planned): success `{ data, meta? }`; error `{ statusCode, message, error }`.
