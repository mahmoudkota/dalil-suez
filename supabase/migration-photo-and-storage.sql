-- Adds the optional listing photo used by the owner submission form.
-- Idempotent: safe to run more than once.

alter table public.businesses add column if not exists photo_url text;

-- Public bucket for owner-uploaded listing photos. Uploads are capped at 3 MB and images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 3145728,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 3145728,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists listing_photos_public_upload on storage.objects;
create policy listing_photos_public_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'listing-photos');

drop policy if exists listing_photos_public_read on storage.objects;
create policy listing_photos_public_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'listing-photos');
