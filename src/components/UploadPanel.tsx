'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { BUCKET, getSupabase } from '@/lib/supabase';
import { compressImage, formatBytes, PRESETS, type Preset } from '@/lib/compress';
import type { GalleryItem } from '@/lib/data';

type Status = 'compressing' | 'ready' | 'uploading' | 'done' | 'error';

type Item = {
  id: string;
  file: File;
  caption: string;
  status: Status;
  preview?: string;
  blob?: Blob;
  ext?: string;
  type?: string;
  width?: number;
  height?: number;
  error?: string;
};

const MAX_FILES = 10;
const MAX_INPUT_MB = 25;

export default function UploadPanel({ onUploaded }: { onUploaded: (items: GalleryItem[]) => void }) {
  const supabase = getSupabase();
  const [items, setItems] = useState<Item[]>([]);
  const [preset, setPreset] = useState<Preset>('hemat');
  const [drag, setDrag] = useState(false);
  const [message, setMessage] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;

  useEffect(() => () => itemsRef.current.forEach((i) => i.preview && URL.revokeObjectURL(i.preview)), []);

  const patch = (id: string, p: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...p } : i)));

  async function compress(item: Item, p: Preset) {
    patch(item.id, { status: 'compressing', error: undefined });
    try {
      const r = await compressImage(item.file, p);
      setItems((list) =>
        list.map((i) => {
          if (i.id !== item.id) return i;
          if (i.preview) URL.revokeObjectURL(i.preview);
          return {
            ...i,
            status: 'ready',
            blob: r.blob,
            ext: r.ext,
            type: r.type,
            width: r.width,
            height: r.height,
            preview: URL.createObjectURL(r.blob),
          };
        }),
      );
    } catch (e) {
      patch(item.id, { status: 'error', error: e instanceof Error ? e.message : 'Gagal mengompres foto.' });
    }
  }

  function addFiles(fileList: FileList | File[]) {
    setMessage('');
    const room = MAX_FILES - items.length;
    const picked = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (picked.length === 0) {
      setMessage('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    if (picked.length > room) setMessage(`Maksimal ${MAX_FILES} foto sekali upload.`);

    const fresh: Item[] = picked.slice(0, Math.max(0, room)).map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      caption: file.name.replace(/\.[^.]+$/, '').slice(0, 60),
      status: file.size > MAX_INPUT_MB * 1024 * 1024 ? 'error' : 'compressing',
      error: file.size > MAX_INPUT_MB * 1024 * 1024 ? `Ukuran asli melebihi ${MAX_INPUT_MB} MB.` : undefined,
    }));
    setItems((l) => [...l, ...fresh]);
    fresh.filter((i) => i.status === 'compressing').forEach((i) => compress(i, preset));
  }

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    if (e.target.files) addFiles(e.target.files);
    e.target.value = '';
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDrag(false);
    addFiles(e.dataTransfer.files);
  }

  function changePreset(p: Preset) {
    setPreset(p);
    items.filter((i) => i.status === 'ready' || i.status === 'error').forEach((i) => {
      if (i.file.size <= MAX_INPUT_MB * 1024 * 1024) compress(i, p);
    });
  }

  function remove(id: string) {
    const it = items.find((i) => i.id === id);
    if (it?.preview) URL.revokeObjectURL(it.preview);
    setItems((l) => l.filter((i) => i.id !== id));
  }

  async function uploadAll() {
    if (!supabase) return;
    setMessage('');
    const queue = items.filter((i) => i.status === 'ready' && i.blob);
    const added: GalleryItem[] = [];

    for (const it of queue) {
      patch(it.id, { status: 'uploading' });
      const path = `${new Date().getFullYear()}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${it.ext}`;
      const caption = it.caption.trim().slice(0, 60);

      const up = await supabase.storage.from(BUCKET).upload(path, it.blob!, {
        contentType: it.type,
        cacheControl: '31536000',
        upsert: false,
      });
      if (up.error) {
        patch(it.id, { status: 'error', error: `Upload gagal: ${up.error.message}` });
        continue;
      }

      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
      const ins = await supabase
        .from('photos')
        .insert({
          caption,
          path,
          url: data.publicUrl,
          width: it.width,
          height: it.height,
          size_bytes: it.blob!.size,
        })
        .select('id')
        .single();

      if (ins.error) {
        await supabase.storage.from(BUCKET).remove([path]); // bersihkan file yatim
        patch(it.id, { status: 'error', error: `Gagal menyimpan data: ${ins.error.message}` });
        continue;
      }

      patch(it.id, { status: 'done' });
      added.push({ id: ins.data.id, src: data.publicUrl, caption, remote: true });
    }

    if (added.length) {
      onUploaded(added);
      setMessage(`${added.length} foto berhasil diunggah.`);
      setTimeout(() => {
        setItems((l) => {
          l.filter((i) => i.status === 'done').forEach((i) => i.preview && URL.revokeObjectURL(i.preview));
          return l.filter((i) => i.status !== 'done');
        });
      }, 1200);
    }
  }

  const readyCount = items.filter((i) => i.status === 'ready').length;
  const busy = items.some((i) => i.status === 'compressing' || i.status === 'uploading');

  if (!supabase) {
    return (
      <div className="upload-panel">
        <h3>Tambah Foto</h3>
        <p className="upload-hint">
          Fitur upload belum aktif. Isi <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{' '}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> di <code>.env.local</code>, lalu jalankan ulang server.
        </p>
      </div>
    );
  }

  return (
    <div className="upload-panel">
      <h3>Tambah Foto</h3>
      <p className="upload-hint">Foto otomatis dikecilkan di perangkatmu sebelum diunggah, jadi hemat kuota.</p>

      <div className="upload-row">
        <label className="upload-field">
          <span>Kualitas</span>
          <select value={preset} onChange={(e) => changePreset(e.target.value as Preset)}>
            {(Object.keys(PRESETS) as Preset[]).map((k) => (
              <option key={k} value={k}>
                {PRESETS[k].label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        className={`dropzone${drag ? ' is-drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
      >
        <strong>Pilih foto atau seret ke sini</strong>
        <small>Maks {MAX_FILES} foto sekali upload</small>
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={onPick} />
      </div>

      {items.length > 0 && (
        <ul className="upload-list">
          {items.map((it) => (
            <li key={it.id} className={`upload-item is-${it.status}`}>
              <div className="u-thumb">
                {it.preview ? <img src={it.preview} alt="" /> : <span className="u-spin" aria-hidden="true" />}
              </div>
              <div className="u-body">
                <input
                  type="text"
                  maxLength={60}
                  value={it.caption}
                  placeholder="Keterangan foto"
                  aria-label="Keterangan foto"
                  disabled={it.status === 'uploading' || it.status === 'done'}
                  onChange={(e) => patch(it.id, { caption: e.target.value })}
                />
                <div className="u-meta">
                  {it.status === 'compressing' && <span>Mengompres…</span>}
                  {it.status === 'ready' && it.blob && (
                    <span>
                      {formatBytes(it.file.size)} → <b>{formatBytes(it.blob.size)}</b>{' '}
                      {it.blob.size < it.file.size && (
                        <em>(hemat {Math.round((1 - it.blob.size / it.file.size) * 100)}%)</em>
                      )}
                    </span>
                  )}
                  {it.status === 'uploading' && <span>Mengunggah…</span>}
                  {it.status === 'done' && <span>Selesai ✓</span>}
                  {it.status === 'error' && <span className="u-err">{it.error}</span>}
                </div>
              </div>
              <button
                type="button"
                className="u-remove"
                aria-label="Hapus dari daftar"
                disabled={it.status === 'uploading'}
                onClick={() => remove(it.id)}
              >
                &times;
              </button>
            </li>
          ))}
        </ul>
      )}

      {message && (
        <p className="upload-msg" role="status">
          {message}
        </p>
      )}

      {items.length > 0 && (
        <button type="button" className="btn" disabled={busy || readyCount === 0} onClick={uploadAll}>
          {busy ? 'Tunggu sebentar…' : `Upload ${readyCount} foto`}
        </button>
      )}
    </div>
  );
}
