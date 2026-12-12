export type Preset = 'hemat' | 'seimbang';
export type Limits = { maxDim: number; targetKB: number };

export const PRESETS: Record<Preset, Limits & { label: string }> = {
  hemat: { label: 'Hemat (maks 1280px, ~200 KB)', maxDim: 1280, targetKB: 200 },
  seimbang: { label: 'Seimbang (maks 1600px, ~350 KB)', maxDim: 1600, targetKB: 350 },
};

/** Batas khusus untuk upload admin. */
export const ADMIN_LIMITS: Record<'sorotan' | 'member', Limits> = {
  sorotan: { maxDim: 1600, targetKB: 350 },
  member: { maxDim: 900, targetKB: 150 },
};

export type Compressed = {
  blob: Blob;
  width: number;
  height: number;
  type: string;
  ext: string;
};

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Kompres gambar sepenuhnya di browser (tanpa server):
 * 1) perkecil dimensi sampai batas maxDim, 2) turunkan kualitas bertahap,
 * 3) kalau masih di atas target, perkecil dimensi lagi lalu ulangi.
 * Orientasi EXIF (foto HP) dibaca otomatis supaya hasilnya tidak miring.
 */
export async function compressImage(file: File, limits: Preset | Limits = 'hemat'): Promise<Compressed> {
  const { maxDim, targetKB } = typeof limits === 'string' ? PRESETS[limits] : limits;
  const targetBytes = targetKB * 1024;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Format foto tidak bisa dibaca browser. Gunakan JPG, PNG, atau WebP.');
  }

  let scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung kompresi gambar.');

  // WebP jauh lebih kecil dari JPEG; fallback ke JPEG jika browser tidak bisa menyimpan WebP.
  let type = 'image/webp';
  let best: Blob | null = null;
  let w = 0;
  let h = 0;

  for (let round = 0; round < 4; round++) {
    w = Math.max(1, Math.round(bitmap.width * scale));
    h = Math.max(1, Math.round(bitmap.height * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);

    for (const q of [0.85, 0.78, 0.7, 0.62, 0.54, 0.46]) {
      let blob = await toBlob(canvas, type, q);
      if (blob && blob.type !== type) {
        type = blob.type || 'image/jpeg';
      }
      if (!blob) {
        type = 'image/jpeg';
        blob = await toBlob(canvas, type, q);
      }
      if (!blob) continue;
      best = blob;
      if (blob.size <= targetBytes) break;
    }
    if (best && best.size <= targetBytes) break;
    scale *= 0.82;
  }
  bitmap.close();

  if (!best) throw new Error('Gagal mengompres foto.');

  // Jika hasil kompresi malah lebih besar dari file asli (jarang terjadi), pakai file asli
  // selama masih di bawah batas bucket (1 MB).
  const canKeepOriginal = file.size <= best.size && /^image\/(jpeg|webp|png)$/.test(file.type);
  if (canKeepOriginal && file.size <= 1024 * 1024) {
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    return { blob: file, width: w, height: h, type: file.type, ext };
  }

  return { blob: best, width: w, height: h, type, ext: type === 'image/webp' ? 'webp' : 'jpg' };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
