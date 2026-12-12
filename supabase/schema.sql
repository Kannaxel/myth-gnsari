-- Jalankan seluruh isi file ini di Supabase: SQL Editor -> New query -> Run
-- Aman dijalankan berulang kali (sudah pernah menjalankan versi lama? jalankan lagi saja).

-- =====================================================================
-- 0) ADMIN: daftar akun yang boleh mengelola situs
-- =====================================================================
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;   -- tidak bisa dibaca/ditulis dari browser

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- =====================================================================
-- 1) GALERI (foto upload pengunjung)
-- =====================================================================
create table if not exists public.photos (
  id          uuid primary key default gen_random_uuid(),
  caption     text not null default '' check (char_length(caption) <= 60),
  path        text not null unique,
  url         text not null,
  width       int,
  height      int,
  size_bytes  int,
  created_at  timestamptz not null default now()
);
alter table public.photos enable row level security;

grant select, insert on public.photos to anon, authenticated;
grant delete on public.photos to authenticated;

drop policy if exists "photos_select_public" on public.photos;
create policy "photos_select_public" on public.photos for select using (true);

drop policy if exists "photos_insert_public" on public.photos;
create policy "photos_insert_public" on public.photos for insert with check (true);

drop policy if exists "photos_delete_admin" on public.photos;
create policy "photos_delete_admin" on public.photos
  for delete to authenticated using (public.is_admin());

-- =====================================================================
-- 2) MOMEN SOROTAN (slideshow) - hanya admin yang bisa mengubah
-- =====================================================================
create table if not exists public.highlights (
  id          uuid primary key default gen_random_uuid(),
  caption     text not null default '' check (char_length(caption) <= 80),
  url         text not null,
  path        text,                       -- null = foto bawaan di folder public/
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now()
);
alter table public.highlights enable row level security;

grant select on public.highlights to anon, authenticated;
grant insert, update, delete on public.highlights to authenticated;

drop policy if exists "highlights_select_public" on public.highlights;
create policy "highlights_select_public" on public.highlights for select using (true);

drop policy if exists "highlights_insert_admin" on public.highlights;
create policy "highlights_insert_admin" on public.highlights
  for insert to authenticated with check (public.is_admin());

drop policy if exists "highlights_update_admin" on public.highlights;
create policy "highlights_update_admin" on public.highlights
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "highlights_delete_admin" on public.highlights;
create policy "highlights_delete_admin" on public.highlights
  for delete to authenticated using (public.is_admin());

-- =====================================================================
-- 3) FOTO MEMBER (pengganti foto bawaan) - hanya admin yang bisa mengubah
-- =====================================================================
create table if not exists public.member_photos (
  member_key  text primary key,           -- nama file bawaan, mis. 'Gemma.jpg'
  url         text not null,
  path        text not null,
  updated_at  timestamptz not null default now()
);
alter table public.member_photos enable row level security;

grant select on public.member_photos to anon, authenticated;
grant insert, update, delete on public.member_photos to authenticated;

drop policy if exists "member_photos_select_public" on public.member_photos;
create policy "member_photos_select_public" on public.member_photos for select using (true);

drop policy if exists "member_photos_insert_admin" on public.member_photos;
create policy "member_photos_insert_admin" on public.member_photos
  for insert to authenticated with check (public.is_admin());

drop policy if exists "member_photos_update_admin" on public.member_photos;
create policy "member_photos_update_admin" on public.member_photos
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "member_photos_delete_admin" on public.member_photos;
create policy "member_photos_delete_admin" on public.member_photos
  for delete to authenticated using (public.is_admin());

-- =====================================================================
-- 4) STORAGE
-- =====================================================================
-- Bucket "gallery": upload pengunjung. Batas 1 MB per file, hanya gambar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gallery', 'gallery', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "gallery_read" on storage.objects;
create policy "gallery_read" on storage.objects
  for select using (bucket_id = 'gallery');

drop policy if exists "gallery_upload" on storage.objects;
create policy "gallery_upload" on storage.objects
  for insert with check (bucket_id = 'gallery');

drop policy if exists "gallery_admin_delete" on storage.objects;
create policy "gallery_admin_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'gallery' and public.is_admin());

-- Bucket "site": foto sorotan & foto member. Hanya admin yang boleh menulis.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site', 'site', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "site_read" on storage.objects;
create policy "site_read" on storage.objects
  for select using (bucket_id = 'site');

drop policy if exists "site_admin_insert" on storage.objects;
create policy "site_admin_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'site' and public.is_admin());

drop policy if exists "site_admin_update" on storage.objects;
create policy "site_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'site' and public.is_admin())
  with check (bucket_id = 'site' and public.is_admin());

drop policy if exists "site_admin_delete" on storage.objects;
create policy "site_admin_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'site' and public.is_admin());

-- =====================================================================
-- 5) JADIKAN AKUN ANDA ADMIN (jalankan SETELAH membuat user di Authentication -> Users)
--    Ganti emailnya, lalu hapus tanda "--" di depan baris di bawah ini.
-- =====================================================================
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'email-admin@contoh.com'
-- on conflict do nothing;
