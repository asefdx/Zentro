-- Creates the public product image bucket. Run once per Supabase project
-- (SQL editor or MCP). Safe to re-run.
--
-- The bucket is PUBLIC for reading (shoppers load images by URL), but no INSERT /
-- UPDATE / DELETE policies exist on storage.objects, so only the backend (service-role
-- key, which bypasses RLS) can upload or delete. Never expose that key to the frontend.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
