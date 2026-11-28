/**
 * Vector maths for semantic search. Embeddings are Float32Arrays (384
 * numbers for the bundled models). Cosine similarity measures the angle
 * between two vectors: 1 = same direction (same meaning), 0 = unrelated.
 */

export function dot(a, b) {
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}

export function norm(a) {
  return Math.sqrt(dot(a, a));
}

/** Cosine similarity in [-1, 1]; 0 when either vector is all zeros or the lengths differ. */
export function cosine(a, b) {
  if (!a || !b || a.length !== b.length || !a.length) return 0;
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return 0;
  return dot(a, b) / (na * nb);
}

/** Unit-length copy (Float32Array). */
export function normalize(a) {
  const n = norm(a);
  const out = new Float32Array(a.length);
  if (!n) return out;
  for (let i = 0; i < a.length; i++) out[i] = a[i] / n;
  return out;
}

/** Indices of the k largest values, largest first (stable for ties). */
export function topKIndices(values, k) {
  const idx = values.map((v, i) => i);
  idx.sort((x, y) => values[y] - values[x] || x - y);
  return idx.slice(0, Math.max(0, k));
}

/** Float32Array <-> base64 (compact JSON backups). */
export function vectorToBase64(vec) {
  const bytes = new Uint8Array(vec.buffer, vec.byteOffset, vec.byteLength);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function base64ToVector(b64) {
  const bin = atob(String(b64 || ''));
  if (bin.length % 4) throw new Error('Invalid vector data');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

/** Short preview for the learning panel: "[0.0123, -0.0456, … ] (384 numbers)". */
export function previewVector(vec, n = 8) {
  if (!vec?.length) return '';
  const head = Array.from(vec.slice(0, n), (v) => (v >= 0 ? ' ' : '') + v.toFixed(4)).join(', ');
  return `[${head}${vec.length > n ? ', …' : ''} ]`;
}
