// utils/uploadLogo.js
// Uploads a (already compressed) logo and returns its https URL.
//  1. direct to Cloudinary with a signature from our server (skips cPanel for the big request)
//  2. falls back to the old server route if the direct upload is unavailable
// Uses progress-based timeouts instead of one fixed limit, and retries network failures.
import { API_BASE_URL } from '../config';

const STALL_MS = 30000;     // abort only if no bytes move for 30s while sending
const PROCESS_MS = 60000;   // time allowed for the server to answer after the last byte
const RETRIES = 2;

const fail = (message, extra = {}) => Object.assign(new Error(message), extra);

const xhrUpload = (url, form, onProgress) =>
  new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let timer;
    const arm = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => { xhr.abort(); reject(fail('Upload stalled.', { retry: true })); }, ms);
    };

    xhr.open('POST', url);
    xhr.upload.onprogress = (e) => {
      arm(STALL_MS);
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.upload.onload = () => arm(PROCESS_MS);
    xhr.onerror = () => { clearTimeout(timer); reject(fail('Network error.', { retry: true })); };
    xhr.onload = () => {
      clearTimeout(timer);
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(data);
      const msg = data?.message || data?.error?.message
        || (xhr.status === 413 ? 'This file is too large for the server.' : `Upload failed (${xhr.status}).`);
      reject(fail(msg, { status: xhr.status, retry: xhr.status >= 500 }));
    };

    arm(STALL_MS);
    xhr.send(form);
  });

const withRetry = async (fn) => {
  let err;
  for (let i = 0; i <= RETRIES; i++) {
    try { return await fn(); } catch (e) {
      err = e;
      if (!e.retry || i === RETRIES) break;
      await new Promise((r) => setTimeout(r, 800 * 2 ** i));
    }
  }
  throw err;
};

const getSignature = async (kind) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`${API_BASE_URL}/uploads/apparel-logo/sign?kind=${encodeURIComponent(kind)}`, { method: 'POST', signal: ctrl.signal });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) throw fail('Could not start upload.', { status: res.status });
    return data;
  } finally {
    clearTimeout(t);
  }
};

const direct = async (file, onProgress,kind) => {
  const sig = await getSignature(kind);
  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sig.apiKey);
  form.append('timestamp', sig.timestamp);
  form.append('folder', sig.folder);
  form.append('signature', sig.signature);
  const data = await xhrUpload(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, form, onProgress);
  if (!data?.secure_url) throw fail('Upload failed.');
  return data.secure_url;
};

const viaServer = async (file, onProgress, kind) => {
  const form = new FormData();
  form.append('file', file, file.name);
  form.append('fileName', file.name);
  const data = await xhrUpload(`${API_BASE_URL}/uploads/apparel-logo?kind=${encodeURIComponent(kind)}`, form, onProgress);

  if (!data?.success || !data.url) throw fail(data?.message || 'Upload failed.');
  return data.url;
};

export const uploadLogo = async (file, onProgress, kind = 'apparel') => {
  try {
    return await withRetry(() => direct(file, onProgress, kind));
  } catch (directErr) {
    console.warn('[upload] direct upload failed, using server route:', directErr.message);
    try {
      return await withRetry(() => viaServer(file, onProgress, kind));
    } catch (serverErr) {
      throw fail(serverErr.message || 'Upload failed. Please check your connection and try again.');
    }
  }
};