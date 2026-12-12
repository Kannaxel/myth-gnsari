'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { staticGallery, type GalleryItem } from '@/lib/data';
import { getSupabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/admin';
import UploadPanel from './UploadPanel';
import SafeImg from './SafeImg';

const LIMIT = 14;
const ALL_ALBUMS = 'all';

type Album = { id: string; name: string };

export default function Gallery() {
  const [remote, setRemote] = useState<GalleryItem[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumError, setAlbumError] = useState('');
  const [selectedAlbum, setSelectedAlbum] = useState(ALL_ALBUMS);
  const [expanded, setExpanded] = useState(false);
  const [cur, setCur] = useState<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const galRef = useRef<HTMLDivElement>(null);

  const allItems = [...remote, ...staticGallery];
  const items = selectedAlbum === ALL_ALBUMS ? allItems : remote.filter((item) => item.albumId === selectedAlbum);
  const n = items.length;
  const open = cur !== null;

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;
    Promise.all([
      supabase
        .from('photos')
        .select('id, url, caption, album_id')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase.from('albums').select('id, name').order('name'),
    ])
      .then(([photoResult, albumResult]) => {
        if (!active) return;
        if (photoResult.error) {
          setAlbumError(`Gagal memuat foto galeri: ${friendlyError(photoResult.error.message)}`);
        } else {
          setRemote(
            photoResult.data.map((photo) => ({
              id: photo.id,
              src: photo.url,
              caption: photo.caption ?? '',
              remote: true,
              albumId: photo.album_id,
            })),
          );
        }
        if (albumResult.error) {
          setAlbumError(`Gagal memuat album: ${friendlyError(albumResult.error.message)}`);
        } else {
          setAlbums(albumResult.data as Album[]);
        }
      })
      .catch((e) => {
        if (active) setAlbumError(`Gagal memuat galeri: ${e instanceof Error ? e.message : 'Terjadi kesalahan.'}`);
      });
    return () => {
      active = false;
    };
  }, []);

  const close = useCallback(() => {
    setCur(null);
    opener.current?.focus();
  }, []);
  const step = useCallback((d: number) => setCur((c) => (c === null ? c : (c + d + n) % n)), [n]);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close, step]);

  const current = cur !== null ? items[cur] : null;

  return (
    <>
      <h2 className="section-subtitle">Galeri Lengkap</h2>

      <UploadPanel onUploaded={(added) => setRemote((r) => [...added, ...r])} />

      {albumError && <p className="adm-error" role="status">{albumError}</p>}
      <div className="album-filters" role="group" aria-label="Tampilkan foto berdasarkan album">
        <button
          type="button"
          className={`album-filter${selectedAlbum === ALL_ALBUMS ? ' is-active' : ''}`}
          aria-pressed={selectedAlbum === ALL_ALBUMS}
          onClick={() => {
            setSelectedAlbum(ALL_ALBUMS);
            setExpanded(false);
            setCur(null);
          }}
        >
          Semua <span>{allItems.length}</span>
        </button>
        {albums.map((album) => {
          const count = remote.filter((item) => item.albumId === album.id).length;
          return (
            <button
              key={album.id}
              type="button"
              className={`album-filter${selectedAlbum === album.id ? ' is-active' : ''}`}
              aria-pressed={selectedAlbum === album.id}
              onClick={() => {
                setSelectedAlbum(album.id);
                setExpanded(false);
                setCur(null);
              }}
            >
              {album.name} <span>{count}</span>
            </button>
          );
        })}
      </div>

      <div ref={galRef} className={`gallery${expanded ? ' is-open' : ''}`}>
        {items.map((it, i) => (
          <div
            key={it.id}
            className={`ph-card${i >= LIMIT ? ' is-extra' : ''}`}
            tabIndex={0}
            role="button"
            aria-label={`Perbesar foto ${i + 1}`}
            onClick={(e) => {
              opener.current = e.currentTarget;
              setCur(i);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                opener.current = e.currentTarget;
                setCur(i);
              }
            }}
          >
            <SafeImg src={it.src} loading="lazy" alt={`Foto ${i + 1}`} />
          </div>
        ))}
      </div>

      {items.length === 0 && <p className="gallery-empty">Belum ada foto di album ini.</p>}

      {n > LIMIT && (
        <div className="more-wrap">
          <button
            type="button"
            className="btn alt"
            onClick={() => {
              setExpanded((v) => !v);
              if (expanded) galRef.current?.scrollIntoView({ block: 'start' });
            }}
          >
            {expanded ? 'Tampilkan lebih sedikit' : 'Tampilkan semua'}
          </button>
        </div>
      )}
      <p className="note">*Dokumentasi kegiatan rutin diperbarui secara berkala.</p>

      {open && current && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau foto"
          onClick={(e) => e.target === e.currentTarget && close()}
          onTouchStart={(e) => {
            touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={(e) => {
            if (!touch.current) return;
            const dx = e.changedTouches[0].clientX - touch.current.x;
            const dy = e.changedTouches[0].clientY - touch.current.y;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
            touch.current = null;
          }}
        >
          <button ref={closeBtn} type="button" className="lb-close" aria-label="Tutup" onClick={close}>
            &times;
          </button>
          <button type="button" className="lb-nav lb-prev" aria-label="Foto sebelumnya" onClick={() => step(-1)}>
            &#10094;
          </button>
          <figure className="lb-fig">
            <img src={current.src} alt={`Foto ${cur! + 1}`} />
            <figcaption>
              {cur! + 1}/{n}
            </figcaption>
          </figure>
          <button type="button" className="lb-nav lb-next" aria-label="Foto berikutnya" onClick={() => step(1)}>
            &#10095;
          </button>
        </div>
      )}
    </>
  );
}
