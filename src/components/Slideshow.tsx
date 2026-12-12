'use client';

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { highlights, type Slide } from '@/lib/data';
import { getSupabase } from '@/lib/supabase';

const DUR = 5000;

export default function Slideshow() {
  const supabase = getSupabase();
  // Tanpa Supabase: langsung pakai foto bawaan. Dengan Supabase: tunggu data dulu (null = memuat).
  const [slides, setSlides] = useState<Slide[] | null>(supabase ? null : highlights);
  const [idx, setIdx] = useState(0);
  const [tick, setTick] = useState(0); // dinaikkan setiap pindah manual agar timer & progress bar mulai ulang
  const [paused, setPaused] = useState(false);
  const [reduce, setReduce] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = slides?.length ?? 0;

  useEffect(() => {
    if (!supabase) return;
    supabase
      .from('highlights')
      .select('url, caption')
      .order('sort_order')
      .order('created_at')
      .then(({ data, error }) => {
        // Database kosong/error -> pakai foto bawaan.
        setSlides(!error && data && data.length ? data.map((r) => ({ src: r.url, caption: r.caption ?? '' })) : highlights);
      });
  }, [supabase]);

  useEffect(() => {
    setReduce(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  useEffect(() => {
    if (paused || reduce || n < 2) return;
    const t = setTimeout(() => setIdx((i) => (i + 1) % n), DUR);
    return () => clearTimeout(t);
  }, [idx, tick, paused, reduce, n]);

  if (!slides) {
    return (
      <div className="slideshow-container">
        <div className="stage" />
      </div>
    );
  }

  const go = (i: number) => {
    setIdx((i + n) % n);
    setTick((k) => k + 1);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') go(idx - 1);
    if (e.key === 'ArrowRight') go(idx + 1);
  };

  return (
    <div
      className="slideshow-container"
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label="Momen sorotan"
      style={{ '--dur': `${DUR}ms` } as CSSProperties}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={onKey}
      onTouchStart={(e) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        if (!touch.current) return;
        const dx = e.changedTouches[0].clientX - touch.current.x;
        const dy = e.changedTouches[0].clientY - touch.current.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(idx + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      <div className="stage">
        {slides.map((s, i) => (
          <figure
            key={`${s.src}-${i}`}
            className={`mySlides${i === idx ? ' is-active' : ''}`}
            aria-hidden={i !== idx}
            style={{ '--bg': `url("${s.src}")` } as CSSProperties}
          >
            <img src={s.src} alt={s.caption} loading={i === 0 ? 'eager' : 'lazy'} />
            {s.caption && <figcaption className="text">{s.caption}</figcaption>}
          </figure>
        ))}
        <button className="prev" type="button" aria-label="Foto sebelumnya" onClick={() => go(idx - 1)}>
          &#10094;
        </button>
        <button className="next" type="button" aria-label="Foto berikutnya" onClick={() => go(idx + 1)}>
          &#10095;
        </button>
        <div className="counter" aria-hidden="true">
          {String(idx + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
        </div>
        <div className="progress" aria-hidden="true">
          <span key={`${idx}-${tick}`} className={paused || reduce || n < 2 ? '' : 'run'} />
        </div>
      </div>
      <div className="dot-container">
        {slides.map((s, i) => (
          <button
            key={`${s.src}-${i}`}
            type="button"
            className={`dot${i === idx ? ' is-active' : ''}`}
            aria-label={`Ke foto ${i + 1}`}
            aria-current={i === idx}
            onClick={() => go(i)}
          />
        ))}
      </div>
    </div>
  );
}
