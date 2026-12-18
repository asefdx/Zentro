# ZENTRO — Database Design

Enums: `Role {CUSTOMER, ADMIN}`, `PaymentMethod {COD}`, `PaymentStatus {UNPAID, PAID}`, `OrderStatus {PENDING, CONFIRMED, PROCESSING, SHIPPED, DELIVERED, CANCELLED}`.

| Model | Key fields | Notes |
|-------|-----------|-------|
| User | id (uuid), name, email (unique), password (bcrypt hash), phone?, role (default CUSTOMER), tokenVersion (default 0), createdAt, updatedAt | role never set from client; `tokenVersion` is raised on password change and ends older login tokens |
| Category | id, name (unique), slug (unique), description?, timestamps | delete blocked if products exist (Restrict) |
| Product | id, name, slug (unique), description, price Decimal(10,2), compareAtPrice Decimal?, stock Int (>=0), categoryId, isActive, timestamps | indexes: categoryId, isActive, price |
| ProductImage | id, url, productId, sortOrder | Cascade on product delete |
| CartItem | id, userId, productId, quantity (>=1) | unique(userId, productId); Cascade |
| Address | id, userId, recipientName, phone, division, district, area, streetAddress | Cascade on user delete |
| Order | id, userId, orderNumber (unique), subtotal, shippingFee, total (Decimal), paymentMethod, paymentStatus, orderStatus, shippingAddressSnapshot (Json), timestamps, idempotencyKey? (unique per user) | index userId, orderStatus, createdAt. User relation Restrict (keep history) |
| OrderItem | id, orderId, productId?, productName, productPrice, quantity, subtotal | price snapshot; Cascade with order |

Rules: Decimal for all money; CHECK-style validation in services (quantity ≥ 1, stock ≥ 0); checkout in `prisma.$transaction`; stock decrement uses conditional update (`stock >= qty`).

Allowed status transitions: PENDING→CONFIRMED|CANCELLED; CONFIRMED→PROCESSING|CANCELLED; PROCESSING→SHIPPED|CANCELLED; SHIPPED→DELIVERED; DELIVERED/CANCELLED final. Cancelling restores stock.

Added field beyond spec: `Order.idempotencyKey` (to prevent duplicate submissions) — clear requirement.

Seed: 8 categories, 30+ BDT products, images, dev-only admin from env vars (`SEED_ADMIN_EMAIL/PASSWORD`), refused when NODE_ENV=production.

## Implemented (Phase 3)
Schema in `backend/prisma/schema.prisma`; migration `prisma/migrations/20261217161346_init` also adds CHECK constraints (Product.stock >= 0, Product.price >= 0, CartItem/OrderItem.quantity >= 1) and enables Row Level Security (no policies) on every table. Commands: `npm run prisma:migrate`, `npm run db:seed`.

## Migrations (all applied to the development database)
1. `20261217161346_init` — all tables, enums, CHECK constraints, row level security.
2. `20261218130000_add_user_token_version` — `User.tokenVersion`.

Production: `npx prisma migrate deploy` only (see `docs/DEPLOYMENT.md`). Row level security is also on for `_prisma_migrations` since Phase 12 (`backend/supabase/data-api-lockdown.sql`).
