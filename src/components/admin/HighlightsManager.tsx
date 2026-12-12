'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ADMIN_LIMITS, compressImage } from '@/lib/compress';
import { deleteRow, friendlyError, removeFile, updateRow, uploadBlob } from '@/lib/admin';
import { SITE_BUCKET } from '@/lib/supabase';
import { highlights as defaults } from '@/lib/data';

type Row = { id: string; caption: string; url: string; path: string | null; sort_order: number };
type Msg = { ok: boolean; text: string } | null;

export default function HighlightsManager({ supabase }: { supabase: SupabaseClient }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [caption, setCaption] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('highlights')
      .select('id, caption, url, path, sort_order')
      .order('sort_order')
      .order('created_at');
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

  async function run(fn: () => Promise<string | void>) {
    setBusy(true);
    setMsg(null);
    try {
      const ok = await fn();
      if (ok) setMsg({ ok: true, text: ok });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Terjadi kesalahan.' });
    } finally {
      setBusy(false);
      await load();
    }
  }

  function add(files: FileList) {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (list.length === 0) return;
    run(async () => {
      let order = rows && rows.length ? Math.max(...rows.map((r) => r.sort_order)) + 1 : 0;
      for (const f of list) {
        const c = await compressImage(f, ADMIN_LIMITS.sorotan);
        const up = await uploadBlob(supabase, SITE_BUCKET, 'highlights', c);
        const cap = (list.length === 1 ? caption : f.name.replace(/\.[^.]+$/, '')).trim().slice(0, 80);
        const { error } = await supabase
          .from('highlights')
          .insert({ caption: cap, url: up.url, path: up.path, sort_order: order++ });
        if (error) {
          await removeFile(supabase, SITE_BUCKET, up.path);
          throw new Error(friendlyError(error.message));
        }
      }
      setCaption('');
      return `${list.length} foto sorotan ditambahkan.`;
    });
  }

  function saveCaption(row: Row) {
    run(async () => {
      await updateRow(supabase, 'highlights', 'id', row.id, { caption: row.caption.trim().slice(0, 80) });
      return 'Keterangan disimpan.';
    });
  }

  function move(i: number, dir: number) {
    if (!rows) return;
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    run(async () => {
      const changes = next.map((r, k) => ({ r, k })).filter(({ r, k }) => r.sort_order !== k);
      await Promise.all(changes.map(({ r, k }) => updateRow(supabase, 'highlights', 'id', r.id, { sort_order: k })));
      return 'Urutan disimpan.';
    });
  }

  function remove(row: Row) {
    if (!window.confirm('Hapus foto ini dari Momen Sorotan?')) return;
    run(async () => {
      await deleteRow(supabase, 'highlights', 'id', row.id);
      await removeFile(supabase, SITE_BUCKET, row.path);
      return 'Foto dihapus.';
    });
  }

  function seedDefaults() {
    run(async () => {
      const { error } = await supabase
        .from('highlights')
        .insert(defaults.map((d, k) => ({ caption: d.caption, url: d.src, path: null, sort_order: k })));
      if (error) throw new Error(friendlyError(error.message));
      return 'Foto bawaan disalin ke database. Sekarang bisa diurutkan atau dihapus.';
    });
  }

  return (
    <div>
      <div className="upload-panel">
        <h3>Tambah Foto Sorotan</h3>
        <p className="upload-hint">
          Foto otomatis dikecilkan (maks 1600 px, ~350 KB). Rasio lebar seperti 16:9 paling cocok untuk slideshow.
        </p>
        <label className="adm-field">
          <span>Keterangan (untuk 1 foto)</span>
          <input
            className="adm-input"
            type="text"
            maxLength={80}
            value={caption}
            placeholder="Contoh: Kidzania Asik"
            onChange={(e) => setCaption(e.target.value)}
          />
        </label>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) add(e.target.files);
            e.target.value = '';
          }}
        />
        <button type="button" className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? 'Memproses…' : 'Pilih foto'}
        </button>
      </div>

      {msg && (
        <p className={msg.ok ? 'upload-msg' : 'adm-error'} role="status">
          {msg.text}
        </p>
      )}

      <h2 className="section-subtitle adm-h2">Daftar Slide</h2>

      {rows === null && <p className="upload-hint">Memuat…</p>}

      {rows && rows.length === 0 && (
        <div className="upload-panel">
          <p className="upload-hint">
            Belum ada slide di database, jadi situs memakai {defaults.length} foto bawaan. Begitu Anda menambah satu
            foto, situs hanya menampilkan foto di daftar ini. Salin foto bawaan dulu kalau ingin tetap memakainya.
          </p>
          <button type="button" className="adm-btn" disabled={busy} onClick={seedDefaults}>
            Salin {defaults.length} foto bawaan ke database
          </button>
        </div>
      )}

      {rows && rows.length > 0 && (
        <ul className="adm-list">
          {rows.map((r, i) => (
            <li key={r.id} className="adm-row">
              <div className="adm-thumb wide">
                <img src={r.url} alt="" />
              </div>
              <div className="adm-body">
                <input
                  className="adm-input"
                  type="text"
                  maxLength={80}
                  value={r.caption}
                  aria-label="Keterangan"
                  placeholder="Keterangan"
                  onChange={(e) =>
                    setRows((rs) => rs && rs.map((x) => (x.id === r.id ? { ...x, caption: e.target.value } : x)))
                  }
                  onBlur={() => saveCaption(r)}
                />
                <small className="adm-sub">
                  Urutan {i + 1}
                  {r.path ? '' : ' · foto bawaan'}
                </small>
              </div>
              <div className="adm-ctrl">
                <button type="button" className="adm-btn" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label="Naikkan">
                  &uarr;
                </button>
                <button
                  type="button"
                  className="adm-btn"
                  disabled={busy || i === rows.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label="Turunkan"
                >
                  &darr;
                </button>
                <button type="button" className="adm-btn danger" disabled={busy} onClick={() => remove(r)}>
                  Hapus
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
