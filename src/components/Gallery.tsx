'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { staticGallery, type GalleryItem } from '@/lib/data';
import { getSupabase } from '@/lib/supabase';
import UploadPanel from './UploadPanel';
import SafeImg from './SafeImg';

const LIMIT = 14;

export default function Gallery() {
  const [remote, setRemote] = useState<GalleryItem[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [cur, setCur] = useState<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const galRef = useRef<HTMLDivElement>(null);

  // Foto upload paling baru tampil di depan, lalu foto bawaan.
  const items = [...remote, ...staticGallery];
  const n = items.length;
  const open = cur !== null;

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    supabase
      .from('photos')
      .select('id, url, caption')
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data }) => {
        if (data) setRemote(data.map((p) => ({ id: p.id, src: p.url, caption: p.caption ?? '', remote: true })));
      });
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

      <div ref={galRef} className={`gallery${expanded ? ' is-open' : ''}`}>
        {items.map((it, i) => (
          <div
            key={it.id}
            className={`ph-card${i >= LIMIT ? ' is-extra' : ''}`}
            tabIndex={0}
            role="button"
            aria-label={`Perbesar foto: ${it.caption || `Foto ${i + 1}`}`}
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
            <SafeImg src={it.src} loading="lazy" alt={it.caption || `Foto ${i + 1}`} />
            <span>{it.caption}</span>
          </div>
        ))}
      </div>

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
            <img src={current.src} alt={current.caption} />
            <figcaption>
              {current.caption}
              {'  \u00B7  '}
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
