/**
 * Chunking: turns a parsed document (a list of heading / text blocks with
 * page numbers) into overlapping passages of roughly `chunkTokens` tokens.
 *
 * How it works (pure functions, no browser APIs, fully unit-tested):
 *  1. buildDocText() joins every block into one plain-text string and cuts
 *     it into "units" (sentences; very long sentences are cut at word
 *     boundaries). Each unit remembers its character offsets, page number
 *     and the heading path it sits under ("Setup › Wi-Fi").
 *  2. chunkUnits() packs units into chunks until the token budget is full.
 *     The next chunk starts with the last few units of the previous one
 *     (the overlap), so a fact that straddles a boundary is not lost.
 *     A new heading starts a new chunk (once the current one has some
 *     content), so passages rarely mix two sections.
 *
 * "Tokens" are estimated as characters / 4, which is close for English
 * text and good enough for sizing chunks (the embedding model counts real
 * tokens and truncates anything past its limit).
 */

export const CHARS_PER_TOKEN = 4;
export const DEFAULT_CHUNKING = Object.freeze({ chunkTokens: 500, overlapTokens: 75 });
export const LIMITS = Object.freeze({ minChunk: 100, maxChunk: 1000, maxOverlapRatio: 0.5 });

/** Rough token estimate (about 4 characters per token for English). */
export function estimateTokens(text) {
  return Math.ceil(String(text || '').length / CHARS_PER_TOKEN);
}

/** Clamp user-chosen chunk settings to safe values (overlap at most half a chunk). */
export function clampChunking({ chunkTokens, overlapTokens } = {}) {
  let size = Math.round(Number(chunkTokens));
  if (!Number.isFinite(size)) size = DEFAULT_CHUNKING.chunkTokens;
  size = Math.min(LIMITS.maxChunk, Math.max(LIMITS.minChunk, size));
  let overlap = Math.round(Number(overlapTokens));
  if (!Number.isFinite(overlap) || overlap < 0) overlap = 0;
  overlap = Math.min(Math.floor(size * LIMITS.maxOverlapRatio), overlap);
  return { chunkTokens: size, overlapTokens: overlap };
}

const clean = (s) =>
  String(s ?? '')
    .replace(/­/g, '') // soft hyphens
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Split one normalized line of text into sentence spans [start, end) relative
 * to the string. A sentence ends at . ! ? (optionally followed by quotes or
 * brackets) followed by whitespace, or at the end of the string.
 */
