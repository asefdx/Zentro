-- Phase 12: close the Supabase "Data API" (PostgREST) for the shop tables.
--
-- WHY: Supabase exposes every table in the `public` schema to anyone holding the project's
-- public "anon" key. ZENTRO never uses that API: the browser talks only to the NestJS backend,
-- and the backend connects straight to Postgres as the table owner (Prisma). So the Data API
-- should be able to read and write NOTHING.
--
-- APPLIED to the dev project on 2026-12-18 (owner approved). Run it once on every new project.
-- STATE BEFORE (checked 2026-12-18 with the Supabase advisor):
--   * the 8 shop tables: row level security ON, zero policies  -> already denied (good)
--   * public._prisma_migrations: row level security OFF        -> readable/writable by "anon" (ERROR)
--
-- WHAT THIS DOES (safe to re-run; changes no data and no table structure):
--   1. turns row level security on for the Prisma migrations table
--   2. removes the default table privileges of "anon" and "authenticated", so a table created
--      later by a migration is closed by default as well (belt and braces)
--
-- The backend is NOT affected: the owner role bypasses row level security and keeps its privileges.
-- After running it, re-run the Supabase security advisor; it should list no ERROR.
-- To undo step 2:  grant all on all tables in schema public to anon, authenticated;

alter table public._prisma_migrations enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
