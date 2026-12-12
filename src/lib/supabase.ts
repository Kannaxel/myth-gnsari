import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const BUCKET = 'gallery'; // upload pengunjung
export const SITE_BUCKET = 'site'; // sorotan & foto member (khusus admin)

let client: SupabaseClient | null = null;

/** Mengembalikan null jika env Supabase belum diisi, sehingga situs tetap jalan tanpa fitur upload. */
export function getSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Boleh diisi dengan kunci publishable (sb_publishable_...) maupun anon lama.
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (!client) client = createClient(url, key);
  return client;
}
