import { describe, it, expect } from 'vitest';
import { cosine, dot, norm, normalize, topKIndices, vectorToBase64, base64ToVector, previewVector } from '../src/lib/vector.js';
import { tokenize, stem, buildIndex, bm25Search } from '../src/lib/keyword.js';
import { semanticSearch, keywordSearch, hybridSearch, retrieve, isRelevant, scoreLabel, vectorChunks } from '../src/lib/search.js';
import { CHUNKS, vec } from './fixtures/corpus.js';

describe('vector maths', () => {
  it('cosine similarity', () => {
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1, 6);
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0, 6);
    expect(cosine([1, 0], [-1, 0])).toBeCloseTo(-1, 6);
    expect(cosine([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 6); // scale-invariant
    expect(cosine([3, 4], [4, 3])).toBeCloseTo(24 / 25, 6);
    expect(cosine([0, 0], [1, 1])).toBe(0);
    expect(cosine([1, 2], [1, 2, 3])).toBe(0);
    expect(cosine(null, [1])).toBe(0);
  });
  it('dot, norm, normalize, topK', () => {
    expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
    expect(norm([3, 4])).toBe(5);
    const n = normalize(new Float32Array([3, 4]));
    expect(n[0]).toBeCloseTo(0.6, 6);
    expect(n[1]).toBeCloseTo(0.8, 6);
    expect(Array.from(normalize([0, 0]))).toEqual([0, 0]);
    expect(topKIndices([0.1, 0.9, 0.5, 0.9], 3)).toEqual([1, 3, 2]);
  });
  it('base64 round trip and preview', () => {
    const v = new Float32Array([0.5, -1.25, 3e-7, 42]);
    const back = base64ToVector(vectorToBase64(v));
    expect(Array.from(back)).toEqual(Array.from(v));
    expect(() => base64ToVector('AAA=')).toThrow();
    expect(previewVector(new Float32Array([0.1, -0.2, 0.3]), 2)).toBe('[ 0.1000, -0.2000, … ]');
    expect(previewVector(null)).toBe('');
  });
});

describe('keyword search (BM25)', () => {
  it('tokenizes with stop words removed and light stemming', () => {
    expect(tokenize('How do I reset the Wi-Fi router?')).toEqual(['reset', 'wifi', 'wi', 'fi', 'router']);
    expect(tokenize('Policies, policy; running runs ran')).toEqual(['policy', 'policy', 'run', 'run', 'ran']);
    expect(tokenize('Café 2024 a')).toEqual(['cafe', '2024']);
    expect(stem('boxes')).toBe('box');
    expect(stem('class')).toBe('class');
    expect(stem('status')).toBe('status');
  });
  it('ranks rarer and more frequent matches higher', () => {
    const idx = buildIndex([
      { id: 'a', text: 'the router has a reset button' },
      { id: 'b', text: 'router router router manual' },
      { id: 'c', text: 'battery care and charging' },
    ]);
    const r = bm25Search(idx, 'router reset');
    expect(r.map((x) => x.id)).toEqual(['a', 'b']);
    expect(r[0].matched).toEqual(['router', 'reset']);
    expect(r[0].coverage).toBe(1);
    expect(bm25Search(idx, 'zebra')).toEqual([]);
    expect(bm25Search(idx, 'the and')).toEqual([]); // stop words only
  });
});

describe('semantic, keyword and hybrid retrieval with fixed vectors', () => {
  const q = vec({ wifi: 1, reset: 0.6 });
  it('semantic search orders by cosine similarity and respects top-k', () => {
    const r = semanticSearch(q, CHUNKS, { topK: 2, modelId: 'test' });
    expect(r.map((x) => x.chunk.id)).toEqual(['wifi-reset', 'wifi-setup']);
    expect(r[0].score).toBeGreaterThan(r[1].score);
    expect(r[0].score).toBeCloseTo(1, 3);
  });
  it('ignores chunks without vectors or from another model', () => {
    expect(vectorChunks(CHUNKS, 'test').map((c) => c.id)).not.toContain('no-vector');
    expect(vectorChunks(CHUNKS, 'test').map((c) => c.id)).not.toContain('other-model');
    expect(semanticSearch(null, CHUNKS)).toEqual([]);
  });
  it('keyword search finds exact terms the vectors miss', () => {
    const r = keywordSearch('SKU-4471 warranty', CHUNKS, { topK: 3 });
    expect(r[0].chunk.id).toBe('warranty');
    expect(r.every((x) => x.score > 0)).toBe(true);
  });
  it('hybrid fuses both rankings with reciprocal rank fusion', () => {
    const r = hybridSearch(q, 'reset wifi router', CHUNKS, { topK: 3, modelId: 'test' });
    expect(r[0].chunk.id).toBe('wifi-reset');
    expect(r[0].semanticRank).toBe(1);
    expect(r[0].keywordRank).toBe(1);
    expect(r[0].score).toBeCloseTo(2 / 61, 6);
    // A passage found only by keywords still appears, with a null semantic score.
    const kwOnly = hybridSearch(vec({ battery: 1 }), 'SKU-4471', CHUNKS, { topK: 10, modelId: 'test' }).find((x) => x.chunk.id === 'warranty');
    expect(kwOnly.keyword).toBeGreaterThan(0);
    expect(scoreLabel(r[0], 'hybrid')).toMatch(/similarity 1\.000 · BM25 \d+\.\d\d \(fused 0\.0328\)/);
    expect(scoreLabel({ score: 0.81234 }, 'semantic')).toBe('similarity 0.812');
    expect(scoreLabel({ score: 3.14159 }, 'keyword')).toBe('BM25 3.14');
  });
  it('relevance rules per mode', () => {
    expect(isRelevant({ score: 0.6 }, 'semantic', 0.5)).toBe(true);
    expect(isRelevant({ score: 0.4 }, 'semantic', 0.5)).toBe(false);
    expect(isRelevant({ score: 0.1 }, 'keyword', 0.5)).toBe(true);
    expect(isRelevant({ semantic: 0.2, keyword: null }, 'hybrid', 0.5)).toBe(false);
    expect(isRelevant({ semantic: 0.2, keyword: 1.2 }, 'hybrid', 0.5)).toBe(true);
    expect(isRelevant({ semantic: 0.7, keyword: null }, 'hybrid', 0.5)).toBe(true);
  });
  it('retrieve reports "nothing found" for an off-topic question', () => {
    const off = retrieve({ mode: 'semantic', query: 'volcano eruption', queryVec: vec({ volcano: 1 }), chunks: CHUNKS, topK: 3, minScore: 0.5, modelId: 'test' });
    expect(off.results.length).toBe(3); // still shows the closest passages
    expect(off.found).toBe(false);
    expect(off.relevant).toEqual([]);
    const on = retrieve({ mode: 'semantic', query: 'wifi', queryVec: q, chunks: CHUNKS, topK: 3, minScore: 0.5, modelId: 'test' });
    expect(on.found).toBe(true);
    expect(on.relevant.every((r) => r.score >= 0.5)).toBe(true);
  });
  it('falls back to keyword search when there is no query vector', () => {
    const r = retrieve({ mode: 'hybrid', query: 'warranty', queryVec: null, chunks: CHUNKS, topK: 3, minScore: 0.5 });
    expect(r.mode).toBe('keyword');
    expect(r.found).toBe(true);
    expect(r.results[0].chunk.id).toBe('warranty');
    const none = retrieve({ mode: 'keyword', query: 'volcano', chunks: CHUNKS, topK: 3, minScore: 0.5 });
    expect(none.found).toBe(false);
  });
});
