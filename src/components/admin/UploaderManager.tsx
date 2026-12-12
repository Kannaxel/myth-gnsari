'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { deleteRow, friendlyError, updateRow } from '@/lib/admin';

type Uploader = { user_id: string; email: string; approved: boolean; created_at: string };

export default function UploaderManager({ supabase }: { supabase: SupabaseClient }) {
  const [uploaders, setUploaders] = useState<Uploader[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('uploaders')
      .select('user_id, email, approved, created_at')
      .order('created_at', { ascending: false });
    if (error) {
      setMsg({ ok: false, text: friendlyError(error.message) });
      setUploaders([]);
      return;
    }
    setUploaders(data as Uploader[]);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  async function approve(uploader: Uploader) {
    setBusyId(uploader.user_id);
    setMsg(null);
    try {
      await updateRow(supabase, 'uploaders', 'user_id', uploader.user_id, { approved: true });
      setUploaders((current) =>
        current?.map((item) => item.user_id === uploader.user_id ? { ...item, approved: true } : item) ?? null,
      );
      setMsg({ ok: true, text: `Akun ${uploader.email} sekarang diizinkan mengunggah.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Gagal menyetujui akun.' });
    } finally {
      setBusyId(null);
    }
  }

  async function revoke(uploader: Uploader) {
    const action = uploader.approved ? 'Cabut izin upload' : 'Hapus permintaan akses';
    if (!window.confirm(`${action} untuk ${uploader.email}?`)) return;
    setBusyId(uploader.user_id);
    setMsg(null);
    try {
      await deleteRow(supabase, 'uploaders', 'user_id', uploader.user_id);
      setUploaders((current) => current?.filter((item) => item.user_id !== uploader.user_id) ?? null);
      setMsg({ ok: true, text: `Akses upload untuk ${uploader.email} dihapus.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Gagal menghapus akses.' });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <p className="upload-hint">
        Pengguna harus mendaftar/login lalu mengajukan akses dari form Galeri. Setujui akun tertentu di bawah ini;
        izin terikat pada ID akun Supabase, bukan hanya alamat email.
      </p>

      {msg && (
        <p className={msg.ok ? 'upload-msg' : 'adm-error'} role="status">
          {msg.text}
        </p>
      )}

      {uploaders === null && <p className="upload-hint">Memuat…</p>}
      {uploaders?.length === 0 && <p className="upload-hint">Belum ada permintaan akses upload.</p>}
      {uploaders && uploaders.length > 0 && (
        <ul className="adm-list">
          {uploaders.map((uploader) => (
            <li key={uploader.user_id} className="adm-row adm-album-row">
              <div className="adm-body">
                <strong>{uploader.email}</strong>
                <small className="adm-sub">
                  ID: {uploader.user_id}
                  {' · '}
                  {uploader.approved ? 'Diizinkan' : 'Menunggu persetujuan'}
                  {' · '}
                  {new Date(uploader.created_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })}
                </small>
              </div>
              <div className="adm-ctrl">
                {!uploader.approved && (
                  <button
                    type="button"
                    className="adm-btn"
                    disabled={busyId === uploader.user_id}
                    onClick={() => approve(uploader)}
                  >
                    {busyId === uploader.user_id ? 'Menyimpan…' : 'Setujui'}
                  </button>
                )}
                <button
                  type="button"
                  className="adm-btn danger"
                  disabled={busyId === uploader.user_id}
                  onClick={() => revoke(uploader)}
                >
                  {busyId === uploader.user_id ? 'Menghapus…' : uploader.approved ? 'Cabut Izin' : 'Hapus'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
