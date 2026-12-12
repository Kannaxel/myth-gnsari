export type Preset = "hemat" | "seimbang";
export type Limits = { maxDim: number; targetKB: number };

export const PRESETS: Record<Preset, Limits & { label: string }> = {
  hemat: { label: "Hemat (maks 1280px, ~200 KB)", maxDim: 1280, targetKB: 200 },
  seimbang: {
    label: "Seimbang (maks 1600px, ~350 KB)",
    maxDim: 1600,
    targetKB: 350,
  },
};

/** Batas khusus untuk upload admin. */
export const ADMIN_LIMITS: Record<"sorotan" | "member", Limits> = {
  sorotan: { maxDim: 1600, targetKB: 350 },
  member: { maxDim: 900, targetKB: 150 },
};

/** Batas bucket Supabase adalah 1 MB; sisakan sedikit ruang. */
const HARD_LIMIT = 950 * 1024;

export type Compressed = {
  blob: Blob;
  width: number;
  height: number;
  type: string;
  ext: string;
};

function toBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

let cachedType: "image/webp" | "image/jpeg" | null = null;

/**
 * Cek format yang benar-benar bisa disimpan browser. Safari (iPhone/iPad) tidak bisa menyimpan WebP:
 * toBlob() diam-diam memberi PNG yang ukurannya sangat besar dan mengabaikan kualitas.
 * Jadi kalau WebP tidak didukung, pakai JPEG.
 */
async function pickType(): Promise<"image/webp" | "image/jpeg"> {
  if (cachedType) return cachedType;
  const probe = document.createElement("canvas");
  probe.width = probe.height = 2;
  const b = await toBlob(probe, "image/webp", 0.8);
  cachedType = b && b.type === "image/webp" ? "image/webp" : "image/jpeg";
  return cachedType;
}

/**
 * Kompres gambar sepenuhnya di browser (tanpa server):
 * 1) perkecil dimensi sampai batas maxDim, 2) turunkan kualitas bertahap,
 * 3) kalau masih di atas target, perkecil dimensi lagi lalu ulangi.
 * Orientasi EXIF (foto HP) dibaca otomatis supaya hasilnya tidak miring.
 */
export async function compressImage(
  file: File,
  limits: Preset | Limits = "hemat",
): Promise<Compressed> {
  const { maxDim, targetKB } =
    typeof limits === "string" ? PRESETS[limits] : limits;
  const targetBytes = targetKB * 1024;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(
      "Format foto tidak bisa dibaca browser. Gunakan JPG, PNG, atau WebP.",
    );
  }

  const type = await pickType();
  let scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Browser tidak mendukung kompresi gambar.");
  }

  let best: Blob | null = null;
  let w = 0;
  let h = 0;

  for (let round = 0; round < 6; round++) {
    w = Math.max(1, Math.round(bitmap.width * scale));
    h = Math.max(1, Math.round(bitmap.height * scale));
    canvas.width = w;
    canvas.height = h;
    if (type === "image/jpeg") {
      // JPEG tidak punya transparansi; tanpa ini latar PNG transparan jadi hitam.
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, w, h);

    for (const q of [0.85, 0.78, 0.7, 0.62, 0.54, 0.46, 0.4]) {
      const blob = await toBlob(canvas, type, q);
      // Abaikan hasil dengan format lain (mis. PNG): kualitasnya tidak bisa diatur.
      if (!blob || blob.type !== type) continue;
      best = blob;
      if (blob.size <= targetBytes) break;
    }
    if (best && best.size <= targetBytes) break;
    scale *= 0.82;
  }
  bitmap.close();

  if (!best) throw new Error("Gagal mengompres foto di browser ini.");

  // Jika file asli sudah lebih kecil dari hasil kompresi, pakai file asli.
  const canKeepOriginal =
    file.size <= best.size && /^image\/(jpeg|webp)$/.test(file.type);
  if (canKeepOriginal && file.size <= HARD_LIMIT) {
    return {
      blob: file,
      width: w,
      height: h,
      type: file.type,
      ext: file.type === "image/webp" ? "webp" : "jpg",
    };
  }

  if (best.size > HARD_LIMIT) {
    throw new Error(
      "Foto tidak bisa dikecilkan sampai di bawah 1 MB. Coba foto lain.",
    );
  }

  return {
    blob: best,
    width: w,
    height: h,
    type,
    ext: type === "image/webp" ? "webp" : "jpg",
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