export function sentenceSpans(text) {
  const spans = [];
  const re = /[.!?]+["')\]”’]*(?=\s|$)/g;
  let start = 0;
  let m;
  while ((m = re.exec(text))) {
    const end = m.index + m[0].length;
    // Skip common abbreviations and initials ("e.g.", "Dr.", "U.S.") so they don't end a sentence.
    const before = text.slice(start, end);
    if (/(?:\b(?:e\.g|i\.e|etc|vs|Mr|Mrs|Ms|Dr|Prof|St|No|Fig|approx|ca)\.|\b[A-Z]\.)$/.test(before) && end < text.length) continue;
    if (end > start) spans.push([start, end]);
    start = end;
    while (start < text.length && text[start] === ' ') start++;
    re.lastIndex = start;
  }
  if (start < text.length) spans.push([start, text.length]);
  return spans;
}

/** Cut a long span at word boundaries into pieces of at most maxChars (a single huge word is cut hard). */
export function splitLongSpan(text, start, end, maxChars) {
  const out = [];
  let s = start;
  while (end - s > maxChars) {
    let cut = text.lastIndexOf(' ', s + maxChars);
    if (cut <= s) cut = s + maxChars; // one very long "word"
    out.push([s, cut]);
    s = cut;
    while (s < end && text[s] === ' ') s++;
  }
  if (end > s) out.push([s, end]);
  return out;
}

/**
 * Join blocks into one text and cut it into units.
 * @param {{ type: 'heading'|'text', text: string, level?: number, page?: number|null }[]} blocks
 * @param {{ maxUnitTokens?: number }} [opts]
 * @returns {{ text: string, units: { start: number, end: number, tokens: number, page: number|null, heading: string, isHeading: boolean }[] }}
 */
export function buildDocText(blocks, { maxUnitTokens = DEFAULT_CHUNKING.chunkTokens } = {}) {
  const maxChars = Math.max(20, maxUnitTokens * CHARS_PER_TOKEN);
  const trail = []; // heading text by level (1-6)
  const units = [];
  let text = '';
  for (const b of blocks || []) {
    const t = clean(b?.text);
    if (!t) continue;
    const page = Number.isFinite(b.page) ? b.page : null;
    if (text) text += b.type === 'heading' ? '\n\n' : '\n';
    const base = text.length;
    text += t;
    if (b.type === 'heading') {
      const level = Math.min(6, Math.max(1, Number(b.level) || 1));
      trail.length = level - 1;
      trail[level - 1] = t.length > 120 ? `${t.slice(0, 117)}…` : t;
      const heading = trail.filter(Boolean).join(' › ');
      for (const [s, e] of splitLongSpan(t, 0, t.length, maxChars)) {
        units.push({ start: base + s, end: base + e, tokens: estimateTokens(t.slice(s, e)), page, heading, isHeading: true });
      }
      continue;
    }
    const heading = trail.filter(Boolean).join(' › ');
    for (const [s0, e0] of sentenceSpans(t)) {
      for (const [s, e] of splitLongSpan(t, s0, e0, maxChars)) {
        units.push({ start: base + s, end: base + e, tokens: estimateTokens(t.slice(s, e)), page, heading, isHeading: false });
      }
    }
  }
  return { text, units };
}

/**
 * Pack units into overlapping chunks.
 * @returns {{ index: number, start: number, end: number, text: string, tokens: number, page: number|null, pageEnd: number|null, heading: string }[]}
 */
export function chunkUnits(text, units, settings = DEFAULT_CHUNKING) {
  const { chunkTokens, overlapTokens } = clampChunking(settings);
  const minFlush = Math.ceil(chunkTokens * 0.25);
  const chunks = [];
  let cur = [];
  let curTok = 0;
  let lastEmittedEnd = -1;

  const emit = () => {
    if (!cur.length) return;
    const first = cur[0];
    const last = cur[cur.length - 1];
    if (last.end <= lastEmittedEnd) return; // nothing new (only overlap left)
    const body = cur.find((u) => !u.isHeading) || first;
    const chunkText = text.slice(first.start, last.end);
    chunks.push({
      index: chunks.length,
      start: first.start,
      end: last.end,
      text: chunkText,
      tokens: estimateTokens(chunkText),
      page: first.page,
      pageEnd: last.page,
      heading: body.heading || first.heading || '',
    });
    lastEmittedEnd = last.end;
  };

  // Tokens of the text from unit a's start to unit b's end (includes the spaces/newlines between units).
  const span = (a, b) => estimateTokens(text.slice(a.start, b.end));

  const overlapTail = () => {
    if (!overlapTokens) return [];
    const last = cur[cur.length - 1];
    let i = cur.length;
    while (i > 1 && span(cur[i - 1], last) <= overlapTokens) i--;
    return cur.slice(i);
  };

  for (const u of units) {
    if (u.isHeading && cur.length && curTok >= minFlush) {
      emit();
      cur = [];
      curTok = 0;
    }
    if (cur.length && span(cur[0], u) > chunkTokens) {
      emit();
      cur = overlapTail();
      if (cur.length && span(cur[0], u) > chunkTokens) cur = [];
    }
    cur.push(u);
    curTok = span(cur[0], u);
  }
  emit();
  return chunks;
}

/** Blocks -> { text, chunks } in one call. */
export function chunkDocument(blocks, settings = DEFAULT_CHUNKING) {
  const s = clampChunking(settings);
  const { text, units } = buildDocText(blocks, { maxUnitTokens: s.chunkTokens });
  return { text, chunks: chunkUnits(text, units, s) };
}

/** The text that is actually embedded for a chunk: its heading path as context, then the passage. */
export function embeddingText(chunk) {
  const h = String(chunk?.heading || '').trim();
  const t = String(chunk?.text || '');
  if (!h || t.startsWith(h.split(' › ').pop())) return t;
  return `${h}\n${t}`;
}

/** "page 3", "pages 3–4" or "" */
export function pageLabel(chunk) {
  if (!Number.isFinite(chunk?.page)) return '';
  if (Number.isFinite(chunk.pageEnd) && chunk.pageEnd !== chunk.page) return `pages ${chunk.page}–${chunk.pageEnd}`;
  return `page ${chunk.page}`;
}
