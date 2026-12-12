/**
 * Reading notes: the questions you asked, kept in the margin so you can ask
 * them again. Stored only in this browser's localStorage (never in backups,
 * never sent anywhere) and removed by "Reset all data".
 */
export const NOTES_KEY = 'folio.notes';
export const MAX_NOTES = 12;

const clean = (q) => String(q || '').replace(/\s+/g, ' ').trim().slice(0, 300);

/** Validate stored notes: newest first, unique questions, at most MAX_NOTES. */
export function parseNotes(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(data)) return [];
  const seen = new Set();
  const out = [];
  for (const n of data) {
    const q = clean(n?.q);
    const key = q.toLowerCase();
    if (!q || seen.has(key)) continue;
    seen.add(key);
    out.push({ q, at: Number.isFinite(n.at) ? n.at : 0 });
    if (out.length >= MAX_NOTES) break;
  }
  return out;
}

/** Add a question to the top of the notes (moving it up if it was already there). */
export function addNote(notes, question, now = Date.now()) {
  const q = clean(question);
  if (!q) return notes;
  const key = q.toLowerCase();
  return [{ q, at: now }, ...notes.filter((n) => n.q.toLowerCase() !== key)].slice(0, MAX_NOTES);
}

export function removeNote(notes, question) {
  const key = clean(question).toLowerCase();
  return notes.filter((n) => n.q.toLowerCase() !== key);
}

export function loadNotes(storage = globalThis.localStorage) {
  try {
    return parseNotes(storage?.getItem(NOTES_KEY) ?? null);
  } catch {
    return [];
  }
}

export function saveNotes(notes, storage = globalThis.localStorage) {
  try {
    if (notes.length) storage?.setItem(NOTES_KEY, JSON.stringify(notes));
    else storage?.removeItem(NOTES_KEY);
  } catch {
    /* storage full or unavailable - notes just won't persist */
  }
}

export function clearNotes(storage = globalThis.localStorage) {
  saveNotes([], storage);
}

/**
 * Plain-text answer with its footnotes, for "Copy with sources":
 * the answer as written, then each cited source on its own line.
 */
export function answerWithFootnotes(text, sources = [], cited = []) {
  const body = String(text || '').trim();
  const used = sources.filter((s) => cited.includes(s.n));
  if (!used.length) return body;
  return `${body}\n\nSources\n${used.map((s) => `[${s.n}] ${s.label}`).join('\n')}`;
}
