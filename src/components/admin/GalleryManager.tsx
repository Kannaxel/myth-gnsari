'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { formatBytes } from '@/lib/compress';
import { deleteRow, friendlyError, removeFile } from '@/lib/admin';
import { BUCKET } from '@/lib/supabase';

type Row = { id: string; caption: string; url: string; path: string; size_bytes: number | null; created_at: string };

export default function GalleryManager({ supabase }: { supabase: SupabaseClient }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('photos')
      .select('id, caption, url, path, size_bytes, created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) {
      setMsg({ ok: false, text: friendlyError(error.message) });
      setRows([]);
      return;
    }
    setRows(data as Row[]);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(r: Row) {
    if (!window.confirm('Hapus foto ini dari galeri? Tindakan ini tidak bisa dibatalkan.')) return;
    setBusyId(r.id);
    setMsg(null);
    try {
      await deleteRow(supabase, 'photos', 'id', r.id);
      await removeFile(supabase, BUCKET, r.path);
      setRows((rs) => rs && rs.filter((x) => x.id !== r.id));
      setMsg({ ok: true, text: 'Foto dihapus dari galeri dan Storage.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Gagal menghapus.' });
    } finally {
      setBusyId(null);
    }
  }

  const total = rows?.reduce((a, r) => a + (r.size_bytes ?? 0), 0) ?? 0;

  return (
    <div>
      <p className="upload-hint">
        Foto yang diunggah pengunjung lewat bagian Galeri Lengkap. Hapus di sini kalau ada yang tidak pantas atau dobel.
        {rows && rows.length > 0 && (
          <>
            {' '}
            Total {rows.length} foto ({formatBytes(total)}).
          </>
        )}
      </p>

      {msg && (
        <p className={msg.ok ? 'upload-msg' : 'adm-error'} role="status">
          {msg.text}
        </p>
      )}

      {rows === null && <p className="upload-hint">Memuat…</p>}
      {rows && rows.length === 0 && <p className="upload-hint">Belum ada foto yang diunggah pengunjung.</p>}

      {rows && rows.length > 0 && (
        <ul className="adm-list">
          {rows.map((r) => (
            <li key={r.id} className="adm-row">
              <div className="adm-thumb">
                <img src={r.url} alt="" loading="lazy" />
              </div>
              <div className="adm-body">
                <strong className="adm-cap">{r.caption || '(tanpa keterangan)'}</strong>
                <small className="adm-sub">
                  {r.size_bytes ? formatBytes(r.size_bytes) + ' · ' : ''}
                  {new Date(r.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                </small>
              </div>
              <div className="adm-ctrl">
                <button type="button" className="adm-btn danger" disabled={busyId === r.id} onClick={() => remove(r)}>
                  {busyId === r.id ? 'Menghapus…' : 'Hapus'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
