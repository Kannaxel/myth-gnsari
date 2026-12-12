'use client';

import { useEffect, useState } from 'react';
import { members } from '@/lib/data';
import { getSupabase } from '@/lib/supabase';
import SafeImg from './SafeImg';

export default function MemberGrid() {
  const supabase = getSupabase();
  // null = masih memuat (foto belum ditampilkan supaya tidak berkedip dari foto lama ke foto baru)
  const [over, setOver] = useState<Record<string, string> | null>(supabase ? null : {});

  useEffect(() => {
    if (!supabase) return;
    supabase
      .from('member_photos')
      .select('member_key, url')
      .then(({ data }) => {
        const map: Record<string, string> = {};
        data?.forEach((r) => {
          map[r.member_key] = r.url;
        });
        setOver(map);
      });
  }, [supabase]);

  return (
    <div className="members">
      {members.map((m, i) => {
        const src = over?.[m.file] ?? `/MEMBER/${m.file}`;
        return (
          <div className="member" key={m.file}>
            <div className="m-photo">
              {over && (
                <SafeImg key={src} src={src} alt={`Foto Anggota ${String(i + 1).padStart(2, '0')}`} loading="lazy" />
              )}
            </div>
            <div className="m-info">
              <strong>{m.name}</strong>
              <span>{m.ig}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
