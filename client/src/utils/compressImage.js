// Shrinks big images before upload so a 15-25 MB logo becomes roughly 1-3 MB.
//  - never hangs: falls back to the original file after TIMEOUT_MS
//  - keeps PNG/WebP transparency; opaque images become WebP or JPEG
//  - works on Safari/iOS, which cannot encode WebP (falls back to PNG/JPEG)
//  - skips SVGs and small files
const MAX_DIM = 2000;                    // same cap the server applies
const TARGET_BYTES = 3 * 1024 * 1024;
const TIMEOUT_MS = 25000;
const ALPHA_TYPES = ['image/png', 'image/webp', 'image/gif'];
const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

const withTimeout = (promise, ms) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('compress timeout')), ms);
    promise.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); }
    );
  });

const decode = async (file) => {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); } catch { /* fall through to <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('decode failed'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
};

const sizeOf = (src) => [src.naturalWidth || src.width, src.naturalHeight || src.height];

// samples a tiny copy of the image: any pixel that is not opaque means it has transparency
const hasAlpha = (src) => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, 64, 64);
  const d = ctx.getImageData(0, 0, 64, 64).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
};

const render = (src, maxDim) => {
  const [sw, sh] = sizeOf(src);
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  canvas.getContext('2d').drawImage(src, 0, 0, canvas.width, canvas.height);
  return canvas;
};

const toBlob = (canvas, type, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality));

// tries the formats in order; skips any the browser silently replaced with PNG
const encode = async (canvas, alpha) => {
  const tries = alpha
    ? [['image/webp', 0.9], ['image/webp', 0.75], ['image/png']]
    : [['image/webp', 0.9], ['image/jpeg', 0.9], ['image/jpeg', 0.75]];
  let best = null;
  for (const [type, quality] of tries) {
    const blob = await toBlob(canvas, type, quality);
    if (!blob || blob.type !== type) continue;
    if (!best || blob.size < best.size) best = blob;
    if (blob.size <= TARGET_BYTES) return blob;
  }
  return best;
};

const run = async (file, maxDim) => {
  const src = await decode(file);
  try {
    const alpha = ALPHA_TYPES.includes(file.type) && hasAlpha(src);
    let best = null;
    for (const dim of [maxDim, 1400, 1000]) {
      const blob = await encode(render(src, dim), alpha);
      if (blob && (!best || blob.size < best.size)) best = blob;
      if (best && best.size <= TARGET_BYTES) break;
    }
    if (!best || best.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, '');
    return new File([best], `${base}.${EXT[best.type] || 'png'}`, { type: best.type });
  } finally {
    if (typeof src.close === 'function') src.close();
  }
};

export const compressImage = async (file, maxDim = MAX_DIM) => {
  if (file.type === 'image/svg+xml' || file.size < 200 * 1024) return file;
  try {
    return await withTimeout(run(file, maxDim), TIMEOUT_MS);
  } catch {
    return file; // can't decode or too slow: send as is and let the size check decide
  }
};