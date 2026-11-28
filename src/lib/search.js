/**
 * Retrieval: semantic (cosine similarity of embeddings), keyword (BM25) and
 * hybrid (both lists merged with Reciprocal Rank Fusion). Pure functions:
 * the caller passes the chunks (from IndexedDB) and, for semantic/hybrid,
 * the question's embedding.
 */
import { cosine } from './vector.js';
import { buildIndex, bm25Search } from './keyword.js';
import { embeddingText } from './chunking.js';

export const SEARCH_MODES = ['semantic', 'keyword', 'hybrid'];
export const DEFAULT_TOP_K = 5;
export const RRF_K = 60;

/** Chunks that have a usable vector for the given model. */
export function vectorChunks(chunks, modelId) {
  return chunks.filter((c) => c.vector && c.vector.length && (!modelId || c.model === modelId));
}

/** [{ chunk, score }] best first. Only chunks embedded with the same model are comparable. */
export function semanticSearch(queryVec, chunks, { topK = DEFAULT_TOP_K, modelId } = {}) {
  if (!queryVec?.length) return [];
  const scored = vectorChunks(chunks, modelId).map((chunk) => ({ chunk, score: cosine(queryVec, chunk.vector) }));
  scored.sort((a, b) => b.score - a.score || a.chunk.index - b.chunk.index);
  return scored.slice(0, topK);
}

/** [{ chunk, score, matched, coverage }] best first; only chunks containing a query word. */
export function keywordSearch(query, chunks, { topK = DEFAULT_TOP_K, index } = {}) {
  const idx = index || buildIndex(chunks.map((c) => ({ id: c.id, text: embeddingText(c) })));
  const byId = new Map(chunks.map((c) => [c.id, c]));
  return bm25Search(idx, query)
    .slice(0, topK)
    .map((r) => ({ chunk: byId.get(r.id), score: r.score, matched: r.matched, coverage: r.coverage }));
}

/**
 * Hybrid: run both searches over a deeper list, then fuse by rank:
 * fused = Σ 1 / (RRF_K + rank). A passage that ranks well in both wins.
 */
export function hybridSearch(queryVec, query, chunks, { topK = DEFAULT_TOP_K, modelId, depth = 50 } = {}) {
  const sem = semanticSearch(queryVec, chunks, { topK: depth, modelId });
  const kw = keywordSearch(query, chunks, { topK: depth });
  const map = new Map();
  const get = (chunk) => {
    if (!map.has(chunk.id)) map.set(chunk.id, { chunk, score: 0, semantic: null, keyword: null, semanticRank: null, keywordRank: null, matched: [] });
    return map.get(chunk.id);
  };
  sem.forEach((r, i) => {
    const e = get(r.chunk);
    e.semantic = r.score;
    e.semanticRank = i + 1;
    e.score += 1 / (RRF_K + i + 1);
  });
  kw.forEach((r, i) => {
    const e = get(r.chunk);
    e.keyword = r.score;
    e.keywordRank = i + 1;
    e.matched = r.matched;
    e.score += 1 / (RRF_K + i + 1);
  });
  return [...map.values()].sort((a, b) => b.score - a.score || a.chunk.index - b.chunk.index).slice(0, topK);
}

/**
 * Is a result relevant enough to hand to the language model?
 *  - semantic: similarity at or above the model's cut-off
 *  - keyword: contains at least one query word (every keyword result does)
 *  - hybrid: either of the above
 */
export function isRelevant(result, mode, minScore) {
  if (mode === 'keyword') return result.score > 0;
  if (mode === 'semantic') return result.score >= minScore;
  return (result.semantic != null && result.semantic >= minScore) || (result.keyword != null && result.keyword > 0);
}

/**
 * Run the chosen search and decide whether anything relevant was found.
 * @returns {{ results: object[], relevant: object[], found: boolean }}
 */
export function retrieve({ mode = 'hybrid', query, queryVec, chunks, topK = DEFAULT_TOP_K, minScore = 0.5, modelId }) {
  let results;
  if (mode === 'keyword' || !queryVec?.length) results = keywordSearch(query, chunks, { topK });
  else if (mode === 'semantic') results = semanticSearch(queryVec, chunks, { topK, modelId });
  else results = hybridSearch(queryVec, query, chunks, { topK, modelId });
  const effective = mode !== 'keyword' && !queryVec?.length ? 'keyword' : mode;
  const relevant = results.filter((r) => isRelevant(r, effective, minScore));
  return { results, relevant, found: relevant.length > 0, mode: effective };
}

/** Score label for the results list. */
export function scoreLabel(result, mode) {
  if (mode === 'keyword') return `BM25 ${result.score.toFixed(2)}`;
  if (mode === 'semantic') return `similarity ${result.score.toFixed(3)}`;
  const parts = [];
  if (result.semantic != null) parts.push(`similarity ${result.semantic.toFixed(3)}`);
  if (result.keyword != null) parts.push(`BM25 ${result.keyword.toFixed(2)}`);
  return `${parts.join(' · ')} (fused ${result.score.toFixed(4)})`;
}
