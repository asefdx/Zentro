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

### Categories and products (Phase 5)
Lists return `{ data: [...], meta: { page, limit, total, totalPages } }`; single items `{ data: {...} }`. **Money fields (`price`, `compareAtPrice`) are decimal strings** such as `"1150"` (never floats); convert for display only. Every product includes `category { id, name, slug }` and `images[]` ordered by `sortOrder` (empty until Phase 6).

**Public (no login)**

| Method & path | Notes |
|---|---|
| `GET /api/categories` | All categories sorted by name, each with `_count.products` (active products only). |
| `GET /api/products` | Active products only. Query (all optional): `page` (default 1), `limit` (1–50, default 12), `q` (searches name + description, case-insensitive, `%`/`_` matched literally), `category` (slug), `minPrice`, `maxPrice`, `sort` = `newest` (default) \| `price-asc` \| `price-desc` \| `name`. Unknown params, bad values, or `minPrice > maxPrice` → 400. |
| `GET /api/products/slug/:slug` | One active product; 404 if missing or inactive. |
| `GET /api/products/:id` | Same by UUID; 400 if the id is not a UUID. |

Stock availability is exposed as `stock` on each product. Server-side code (cart/checkout) uses `ProductsService.assertAvailable(productId, quantity)`.

**Admin (cookie + role ADMIN; anonymous → 401, customer → 403)**

| Method & path | Body / notes |
|---|---|
| `GET /api/admin/products` | Same filters as the public list plus `isActive=true|false`; includes inactive products. |
| `GET /api/admin/products/:id` | Any product, including inactive. |
| `POST /api/admin/products` | `{ name, description, price, compareAtPrice?, stock, categoryId, isActive? }`. Slug is generated from the name (`-2`, `-3` on clashes). `compareAtPrice` must be higher than `price`; price max 2 decimals; `stock` integer ≥ 0. Client-supplied `slug` or unknown fields → 400. |
| `PATCH /api/admin/products/:id` | Any subset of the create fields (use `stock` to update inventory). The final price/compareAtPrice pair is re-validated. Slug never changes on rename. |
| `DELETE /api/admin/products/:id` | Never-ordered product → deleted (`{ deleted: true }`). Product in past orders → deactivated instead (`{ deactivated: true }`) so order history stays intact. |
| `POST /api/admin/categories` | `{ name, description? }`; slug generated; duplicate name (case-insensitive) → 409. |
| `PATCH /api/admin/categories/:id` | `{ name?, description? }`; slug stays stable. |
| `DELETE /api/admin/categories/:id` | 204; 409 while the category still has products. |

### Product images (Phase 6)
Images live in the public Supabase Storage bucket `product-images`; the database stores each image's public URL in `ProductImage`. Only the backend (service-role key) can write to the bucket. The master prompt suggested a generic `POST /api/admin/upload`; uploads are product-scoped instead, so every file is tied to a product, validated and ordered in one step. All routes need cookie + role ADMIN (anonymous 401, customer 403; the role check happens before the file body is read).

| Method & path | Notes |
|---|---|
| `POST /api/admin/products/:productId/images` | `multipart/form-data`, one file in the field `file`. JPEG, PNG or WebP only; max 5 MB (413 above); max 8 images per product (409). The image is added last (`sortOrder` = next number). Returns 201 `{ data: { id, url, productId, sortOrder } }`. 400 for wrong type, extension mismatch, content that is not the declared type, empty file, no file, more than one file. 404 unknown product. 503 if storage is not configured. |
| `PATCH /api/admin/products/:productId/images/order` | `{ imageIds: [uuid, ...] }` listing **every** image of the product exactly once; first = main image. Returns the images in the new order. 400 otherwise. |
| `DELETE /api/admin/products/:productId/images/:imageId` | 204. Removes the database row and the stored file. 404 if the image does not belong to that product. |

- Stored path: `products/<productId>/<random-uuid>.<jpg|png|webp>`. The client's file name is never used.
- Public product endpoints return `images[]` sorted by `sortOrder`; each `url` can be used directly with `next/image` (host `*.supabase.co` is already allowed in `frontend/next.config.ts`).
- Deleting a never-ordered product also removes its stored files; a product that is only deactivated keeps its images.

### Cart (Phase 7)
All cart routes need a signed-in user (cookie); anonymous → 401. Every response returns the **whole updated cart** as `{ data: Cart }`:

```
Cart = { items: CartLine[], totalItems, subtotal, hasIssues }
CartLine = { id, productId, quantity, available, issue, unitPrice, lineTotal,
             product: { id, name, slug, stock, image, compareAtPrice } }
```
Money fields are strings with 2 decimals (`"1150.50"`), computed on the server from **current database prices** with exact decimal arithmetic; the client can never send a price. `subtotal` only counts lines with `available: true`. A line is unavailable (`issue` explains why) when its product was deactivated or has less stock than the cart quantity; `hasIssues` is then true.

