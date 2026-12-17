# ZENTRO — API Documentation

Base URL: `http://localhost:4000/api`. Swagger UI: `/api/docs` (added in Phase 1/4).

## Implemented
- `GET /api/health` — returns `{ status: "ok", service: "zentro-backend" }`

Only implemented endpoints are listed here.

## Planned (see master prompt §17)
Auth: register, login, logout, me · Products: list, by id, by slug · Categories: list · Cart: CRUD · Orders: create, my-orders, by id · Admin: dashboard, products CRUD, orders, order status, customers, categories CRUD, upload.

Response format (planned): success `{ data, meta? }`; error `{ statusCode, message, error }`.
