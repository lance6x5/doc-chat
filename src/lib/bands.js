/**
 * Paperback band colours. Every document gets its own band colour, picked
 * from its id so it stays the same across visits and devices (nothing is
 * stored). The colours themselves live in styles.css as --band-0 … --band-7.
 */
export const BAND_COUNT = 8;

/** Stable band index (0 … BAND_COUNT-1) for a document id. */
export function bandIndex(id) {
  const s = String(id ?? '');
  let h = 2166136261; // FNV-1a
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % BAND_COUNT;
}

/** CSS custom-property reference for a document's band colour. */
export function bandVar(id) {
  return `var(--band-${bandIndex(id)})`;
}

/** Inline style that sets --band for a document (used by spines, covers and footnote marks). */
export function bandStyle(id) {
  return { '--band': bandVar(id) };
}

/** Spines show the title without the file extension or the sample prefix, so more of it fits. */
export function spineTitle(name) {
  return String(name || '')
    .replace(/^Sample - /, '')
    .replace(/\.(pdf|docx|md|markdown|txt|text)$/i, '');
}
