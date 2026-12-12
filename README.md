# MYTH_GNSARI (Next.js + Supabase)

Situs Muaythai Gunungsari (Next.js App Router, TypeScript) dengan:
- upload foto pengunjung ke galeri, dikompres otomatis di browser;
- **panel admin di `/admin`** untuk mengatur Momen Sorotan, mengganti foto member, dan menghapus foto galeri.

## Struktur

```
src/
  app/            layout.tsx, page.tsx, globals.css, admin/ (halaman /admin)
  components/     Header, Slideshow, Gallery, UploadPanel, MemberGrid, SafeImg
  components/admin/  AdminApp (login), HighlightsManager, MembersManager, GalleryManager
  lib/            data.ts, supabase.ts, compress.ts, admin.ts
public/           LOGO/ MEMBER/ GALER/ MOMENT/   <- taruh foto bawaan di sini
supabase/schema.sql
```

## Setup (sekali saja)

1. Salin folder foto bawaan ke `public/`: `LOGO/`, `MEMBER/`, `GALER/`, `MOMENT/`.
2. Supabase -> **SQL Editor** -> jalankan seluruh isi `supabase/schema.sql`.
   (Aman dijalankan ulang, jadi kalau sebelumnya sudah pernah, jalankan lagi.)
3. Salin `.env.example` menjadi `.env.local`, isi URL dan kunci publishable.
4. `npm install` lalu `npm run dev`.

## Membuat akun admin

1. Supabase -> **Authentication -> Users -> Add user -> Create new user**.
   Isi email + password, dan centang **Auto Confirm User**.
2. Jadikan akun itu admin: di **SQL Editor** jalankan (ganti emailnya):
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'email-admin@contoh.com'
   on conflict do nothing;
   ```
3. Buka `http://localhost:3000/admin` dan masuk.
4. Disarankan: matikan pendaftaran publik di pengaturan Authentication
   (opsi "Allow new users to sign up"), karena akun baru memang tidak punya akses admin.

Keamanan admin dijaga di database (Row Level Security lewat fungsi `is_admin()`), bukan hanya
di tampilan. Pengunjung yang membuka `/admin` atau memanggil API langsung tetap tidak bisa
mengubah sorotan, foto member, maupun menghapus foto.

## Fitur admin

- **Momen Sorotan**: tambah foto, edit keterangan, ubah urutan, hapus. Kalau database masih
  kosong, situs memakai 5 foto bawaan; tombol "Salin foto bawaan" memindahkannya ke database
  supaya bisa diatur.
- **Foto Member**: ganti foto tiap anggota, atau Reset ke foto bawaan di `public/MEMBER/`.
- **Galeri**: hapus foto yang diunggah pengunjung (file di Storage ikut terhapus).

## Menghemat Storage

Kompresi memakai Canvas di browser (WebP, fallback JPEG). Upload pengunjung: Hemat (1280 px,
~200 KB, bawaan) atau Seimbang (1600 px, ~350 KB). Sorotan ~350 KB, foto member ~150 KB.
Kedua bucket dibatasi 1 MB per file dan hanya menerima gambar.

## Deploy

Tambahkan dua environment variable yang sama di Netlify/Vercel lalu deploy ulang.
