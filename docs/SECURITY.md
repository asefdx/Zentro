# ZENTRO — Security Notes

## Planned controls
- bcrypt password hashing; JWT in httpOnly cookie; generic login errors.
- Global ValidationPipe (whitelist, forbidNonWhitelisted); role never accepted from client.
- JwtAuthGuard + RolesGuard on all admin routes; ownership checks on orders/cart/addresses.
- Rate limiting (@nestjs/throttler), stricter on auth.
- CORS restricted to frontend origin; helmet headers.
- Upload validation: MIME type, extension, size limit; admin only; service-role key backend only.
- Server-side price/stock calculation; transactional checkout; idempotency key.
- Secrets only in .env (git-ignored); `.env.example` has placeholders.

## Known limitations
To be filled after the Phase 12 security review. No claim of complete security is made.

## Environment note
The project lives in E:\ZENTRO with its own Git repository, separate from the user home folder.
