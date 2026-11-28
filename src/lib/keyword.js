/**
 * Keyword search with BM25, the classic ranking formula used by search
 * engines: a passage scores higher when it contains the query's words,
 * especially rare words, and is not padded with lots of other text.
 */

const STOP = new Set(
  (
    'a an and are as at be been but by can could did do does for from had has have how i if in into is it its me my no not of on or our ' +
    'should so than that the their them then there these they this those to was we were what when where which who whom why will with would ' +
    'you your about after all also any before between both each few more most other over same some such through under until up very just'
  ).split(' ')
);

/** Light suffix stripping so "policies"/"policy" and "running"/"run" meet. */
export function stem(w) {
  if (w.length <= 3) return w;
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith('sses')) return w.slice(0, -2);
  if (w.endsWith('ing') && w.length > 5) {
    const s = w.slice(0, -3);
    return /(.)\1$/.test(s) && !/[lsz]$/.test(s) ? s.slice(0, -1) : s;
  }
  if (w.endsWith('ed') && w.length > 4) {
    const s = w.slice(0, -2);
    return /(.)\1$/.test(s) && !/[lsz]$/.test(s) ? s.slice(0, -1) : s;
  }
  if (w.endsWith('es') && /(?:sh|ch|x|z|ss)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) return w.slice(0, -1);
  return w;
}

/**
 * Lower-case words (letters/digits in any script), stop words removed,
 * stemmed. Hyphenated words count as the joined word and each part, so
 * "Wi-Fi" matches "wifi", "wi-fi" and "Wi Fi".
 */
export function tokenize(text) {
  const raw = String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu);
  if (!raw) return [];
  const words = [];
  for (const w of raw) {
    if (w.includes('-')) words.push(w.replace(/-/g, ''), ...w.split('-'));
    else words.push(w);
  }
  return words.filter((w) => !STOP.has(w) && (w.length > 1 || /\d/.test(w))).map(stem);
}

/**
 * Build a BM25 index.
 * @param {{ id: string, text: string }[]} docs
 */
export function buildIndex(docs) {
  const df = new Map();
  const rows = docs.map((d) => {
    const terms = tokenize(d.text);
    const tf = new Map();
    for (const t of terms) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    return { id: d.id, tf, len: terms.length };
  });
  const avgdl = rows.length ? rows.reduce((n, r) => n + r.len, 0) / rows.length : 0;
  return { df, rows, avgdl, n: rows.length };
}

/**
 * Score every document for a query. Returns [{ id, score, matched }] for
 * documents with at least one query term, best first.
 */
export function bm25Search(index, query, { k1 = 1.2, b = 0.75 } = {}) {
  const qTerms = [...new Set(tokenize(query))];
  if (!qTerms.length || !index.n) return [];
  const idf = new Map(qTerms.map((t) => [t, Math.log(1 + (index.n - (index.df.get(t) || 0) + 0.5) / ((index.df.get(t) || 0) + 0.5))]));
  const out = [];
  for (const r of index.rows) {
    let score = 0;
    const matched = [];
    for (const t of qTerms) {
      const f = r.tf.get(t);
      if (!f) continue;
      matched.push(t);
      const denom = f + k1 * (1 - b + (b * r.len) / (index.avgdl || 1));
      score += idf.get(t) * ((f * (k1 + 1)) / denom);
    }
    if (score > 0) out.push({ id: r.id, score, matched, coverage: matched.length / qTerms.length });
  }
  out.sort((x, y) => y.score - x.score);
  return out;
}
