import type { SupabaseClient } from '@supabase/supabase-js';
import type { Compressed } from './compress';

/** Terjemahkan error teknis Supabase menjadi pesan yang jelas. */
export function friendlyError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('row-level security') || m.includes('permission denied') || m.includes('not authorized')) {
    return 'Akses ditolak. Pastikan akun ini sudah dimasukkan ke tabel admins dan schema.sql terbaru sudah dijalankan.';
  }
  if (m.includes('relation') && m.includes('does not exist')) {
    return 'Tabel belum ada. Jalankan schema.sql terbaru di Supabase SQL Editor.';
  }
  if (m.includes('bucket not found')) {
    return 'Bucket Storage belum ada. Jalankan schema.sql terbaru di Supabase SQL Editor.';
  }
  return message;
}

export async function uploadBlob(supabase: SupabaseClient, bucket: string, folder: string, c: Compressed) {
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${c.ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, c.blob, {
    contentType: c.type,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw new Error(friendlyError(error.message));
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return { path, url: data.publicUrl };
}

export async function removeFile(supabase: SupabaseClient, bucket: string, path?: string | null) {
  if (!path) return;
  await supabase.storage.from(bucket).remove([path]);
}

/** Hapus baris dan pastikan benar-benar ada yang terhapus (RLS menolak tanpa error). */
export async function deleteRow(supabase: SupabaseClient, table: string, column: string, value: string) {
  const { data, error } = await supabase.from(table).delete().eq(column, value).select(column);
  if (error) throw new Error(friendlyError(error.message));
  if (!data || data.length === 0) {
    throw new Error('Tidak ada data yang terhapus. Cek apakah akun ini terdaftar sebagai admin.');
  }
}

/** Ubah baris dan pastikan benar-benar ada yang berubah. */
export async function updateRow(
  supabase: SupabaseClient,
  table: string,
  column: string,
  value: string,
  patch: Record<string, unknown>,
) {
  const { data, error } = await supabase.from(table).update(patch).eq(column, value).select(column);
  if (error) throw new Error(friendlyError(error.message));
  if (!data || data.length === 0) {
    throw new Error('Tidak ada data yang berubah. Cek apakah akun ini terdaftar sebagai admin.');
  }
}