| Method & path | Body | Notes |
|---|---|---|
| `GET /api/cart` | — | Empty cart → `items: []`, `subtotal: "0.00"`. |
| `POST /api/cart` | `{ productId, quantity? }` | `quantity` 1–99 (default 1). Adding a product already in the cart adds to its quantity (one line per product). 404 if the product does not exist or is inactive; 409 `Only N of X left in stock` when the resulting quantity exceeds stock. 400 for any other field (e.g. `price`, `userId`). |
| `PATCH /api/cart/:id` | `{ quantity }` | Replaces the quantity (1–99, ≤ stock). `:id` is the cart line id. |
| `DELETE /api/cart/:id` | — | Removes one line. |

A line that belongs to another user is reported as 404 (never 403), so ids cannot be probed. Stock is checked when adding/updating and checked again inside the checkout transaction (Phase 8): the cart is not a reservation.

### Customer account (Phase 9)
All routes need a signed-in user.

| Method & path | Body | Notes |
|---|---|---|
| `PATCH /api/users/me` | `{ name?, phone? }` | `phone: null` removes the number. **Only** name and phone: `email`, `role`, `password`, `id` are rejected with 400. Returns the user (never the password hash). |
| `PATCH /api/users/me/password` | `{ currentPassword, newPassword }` | New password 8–72 chars and different from the current one. A wrong current password is **400** (not 401, the person is signed in). 5/min. |
| `GET /api/addresses` | — | My saved addresses (`id, recipientName, phone, division, district, area, streetAddress`). |
| `POST /api/addresses` | same fields as the checkout address | Max **5** per customer (409 on the 6th). |
| `PATCH /api/addresses/:id` | any subset of the fields | Each sent field is validated like on create. |
| `DELETE /api/addresses/:id` | — | 204. |
| `POST /api/orders/:id/cancel` | — | Customer cancels **their own** order, only while `PENDING`. Stock is returned. 409 if the shop already confirmed it; 404 for someone else's order. |

Another customer's address or order is always 404 (never 403). Saved addresses are only a convenience for filling the checkout form; an order stores its own address snapshot.

### Orders & checkout (Phase 8)
All routes need a signed-in user. Money is a string with 2 decimals. Response: `{ data: Order }` (lists add `meta`).

```
Order = { id, orderNumber ("ZEN-20261217-7K3M9Q"), orderStatus, paymentMethod: "COD", paymentStatus,
          subtotal, shippingFee, total, shippingAddress, createdAt, updatedAt,
          items: [{ id, productId|null, productName, productPrice, quantity, subtotal }] }
```
Item name/price are **snapshots**: later renames or price changes never alter a placed order.

| Method & path | Notes |
|---|---|
| `GET /api/orders/quote?district=Dhaka` | Preview `{ itemCount, subtotal, shippingFee, total, hasIssues }` for the current cart. Changes nothing. Empty cart → all `0.00`. |
| `POST /api/orders` | Body `{ shippingAddress: { recipientName, phone, division, district, area, streetAddress }, paymentMethod: "COD", idempotencyKey: <uuid> }`. **201** with the new order; **200** with the *original* order if the same `idempotencyKey` is sent again. 400: empty cart, invalid address/phone/division, **any extra field** (e.g. `total`, `price`, `userId`, `orderStatus`). 409: a product is out of stock / inactive / just changed price (nothing is saved). Rate limit 10/min. |
| `GET /api/orders/my-orders?page&limit` | My orders, newest first (`limit` ≤ 50). |
| `GET /api/orders/:id` | One of my orders. Someone else's order → 404 (never 403). |

**Rules (all enforced on the server)**
- Shipping: ৳60 when `district` is Dhaka (case-insensitive), ৳120 elsewhere (`src/orders/shipping.ts`). Total = subtotal + shipping.
- Checkout runs in **one Prisma transaction**: re-reads the cart, re-checks stock/active/price, reduces stock with a conditional `UPDATE … WHERE stock >= qty`, creates the order and items, clears the cart. Any failure rolls everything back.
- COD orders start `PENDING` / `UNPAID`; they become `PAID` only when moved to `DELIVERED`.
- Status flow: `PENDING → CONFIRMED → PROCESSING → SHIPPED → DELIVERED`; `CANCELLED` is allowed from PENDING, CONFIRMED and PROCESSING (stock is returned). `DELIVERED`/`CANCELLED` are final. The transition logic is implemented and tested (`OrdersService.changeStatus`); the admin HTTP endpoints arrive in Phase 10.

Only implemented endpoints are listed here.

## Planned (see master prompt §17)
Admin: dashboard, orders, order status (uses `OrdersService.changeStatus`), customers.

Response format (planned): success `{ data, meta? }`; error `{ statusCode, message, error }`.
