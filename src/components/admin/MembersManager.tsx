'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ADMIN_LIMITS, compressImage, formatBytes } from '@/lib/compress';
import { deleteRow, friendlyError, removeFile, uploadBlob } from '@/lib/admin';
import { SITE_BUCKET } from '@/lib/supabase';
import { members, type Member } from '@/lib/data';

type Over = { member_key: string; url: string; path: string };

export default function MembersManager({ supabase }: { supabase: SupabaseClient }) {
  const [over, setOver] = useState<Record<string, Over> | null>(null);
  const [status, setStatus] = useState<Record<string, { text: string; err?: boolean }>>({});
  const [loadError, setLoadError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const target = useRef<Member | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('member_photos').select('member_key, url, path');
    if (error) {
      setLoadError(friendlyError(error.message));
      setOver({});
      return;
    }
    const map: Record<string, Over> = {};
    (data as Over[]).forEach((r) => (map[r.member_key] = r));
    setOver(map);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  const setSt = (key: string, text: string, err = false) =>
    setStatus((s) => ({ ...s, [key]: { text, err } }));

  async function replace(m: Member, file: File) {
    if (!file.type.startsWith('image/')) {
      setSt(m.file, 'Pilih file gambar.', true);
      return;
    }
    const old = over?.[m.file]?.path;
    try {
      setSt(m.file, 'Mengompres…');
      const c = await compressImage(file, ADMIN_LIMITS.member);
      setSt(m.file, 'Mengunggah…');
      const up = await uploadBlob(supabase, SITE_BUCKET, 'members', c);
      const { error } = await supabase
        .from('member_photos')
        .upsert(
          { member_key: m.file, url: up.url, path: up.path, updated_at: new Date().toISOString() },
          { onConflict: 'member_key' },
        );
      if (error) {
        await removeFile(supabase, SITE_BUCKET, up.path);
        throw new Error(friendlyError(error.message));
      }
      if (old) await removeFile(supabase, SITE_BUCKET, old);
      setOver((o) => ({ ...(o ?? {}), [m.file]: { member_key: m.file, url: up.url, path: up.path } }));
      setSt(m.file, `Diganti ✓ (${formatBytes(c.blob.size)})`);
    } catch (e) {
      setSt(m.file, e instanceof Error ? e.message : 'Gagal mengganti foto.', true);
    }
  }

  async function reset(m: Member) {
    const cur = over?.[m.file];
    if (!cur || !window.confirm(`Kembalikan foto ${m.name} ke foto bawaan?`)) return;
    try {
      await deleteRow(supabase, 'member_photos', 'member_key', m.file);
      await removeFile(supabase, SITE_BUCKET, cur.path);
      setOver((o) => {
        const next = { ...(o ?? {}) };
        delete next[m.file];
        return next;
      });
      setSt(m.file, 'Dikembalikan ke foto bawaan.');
    } catch (e) {
      setSt(m.file, e instanceof Error ? e.message : 'Gagal mengembalikan foto.', true);
    }
  }

  return (
    <div>
      <p className="upload-hint">
        Klik <b>Ganti foto</b> pada anggota yang ingin diperbarui. Foto otomatis dikecilkan (maks 900 px, ~150 KB). Foto
        berbentuk potret (3:4) paling pas karena kartu member berukuran portrait.
      </p>
      {loadError && <p className="adm-error">{loadError}</p>}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          const m = target.current;
          e.target.value = '';
          if (f && m) replace(m, f);
        }}
      />

      {over === null ? (
        <p className="upload-hint">Memuat…</p>
      ) : (
        <div className="adm-members">
          {members.map((m) => {
            const src = over[m.file]?.url ?? `/MEMBER/${m.file}`;
            const st = status[m.file];
            return (
              <div className="adm-mcard" key={m.file}>
                <div className="adm-mphoto">
                  <img key={src} src={src} alt={`Foto ${m.name}`} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                </div>
                <strong>{m.name}</strong>
                <small className="adm-sub">{over[m.file] ? 'Foto kustom' : 'Foto bawaan'}</small>
                {st && <small className={st.err ? 'u-err' : 'adm-ok'}>{st.text}</small>}
                <div className="adm-ctrl">
                  <button
                    type="button"
                    className="adm-btn"
                    onClick={() => {
                      target.current = m;
                      inputRef.current?.click();
                    }}
                  >
                    Ganti foto
                  </button>
                  {over[m.file] && (
                    <button type="button" className="adm-btn danger" onClick={() => reset(m)}>
                      Reset
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
