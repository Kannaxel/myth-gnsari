'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { formatBytes } from '@/lib/compress';
import { deleteRow, friendlyError, removeFile, updateRow } from '@/lib/admin';
import { BUCKET } from '@/lib/supabase';

type Album = { id: string; name: string; created_at: string };
type Row = {
  id: string;
  caption: string;
  album_id: string | null;
  url: string;
  path: string;
  size_bytes: number | null;
  created_at: string;
};

export default function GalleryManager({ supabase }: { supabase: SupabaseClient }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [newAlbum, setNewAlbum] = useState('');
  const [editingAlbumId, setEditingAlbumId] = useState<string | null>(null);
  const [albumNameDraft, setAlbumNameDraft] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAlbumId, setBusyAlbumId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [photoResult, albumResult] = await Promise.all([
      supabase
        .from('photos')
        .select('id, caption, album_id, url, path, size_bytes, created_at')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase.from('albums').select('id, name, created_at').order('name'),
    ]);
    const error = photoResult.error ?? albumResult.error;
    if (error) {
      setMsg({ ok: false, text: friendlyError(error.message) });
      setRows([]);
      return;
    }
    setRows(photoResult.data as Row[]);
    setAlbums(albumResult.data as Album[]);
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

  async function createAlbum() {
    const name = newAlbum.trim();
    if (!name || name.length > 60) {
      setMsg({ ok: false, text: 'Nama album harus berisi 1–60 karakter.' });
      return;
    }
    setBusyAlbumId('new');
    setMsg(null);
    try {
      const { data, error } = await supabase.from('albums').insert({ name }).select('id, name, created_at').single();
      if (error) {
        setMsg({ ok: false, text: friendlyError(error.message) });
      } else {
        setAlbums((current) => [...current, data as Album].sort((a, b) => a.name.localeCompare(b.name)));
        setNewAlbum('');
        setMsg({ ok: true, text: `Album "${name}" berhasil dibuat.` });
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? friendlyError(e.message) : 'Gagal membuat album.' });
    } finally {
      setBusyAlbumId(null);
    }
  }

  function startRenameAlbum(album: Album) {
    setEditingAlbumId(album.id);
    setAlbumNameDraft(album.name);
    setMsg(null);
  }

  async function renameAlbum(e: FormEvent<HTMLFormElement>, album: Album) {
    e.preventDefault();
    const name = albumNameDraft.trim();
    if (!name) {
      setMsg({ ok: false, text: 'Nama album tidak boleh kosong.' });
      return;
    }
    if (name === album.name) {
      setEditingAlbumId(null);
      return;
    }
    if (name.length > 60) {
      setMsg({ ok: false, text: 'Nama album maksimal 60 karakter.' });
      return;
    }
    setBusyAlbumId(album.id);
    setMsg(null);
    try {
      await updateRow(supabase, 'albums', 'id', album.id, { name });
      setAlbums((current) => current.map((a) => (a.id === album.id ? { ...a, name } : a)));
      setEditingAlbumId(null);
      setMsg({ ok: true, text: `Album diubah menjadi "${name}".` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Gagal mengubah album.' });
    } finally {
      setBusyAlbumId(null);
    }
  }

  async function removeAlbum(album: Album) {
    if (!window.confirm(`Hapus album "${album.name}"? Foto di dalamnya tetap tersimpan tanpa album.`)) return;
    setBusyAlbumId(album.id);
    setMsg(null);
    try {
      await deleteRow(supabase, 'albums', 'id', album.id);
      setAlbums((current) => current.filter((a) => a.id !== album.id));
      setRows((current) => current?.map((row) => row.album_id === album.id ? { ...row, album_id: null } : row) ?? null);
      setMsg({ ok: true, text: `Album "${album.name}" dihapus.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Gagal menghapus album.' });
    } finally {
      setBusyAlbumId(null);
    }
  }

  async function savePhoto(row: Row) {
    setBusyId(row.id);
    setMsg(null);
    const caption = row.caption.trim().slice(0, 60);
    try {
      await updateRow(supabase, 'photos', 'id', row.id, {
        caption,
        album_id: row.album_id,
      });
      setRows((current) => current?.map((item) => item.id === row.id ? { ...item, caption } : item) ?? null);
      setMsg({ ok: true, text: 'Nama dan album foto berhasil disimpan.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Gagal menyimpan foto.' });
    } finally {
      setBusyId(null);
    }
  }

  const total = rows?.reduce((a, r) => a + (r.size_bytes ?? 0), 0) ?? 0;

  return (
    <div>
      <p className="upload-hint">
        Kelola album dan foto yang diunggah pengunjung lewat bagian Galeri Lengkap.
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

      <section className="adm-albums" aria-labelledby="adm-albums-title">
        <h2 className="adm-h2" id="adm-albums-title">Album</h2>
        <div className="adm-album-create">
          <input
            className="adm-input"
            type="text"
            maxLength={60}
            value={newAlbum}
            placeholder="Nama album baru"
            aria-label="Nama album baru"
            onChange={(e) => setNewAlbum(e.target.value)}
          />
          <button type="button" className="adm-btn" disabled={busyAlbumId !== null || !newAlbum.trim()} onClick={createAlbum}>
            {busyAlbumId === 'new' ? 'Membuat…' : 'Buat Album'}
          </button>
        </div>
        {albums.length === 0 && <p className="upload-hint">Belum ada album.</p>}
        {albums.length > 0 && (
          <ul className="adm-list">
            {albums.map((album) => (
              <li key={album.id} className="adm-row adm-album-row">
                {editingAlbumId === album.id ? (
                  <form className="adm-album-edit" onSubmit={(e) => renameAlbum(e, album)}>
                    <input
                      className="adm-input"
                      type="text"
                      maxLength={60}
                      required
                      autoFocus
                      aria-label={`Nama baru untuk album ${album.name}`}
                      value={albumNameDraft}
                      onChange={(e) => setAlbumNameDraft(e.target.value)}
                    />
                    <div className="adm-ctrl">
                      <button type="submit" className="adm-btn" disabled={busyAlbumId !== null}>
                        {busyAlbumId === album.id ? 'Menyimpan…' : 'Simpan Nama'}
                      </button>
                      <button
                        type="button"
                        className="adm-btn"
                        disabled={busyAlbumId !== null}
                        onClick={() => setEditingAlbumId(null)}
                      >
                        Batal
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="adm-body">
                      <strong className="adm-cap">{album.name}</strong>
                      <small className="adm-sub">
                        {rows?.filter((row) => row.album_id === album.id).length ?? 0} foto
                      </small>
                    </div>
                    <div className="adm-ctrl">
                      <button
                        type="button"
                        className="adm-btn"
                        disabled={busyAlbumId !== null}
                        onClick={() => startRenameAlbum(album)}
                      >
                        Ganti Nama
                      </button>
                      <button
                        type="button"
                        className="adm-btn danger"
                        disabled={busyAlbumId !== null}
                        onClick={() => removeAlbum(album)}
                      >
                        Hapus Album
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <h2 className="adm-h2">Foto</h2>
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
                <input
                  className="adm-input"
                  type="text"
                  maxLength={60}
                  value={r.caption}
                  aria-label="Nama foto"
                  placeholder="Nama foto"
                  onChange={(e) => setRows((current) => current?.map((item) => item.id === r.id ? { ...item, caption: e.target.value } : item) ?? null)}
                />
                <select
                  className="adm-input"
                  value={r.album_id ?? ''}
                  aria-label="Album foto"
                  onChange={(e) => setRows((current) => current?.map((item) => item.id === r.id ? { ...item, album_id: e.target.value || null } : item) ?? null)}
                >
                  <option value="">Tanpa album</option>
                  {albums.map((album) => <option key={album.id} value={album.id}>{album.name}</option>)}
                </select>
                <small className="adm-sub">
                  {r.size_bytes ? formatBytes(r.size_bytes) + ' · ' : ''}
                  {new Date(r.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                </small>
              </div>
              <div className="adm-ctrl">
                <button type="button" className="adm-btn" disabled={busyId === r.id} onClick={() => savePhoto(r)}>
                  {busyId === r.id ? 'Menyimpan…' : 'Simpan'}
                </button>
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
