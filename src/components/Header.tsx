'use client';

import { useState } from 'react';

const links = [
  ['#tentang', 'Tentang'],
  ['#kegiatan', 'Kegiatan'],
  ['#anggota', 'Anggota'],
  ['#galeri', 'Galeri'],
  ['#agenda', 'Agenda'],
  ['#Instagram', 'Instagram'],
];

export default function Header() {
  const [open, setOpen] = useState(false);

  return (
    <header>
      <div className="wrap">
        <a className="brand" href="#top" onClick={() => setOpen(false)}>
          <img src="/LOGO/LOGO.PNG" alt="Logo Muaythai Gunungsari" />
          <span>Muaythai Gunungsari</span>
        </a>

        <button
          className={`menu-toggle${open ? ' active' : ''}`}
          aria-label={open ? 'Tutup Menu' : 'Buka Menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>

        <nav id="navMenu" className={open ? 'active' : ''}>
          {links.map(([href, label]) => (
            <a key={href} href={href} onClick={() => setOpen(false)}>
              {label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
