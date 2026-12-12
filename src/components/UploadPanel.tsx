'use client';

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { Session } from '@supabase/supabase-js';
import { BUCKET, getSupabase } from '@/lib/supabase';
import { compressImage, formatBytes, PRESETS, type Preset } from '@/lib/compress';
import type { GalleryItem } from '@/lib/data';
import { friendlyError } from '@/lib/admin';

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

type Album = { id: string; name: string };

const MAX_FILES = 100;
const MAX_INPUT_MB = 25;

export default function UploadPanel({ onUploaded }: { onUploaded: (items: GalleryItem[]) => void }) {
  const supabase = getSupabase();
  const [items, setItems] = useState<Item[]>([]);
  const [preset, setPreset] = useState<Preset>('hemat');
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isUploader, setIsUploader] = useState<boolean | null>(null);
  const [hasAccessRequest, setHasAccessRequest] = useState<boolean | null>(null);
  const [requestBusy, setRequestBusy] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [accessError, setAccessError] = useState('');
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumId, setAlbumId] = useState('');
  const [newAlbum, setNewAlbum] = useState('');
  const [creatingAlbum, setCreatingAlbum] = useState(false);
  const [drag, setDrag] = useState(false);
  const [message, setMessage] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;

  useEffect(() => () => itemsRef.current.forEach((i) => i.preview && URL.revokeObjectURL(i.preview)), []);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
      if (e.key !== 'Tab') return;

      const focusable = sheetRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled):not([hidden]), input:not(:disabled):not([hidden]), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      openerRef.current?.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthError(`Gagal memeriksa sesi: ${error.message}`);
      setSession(data.session);
      setAuthLoading(false);
    }).catch((e) => {
      if (!active) return;
      setAuthError(`Gagal memeriksa sesi: ${e instanceof Error ? e.message : 'Terjadi kesalahan.'}`);
      setAuthLoading(false);
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      setAuthError('');
      setAuthMessage('');
    });
    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !session) {
      setIsUploader(null);
      setAccessError('');
      return;
    }
    let active = true;
    setIsUploader(null);
    setHasAccessRequest(null);
    setAccessError('');
    Promise.all([
      supabase.rpc('is_uploader'),
      supabase.from('uploaders').select('approved').eq('user_id', session.user.id).maybeSingle(),
    ]).then(([access, request]) => {
      if (!active) return;
      if (access.error) {
        setAccessError(`Gagal memeriksa izin upload: ${friendlyError(access.error.message)}`);
        setIsUploader(false);
      } else {
        setIsUploader(access.data === true);
      }
      if (request.error) {
        setAccessError(`Gagal memeriksa permintaan akses: ${friendlyError(request.error.message)}`);
      } else {
        setHasAccessRequest(request.data !== null);
      }
    }).catch((e) => {
      if (!active) return;
      setAccessError(`Gagal memeriksa izin upload: ${e instanceof Error ? e.message : 'Terjadi kesalahan.'}`);
      setIsUploader(false);
      setHasAccessRequest(null);
    });
    return () => {
      active = false;
    };
  }, [supabase, session]);

  useEffect(() => {
    if (!supabase || isUploader !== true) {
      setAlbums([]);
      setAlbumId('');
      return;
    }
    void (async () => {
      try {
        const { data, error } = await supabase.from('albums').select('id, name').order('name');
        if (error) {
          setMessage(`Gagal memuat album: ${friendlyError(error.message)}`);
          return;
        }
        const loaded = data as Album[];
        setAlbums(loaded);
        if (loaded.length) setAlbumId((current) => current || loaded[0].id);
      } catch (e) {
        setMessage(`Gagal memuat album: ${e instanceof Error ? e.message : 'Terjadi kesalahan.'}`);
      }
    })();
  }, [supabase, isUploader]);

  async function submitAuth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase) return;
    setAuthError('');
    setAuthMessage('');
    setAuthBusy(true);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (error) setAuthError('Login gagal. Periksa email dan password, lalu coba lagi.');
        else setPassword('');
      } else {
        const { data, error } = await supabase.auth.signUp({ email: normalizedEmail, password });
        if (error) {
          setAuthError(error.message);
        } else {
          setPassword('');
          setAuthMessage(
            data.session
              ? 'Akun berhasil dibuat. Upload tersedia setelah admin menyetujui akun ini.'
              : 'Pendaftaran berhasil. Periksa email untuk konfirmasi, lalu tunggu persetujuan admin untuk upload.',
          );
        }
      }
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : 'Terjadi kesalahan saat autentikasi.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    if (!supabase) return;
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setAuthError(`Gagal keluar: ${error.message}`);
        return;
      }
      setItems((current) => {
        current.forEach((item) => item.preview && URL.revokeObjectURL(item.preview));
        return [];
      });
      setMessage('');
    } catch (e) {
      setAuthError(`Gagal keluar: ${e instanceof Error ? e.message : 'Terjadi kesalahan.'}`);
    }
  }

  async function requestUploadAccess() {
    if (!supabase || !session) return;
    if (!session.user.email) {
      setAccessError('Akun Supabase ini tidak memiliki email untuk mengajukan izin.');
      return;
    }
    setRequestBusy(true);
    setAccessError('');
    try {
      const { error } = await supabase.from('uploaders').insert({
        user_id: session.user.id,
        email: session.user.email,
        approved: false,
      });
      if (error) {
        if (error.code === '23505') {
          setHasAccessRequest(true);
        } else {
          setAccessError(`Gagal mengajukan akses: ${friendlyError(error.message)}`);
        }
      } else {
        setHasAccessRequest(true);
      }
    } catch (e) {
      setAccessError(`Gagal mengajukan akses: ${e instanceof Error ? e.message : 'Terjadi kesalahan.'}`);
    } finally {
      setRequestBusy(false);
    }
  }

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
    if (!albumId) {
      setMessage('Pilih atau buat album sebelum menambahkan foto.');
      return;
    }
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

  async function createAlbum() {
    if (!supabase) return;
    const name = newAlbum.trim();
    if (!name || name.length > 60) {
      setMessage('Nama album harus berisi 1–60 karakter.');
      return;
    }

    setCreatingAlbum(true);
    setMessage('');
    try {
      const { data, error } = await supabase.from('albums').insert({ name }).select('id, name').single();
      if (error) {
        setMessage(`Gagal membuat album: ${friendlyError(error.message)}`);
        return;
      }
      const album = data as Album;
      setAlbums((current) => [...current, album].sort((a, b) => a.name.localeCompare(b.name)));
      setAlbumId(album.id);
      setNewAlbum('');
      setMessage(`Album "${album.name}" berhasil dibuat.`);
    } catch (e) {
      setMessage(`Gagal membuat album: ${friendlyError(e instanceof Error ? e.message : 'Terjadi kesalahan.')}`);
    } finally {
      setCreatingAlbum(false);
    }
  }

  async function uploadAll() {
    if (!supabase || !albumId) return;
    setMessage('');
    const queue = items.filter((i) => i.status === 'ready' && i.blob);
    const added: GalleryItem[] = [];

    for (const it of queue) {
      patch(it.id, { status: 'uploading' });
      const path = `albums/${albumId}/${new Date().getFullYear()}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${it.ext}`;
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
          album_id: albumId,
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
      added.push({ id: ins.data.id, src: data.publicUrl, caption, remote: true, albumId });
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
  const trigger = (
    <button
      ref={openerRef}
      type="button"
      className="btn upload-trigger"
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      onClick={() => setIsOpen(true)}
    >
      + Tambah Foto
    </button>
  );

  if (!isOpen) return trigger;

  function renderSheet(content: ReactNode) {
    return createPortal(
      <div
        className="upload-sheet-overlay"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) setIsOpen(false);
        }}
      >
        <section
          ref={sheetRef}
          className="upload-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-sheet-title"
        >
          <div className="upload-sheet-header">
            <span className="upload-sheet-handle" aria-hidden="true" />
            <h2 id="upload-sheet-title">Upload Foto</h2>
            <button
              ref={closeRef}
              type="button"
              className="upload-sheet-close"
              aria-label="Tutup upload"
              onClick={() => setIsOpen(false)}
            >
              &times;
            </button>
          </div>
          {content}
        </section>
      </div>,
      document.body,
    );
  }

  if (!supabase) {
    return renderSheet(
      <div className="upload-panel">
        <h3>Tambah Foto</h3>
        <p className="upload-hint">
          Fitur upload belum aktif. Isi <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{' '}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> di <code>.env.local</code>, lalu jalankan ulang server.
        </p>
      </div>,
    );
  }

  if (authLoading) {
    return renderSheet(
      <div className="upload-panel">
        <h3>Tambah Foto</h3>
        <p className="upload-hint">Memeriksa sesi Supabase…</p>
      </div>,
    );
  }

  if (!session) {
    return renderSheet(
      <div className="upload-panel upload-auth">
        <h3>{authMode === 'login' ? 'Login untuk Upload' : 'Daftar Akun Upload'}</h3>
        <p className="upload-hint">
          Hanya email yang disetujui admin yang dapat mengunggah. Pendaftaran akun tidak otomatis memberi izin upload.
        </p>
        <form onSubmit={submitAuth}>
          <label className="adm-field">
            <span>Email</span>
            <input
              className="adm-input"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="adm-field">
            <span>Password</span>
            <input
              className="adm-input"
              type="password"
              autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
              minLength={6}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {authError && <p className="adm-error" role="alert">{authError}</p>}
          {authMessage && <p className="upload-msg" role="status">{authMessage}</p>}
          <div className="upload-auth-actions">
            <button type="submit" className="btn" disabled={authBusy}>
              {authBusy ? 'Tunggu…' : authMode === 'login' ? 'Login' : 'Daftar'}
            </button>
            <button
              type="button"
              className="adm-btn"
              disabled={authBusy}
              onClick={() => {
                setAuthMode((mode) => mode === 'login' ? 'register' : 'login');
                setAuthError('');
                setAuthMessage('');
              }}
            >
              {authMode === 'login' ? 'Buat Akun' : 'Sudah Punya Akun? Login'}
            </button>
          </div>
        </form>
      </div>,
    );
  }

  if (isUploader === null) {
    return renderSheet(
      <div className="upload-panel">
        <h3>Tambah Foto</h3>
        <p className="upload-hint">Memeriksa izin upload…</p>
      </div>,
    );
  }

  if (!isUploader) {
    return renderSheet(
      <div className="upload-panel">
        <h3>Akun Belum Diizinkan</h3>
        <p className="upload-hint">
          Login sebagai <b>{session.user.email}</b>, tetapi akun ini belum disetujui untuk upload oleh admin.
        </p>
        {authError && <p className="adm-error" role="alert">{authError}</p>}
        {accessError && <p className="adm-error" role="alert">{accessError}</p>}
        {hasAccessRequest === null && !accessError && <p className="upload-hint">Memeriksa permintaan akses…</p>}
        {hasAccessRequest && <p className="upload-hint">Permintaan akses sudah dikirim dan menunggu persetujuan admin.</p>}
        {hasAccessRequest === false && !accessError && (
          <button type="button" className="btn" disabled={requestBusy} onClick={requestUploadAccess}>
            {requestBusy ? 'Mengirim…' : 'Ajukan Izin Upload'}
          </button>
        )}
        <button type="button" className="adm-btn" onClick={signOut}>Keluar</button>
      </div>,
    );
  }

  return renderSheet(
    <div className="upload-panel">
      <h3>Tambah Foto</h3>
      <p className="upload-hint">Foto otomatis dikecilkan di perangkatmu sebelum diunggah, jadi hemat kuota.</p>
      {authError && <p className="adm-error" role="alert">{authError}</p>}
      {accessError && <p className="adm-error" role="alert">{accessError}</p>}
      <div className="upload-auth-actions">
        <span className="upload-hint">Login sebagai <b>{session.user.email}</b></span>
        <button type="button" className="adm-btn" onClick={signOut}>Keluar</button>
      </div>

      <div className="upload-row">
        <label className="upload-field">
          <span>Album</span>
          <select value={albumId} onChange={(e) => setAlbumId(e.target.value)} disabled={albums.length === 0}>
            {albums.length === 0 && <option value="">Belum ada album</option>}
            {albums.map((album) => (
              <option key={album.id} value={album.id}>
                {album.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="upload-row album-create">
        <label className="upload-field">
          <span>Buat album baru</span>
          <input
            className="adm-input"
            type="text"
            maxLength={60}
            value={newAlbum}
            placeholder="Nama album"
            onChange={(e) => setNewAlbum(e.target.value)}
          />
        </label>
        <button type="button" className="adm-btn" disabled={creatingAlbum || !newAlbum.trim()} onClick={createAlbum}>
          {creatingAlbum ? 'Membuat…' : 'Buat Album'}
        </button>
      </div>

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
        onClick={() => albumId && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        aria-disabled={!albumId}
        onKeyDown={(e) => {
          if (albumId && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
      >
        <strong>Pilih foto atau seret ke sini</strong>
        <small>Maks {MAX_FILES} foto sekali upload</small>
        <input ref={inputRef} type="file" accept="image/*" multiple hidden disabled={!albumId} onChange={onPick} />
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
        <button type="button" className="btn" disabled={busy || readyCount === 0 || !albumId} onClick={uploadAll}>
          {busy ? 'Tunggu sebentar…' : `Upload ${readyCount} foto`}
        </button>
      )}
    </div>,
  );
}
