'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSupabase } from '@/lib/supabase';
import HighlightsManager from './HighlightsManager';
import MembersManager from './MembersManager';
import GalleryManager from './GalleryManager';
import UploaderManager from './UploaderManager';

type Tab = 'sorotan' | 'member' | 'galeri' | 'uploaders';

const TABS: { id: Tab; label: string }[] = [
  { id: 'sorotan', label: 'Momen Sorotan' },
  { id: 'member', label: 'Foto Member' },
  { id: 'galeri', label: 'Galeri' },
  { id: 'uploaders', label: 'Akun Upload' },
];

export default function AdminApp() {
  const supabase = getSupabase();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('sorotan');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  // Cek ke database apakah akun ini terdaftar di tabel admins (keputusan akhir ada di RLS Supabase).
  useEffect(() => {
    if (!supabase || !session) {
      setIsAdmin(null);
      return;
    }
    setIsAdmin(null);
    supabase.rpc('is_admin').then(({ data, error: err }) => setIsAdmin(!err && data === true));
  }, [supabase, session]);

  async function signIn(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError('');
    setSigningIn(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setSigningIn(false);
    if (err) setError('Email atau password salah.');
    else setPassword('');
  }

  async function signOut() {
    await supabase?.auth.signOut();
  }

  if (!supabase) {
    return (
      <div className="adm-wrap">
        <div className="upload-panel adm-narrow">
          <h3>Panel Admin</h3>
          <p className="upload-hint">
            Supabase belum diatur. Isi <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{' '}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> di <code>.env.local</code>, lalu jalankan ulang server.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="adm-wrap">
        <p className="upload-hint">Memuat…</p>
      </div>
    );
  }

  // ---- Belum login ----
  if (!session) {
    return (
      <div className="adm-wrap">
        <form className="upload-panel adm-narrow" onSubmit={signIn}>
          <h3>Masuk Admin</h3>
          <p className="upload-hint">Halaman ini hanya untuk pengelola situs.</p>
          <label className="adm-field">
            <span>Email</span>
            <input
              className="adm-input"
              type="email"
              autoComplete="username"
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
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p className="adm-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn" disabled={signingIn}>
            {signingIn ? 'Masuk…' : 'Masuk'}
          </button>
          <p className="adm-back">
            <a href="/">&larr; Kembali ke situs</a>
          </p>
        </form>
      </div>
    );
  }

  // ---- Sedang mengecek peran ----
  if (isAdmin === null) {
    return (
      <div className="adm-wrap">
        <p className="upload-hint">Memeriksa akses…</p>
      </div>
    );
  }

  // ---- Login tapi bukan admin ----
  if (!isAdmin) {
    return (
      <div className="adm-wrap">
        <div className="upload-panel adm-narrow">
          <h3>Akses Ditolak</h3>
          <p className="upload-hint">
            Akun <b>{session.user.email}</b> belum terdaftar sebagai admin. Minta pengelola menambahkan akun ini ke
            tabel <code>admins</code>.
          </p>
          <button type="button" className="adm-btn" onClick={signOut}>
            Keluar
          </button>
        </div>
      </div>
    );
  }

  // ---- Admin ----
  return (
    <div className="adm-wrap">
      <div className="adm-top">
        <div>
          <h1>Panel Admin</h1>
          <div className="adm-user">{session.user.email}</div>
        </div>
        <div className="adm-actions">
          <a className="adm-btn" href="/" target="_blank" rel="noopener">
            Lihat situs
          </a>
          <button type="button" className="adm-btn" onClick={signOut}>
            Keluar
          </button>
        </div>
      </div>

      <div className="adm-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`adm-tab${tab === t.id ? ' is-active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'sorotan' && <HighlightsManager supabase={supabase} />}
      {tab === 'member' && <MembersManager supabase={supabase} />}
      {tab === 'galeri' && <GalleryManager supabase={supabase} />}
      {tab === 'uploaders' && <UploaderManager supabase={supabase} />}
    </div>
  );
}
