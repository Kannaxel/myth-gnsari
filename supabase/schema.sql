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

-- Permintaan upload terikat pada ID akun Supabase; hanya admin yang dapat menyetujui.
create table if not exists public.uploaders (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  approved    boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.uploaders enable row level security;
revoke all on public.uploaders from anon, authenticated;
grant select, insert, delete on public.uploaders to authenticated;
grant update on public.uploaders to authenticated;

drop policy if exists "uploaders_select_admin" on public.uploaders;
create policy "uploaders_select_admin" on public.uploaders
  for select to authenticated using (public.is_admin() or user_id = auth.uid());

drop policy if exists "uploaders_insert_admin" on public.uploaders;
drop policy if exists "uploaders_insert_request" on public.uploaders;
create policy "uploaders_insert_request" on public.uploaders
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and approved = false
    and lower(email) = lower(auth.jwt() ->> 'email')
  );

drop policy if exists "uploaders_delete_admin" on public.uploaders;
create policy "uploaders_delete_admin" on public.uploaders
  for delete to authenticated using (public.is_admin());

drop policy if exists "uploaders_update_admin" on public.uploaders;
create policy "uploaders_update_admin" on public.uploaders
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.is_uploader()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or exists (
    select 1
    from public.uploaders u
    where u.user_id = auth.uid() and u.approved
  );
$$;
revoke all on function public.is_uploader() from public;
grant execute on function public.is_uploader() to authenticated;

-- =====================================================================
-- 1) ALBUM & GALERI (foto upload pengunjung)
-- =====================================================================
create table if not exists public.albums (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 1 and 60),
  created_at  timestamptz not null default now()
);
alter table public.albums enable row level security;

grant select on public.albums to anon, authenticated;
revoke insert on public.albums from anon;
grant insert on public.albums to authenticated;
grant update, delete on public.albums to authenticated;

drop policy if exists "albums_select_public" on public.albums;
create policy "albums_select_public" on public.albums for select using (true);

drop policy if exists "albums_insert_public" on public.albums;
drop policy if exists "albums_insert_uploader" on public.albums;
create policy "albums_insert_uploader" on public.albums
  for insert to authenticated with check (public.is_uploader());

drop policy if exists "albums_update_admin" on public.albums;
create policy "albums_update_admin" on public.albums
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "albums_delete_admin" on public.albums;
create policy "albums_delete_admin" on public.albums
  for delete to authenticated using (public.is_admin());

create table if not exists public.photos (
  id          uuid primary key default gen_random_uuid(),
  caption     text not null default '' check (char_length(caption) <= 60),
  album_id    uuid references public.albums(id) on delete set null,
  path        text not null unique,
  url         text not null,
  width       int,
  height      int,
  size_bytes  int,
  created_at  timestamptz not null default now()
);
alter table public.photos
  add column if not exists album_id uuid references public.albums(id) on delete set null;
alter table public.photos enable row level security;

grant select on public.photos to anon, authenticated;
revoke insert on public.photos from anon;
grant insert on public.photos to authenticated;
grant delete on public.photos to authenticated;
grant update on public.photos to authenticated;

drop policy if exists "photos_select_public" on public.photos;
create policy "photos_select_public" on public.photos for select using (true);

drop policy if exists "photos_insert_public" on public.photos;
drop policy if exists "photos_insert_uploader" on public.photos;
create policy "photos_insert_uploader" on public.photos
  for insert to authenticated with check (public.is_uploader());

drop policy if exists "photos_delete_admin" on public.photos;
create policy "photos_delete_admin" on public.photos
  for delete to authenticated using (public.is_admin());

drop policy if exists "photos_update_admin" on public.photos;
create policy "photos_update_admin" on public.photos
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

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
drop policy if exists "gallery_upload_approved" on storage.objects;
create policy "gallery_upload_approved" on storage.objects
  for insert to authenticated with check (bucket_id = 'gallery' and public.is_uploader());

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
