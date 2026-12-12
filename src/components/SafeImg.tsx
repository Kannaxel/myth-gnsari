'use client';

import { useState, type ImgHTMLAttributes } from 'react';

/** Gambar yang hilang sendiri jika file-nya belum ada (pengganti onerror="this.remove()"). */
export default function SafeImg(props: ImgHTMLAttributes<HTMLImageElement>) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt={props.alt ?? ''} onError={() => setFailed(true)} />;
}
