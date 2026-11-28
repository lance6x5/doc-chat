import { describe, it, expect } from 'vitest';
import { migrateSettings, DEFAULT_SETTINGS, effectiveMinScore, effectiveModel, withProviderValue } from '../src/lib/settings.js';
import { parseHash, href } from '../src/lib/router.js';
import { buildCsp, CONNECT_SRC, MODEL_HOSTS, WEBLLM_LIB_HOSTS } from '../src/lib/csp.js';
import { buildBackup, parseBackup, makeChunkRecords, makeCollection, splitVectors, docIndexState, DEFAULT_COLLECTION_NAME } from '../src/lib/library.js';
import { repoFromCacheUrl, groupCacheEntries } from '../src/lib/modelCache.js';
import { EMBED_MODELS, LLM_MODELS, getEmbedModel, getLlmModel, llmVariant, webllmAppConfig, WEBLLM_LIB_BASE, WEBLLM_LIB_COMMIT, sizeLabel } from '../src/lib/models.js';
import { ortFiles } from '../src/lib/ort.js';
import { createProgressTracker, formatBytes } from '../src/lib/progress.js';
import { FAQ, faqJsonLd } from '../src/lib/faq.js';
import { chunkDocument } from '../src/lib/chunking.js';

describe('settings', () => {
  it('defaults and validation', () => {
    expect(migrateSettings(null)).toEqual(DEFAULT_SETTINGS);
    const s = migrateSettings({ embedModel: 'nope', backend: 'gpu', chunkTokens: 5000, overlapTokens: 900, searchMode: 'magic', topK: 50, answerMode: 'x', llmModel: 'y', minScore: 3, maxTokens: -1 });
    expect(s.embedModel).toBe('bge-small');
    expect(s.backend).toBe('auto');
    expect(s.chunkTokens).toBe(1000);
    expect(s.overlapTokens).toBe(500);
    expect(s.searchMode).toBe('hybrid');
    expect(s.topK).toBe(5);
    expect(s.answerMode).toBe('search');
    expect(s.llmModel).toBe('qwen2.5-0.5b');
    expect(s.minScore).toBe(null);
    const ok = migrateSettings({ embedModel: 'minilm', backend: 'wasm', chunkTokens: 300, overlapTokens: 50, searchMode: 'keyword', topK: 8, answerMode: 'byok', minScore: 0.42, webllmAccepted: true, showPipeline: true });
    expect(ok).toMatchObject({ embedModel: 'minilm', backend: 'wasm', chunkTokens: 300, overlapTokens: 50, searchMode: 'keyword', topK: 8, answerMode: 'byok', minScore: 0.42, webllmAccepted: true, showPipeline: true });
  });
  it('relevance cut-off follows the model unless overridden', () => {
    expect(effectiveMinScore(migrateSettings({ embedModel: 'minilm' }))).toBe(0.3);
    expect(effectiveMinScore(migrateSettings({ embedModel: 'bge-small' }))).toBe(0.55);
    expect(effectiveMinScore(migrateSettings({ minScore: 0.1 }))).toBe(0.1);
  });
  it('provider model selection', () => {
    const s = migrateSettings({ provider: 'openai', ...withProviderValue({}, 'models', 'openai', 'custom'), customModels: { openai: ' my-model ' } });
    expect(effectiveModel(s)).toBe('my-model');
  });
});

describe('router', () => {
  it('parses routes and anchors', () => {
    expect(parseHash('')).toEqual({ name: 'home' });
    expect(parseHash('#/')).toEqual({ name: 'home' });
    expect(parseHash('#/library')).toEqual({ name: 'library' });
    expect(parseHash('#/settings/')).toEqual({ name: 'settings' });
    expect(parseHash('#faq')).toEqual({ name: 'home', anchor: 'faq' });
    expect(parseHash('#/nope/x')).toEqual({ name: 'notfound' });
    expect(href('about')).toBe('#/about');
    expect(href('home')).toBe('#/');
  });
});

describe('CSP', () => {
  it('lists exact hosts only, no wildcards, no analytics', () => {
    const csp = buildCsp();
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).not.toMatch(/'unsafe-eval'/);
    expect(CONNECT_SRC.some((h) => h.includes('*') || h === 'https:' || h === 'http:')).toBe(false);
    expect(MODEL_HOSTS).toContain('https://huggingface.co');
    expect(WEBLLM_LIB_HOSTS).toEqual(['https://raw.githubusercontent.com']);
    expect(csp).not.toMatch(/abacus|analytics|plausible|googletagmanager|jsdelivr|unpkg/);
  });
  it('every WebLLM URL is on an allowed host', () => {
    for (const rec of webllmAppConfig().model_list) {
      expect(CONNECT_SRC).toContain(new URL(rec.model).origin);
      expect(CONNECT_SRC).toContain(new URL(rec.model_lib).origin);
    }
  });
});

describe('models', () => {
  it('embedding models are permissive and complete', () => {
    for (const m of EMBED_MODELS) {
      expect(['MIT', 'Apache-2.0']).toContain(m.license);
      expect(m.repo).toMatch(/^Xenova\//);
      expect(m.dims).toBe(384);
      expect(['cls', 'mean']).toContain(m.pooling);
    }
    expect(getEmbedModel('nope').id).toBe('bge-small');
    expect(sizeLabel(34)).toBe('≈34 MB');
    expect(sizeLabel(1200)).toBe('≈1.2 GB');
  });
  it('WebLLM config is pinned: commit-hash library URLs with SRI, weights from mlc-ai', () => {
    expect(WEBLLM_LIB_COMMIT).toMatch(/^[0-9a-f]{40}$/);
    const cfg = webllmAppConfig();
    expect(cfg.model_list).toHaveLength(LLM_MODELS.length * 2);
    for (const rec of cfg.model_list) {
      expect(rec.model_lib.startsWith(WEBLLM_LIB_BASE)).toBe(true);
      expect(rec.model_lib).toContain(WEBLLM_LIB_COMMIT);
      expect(rec.integrity.model_lib).toMatch(/^sha256-[A-Za-z0-9+/]{43}=$/);
      expect(rec.integrity.onFailure).toBe('error');
      expect(rec.model).toBe(`https://huggingface.co/mlc-ai/${rec.model_id}/resolve/main/`);
    }
    for (const m of LLM_MODELS) expect(m.license).toBe('Apache-2.0');
    expect(llmVariant(getLlmModel('qwen2.5-1.5b'), false).modelId).toBe('Qwen2.5-1.5B-Instruct-q4f32_1-MLC');
    expect(llmVariant(getLlmModel('qwen2.5-1.5b'), true).modelId).toBe('Qwen2.5-1.5B-Instruct-q4f16_1-MLC');
  });
  it('ONNX Runtime file choice', () => {
    expect(ortFiles('Mozilla/5.0 Chrome/140', 'Google Inc.', true).wasm).toBe('ort-wasm-simd-threaded.asyncify.wasm');
    expect(ortFiles('Mozilla/5.0 (Macintosh) Version/18.2 Safari/605', 'Apple Computer, Inc.', false).wasm).toBe('ort-wasm-simd-threaded.wasm');
  });
});

describe('model cache grouping', () => {
  it('groups Transformers.js and WebLLM files by model', () => {
    expect(repoFromCacheUrl('https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/main/onnx/model_quantized.onnx')).toBe('Xenova/bge-small-en-v1.5');
    expect(repoFromCacheUrl(`${WEBLLM_LIB_BASE}Qwen2-0.5B-Instruct-q4f16_1_cs1k-webgpu.wasm`)).toBe('lib:Qwen2-0.5B-Instruct-q4f16_1');
    expect(repoFromCacheUrl('not a url')).toBe(null);
    const g = groupCacheEntries([
      { url: 'https://huggingface.co/a/b/resolve/main/x', size: 10 },
      { url: 'https://huggingface.co/a/b/resolve/main/y', size: 5 },
      { url: 'https://huggingface.co/mlc-ai/Q/resolve/main/params_shard_0.bin', size: 100 },
      { url: 'https://example.com/other', size: 1 },
    ]);
    expect(g).toEqual([
      { repo: 'mlc-ai/Q', files: 1, bytes: 100 },
      { repo: 'a/b', files: 2, bytes: 15 },
    ]);
  });
  it('progress and bytes', () => {
    const t = createProgressTracker();
    t.update({ status: 'progress', file: 'a', loaded: 50, total: 100 });
    expect(t.update({ status: 'progress', file: 'b', loaded: 0, total: 100 }).percent).toBe(25);
    expect(formatBytes(1536)).toBe('1.5 KB');
  });
});

describe('library records and backups', () => {
  const col = makeCollection('  Home manuals ');
  const doc = { id: 'd1', collectionId: col.id, name: 'router.md', kind: 'md', size: 10, pages: null, addedAt: 1, text: '', blocks: [{ type: 'heading', level: 1, text: 'Router', page: null }, { type: 'text', text: 'Hold reset for ten seconds. Then wait.', page: null }], chunking: { chunkTokens: 100, overlapTokens: 0 }, chunkCount: 1 };
  const { text, chunks } = chunkDocument(doc.blocks, doc.chunking);
  doc.text = text;
  it('makes collections and chunk records', () => {
    expect(col.name).toBe('Home manuals');
    expect(makeCollection('').name).toBe(DEFAULT_COLLECTION_NAME);
    const recs = makeChunkRecords(doc, chunks);
    expect(recs[0]).toMatchObject({ id: 'd1:0', docId: 'd1', collectionId: col.id, heading: 'Router', vector: null, model: null });
    expect(docIndexState(recs, 'bge-small')).toBe('keyword');
    const vecs = splitVectors(new Float32Array([1, 2, 3, 4, 5, 6]), 3);
    expect(vecs.map((v) => Array.from(v))).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    const withVec = makeChunkRecords(doc, chunks, [new Float32Array([0.5, 0.25])], 'bge-small');
    expect(docIndexState(withVec, 'bge-small')).toBe('semantic');
    expect(docIndexState(withVec, 'minilm')).toBe('keyword');
    expect(docIndexState([], 'x')).toBe('empty');
  });
  it('backup round trip keeps vectors exactly', () => {
    const recs = makeChunkRecords(doc, chunks, [new Float32Array([0.5, -0.25, 0.125])], 'bge-small');
    const json = JSON.stringify(buildBackup({ collections: [col], docs: [doc], chunks: recs }, '1.0.0'));
    const back = parseBackup(json);
    expect(back.collections).toEqual([col]);
    expect(back.docs[0].text).toBe(doc.text);
    expect(back.docs[0].blocks).toHaveLength(2);
    expect(Array.from(back.chunks[0].vector)).toEqual([0.5, -0.25, 0.125]);
    expect(back.chunks[0].model).toBe('bge-small');
    expect(back.chunks[0].collectionId).toBe(col.id);
  });
  it('rejects bad files and drops orphans', () => {
    expect(() => parseBackup('nope')).toThrow('not valid JSON');
    expect(() => parseBackup('{"format":"other"}')).toThrow('not a Folio backup');
    expect(() => parseBackup({ format: 'folio-backup', version: 99, collections: [], docs: [], chunks: [] })).toThrow('newer version');
    expect(() => parseBackup({ format: 'folio-backup', version: 1 })).toThrow('missing');
    const r = parseBackup({
      format: 'folio-backup',
      version: 1,
      collections: [{ id: 'c', name: 'C' }],
      docs: [{ id: 'd', collectionId: 'c', name: 'x', kind: 'exe' }, { id: 'orphan', collectionId: 'zzz' }],
      chunks: [{ id: 'd:0', docId: 'd', text: 't', vector: 'AAA=' }, { id: 'o:0', docId: 'orphan', text: 't' }],
    });
    expect(r.docs.map((d) => d.id)).toEqual(['d']);
    expect(r.docs[0].kind).toBe('txt');
    expect(r.chunks).toHaveLength(1);
    expect(r.chunks[0].vector).toBe(null); // corrupt vector dropped -> keyword-only
  });
});

describe('FAQ JSON-LD', () => {
  it('matches the visible FAQ', () => {
    const ld = faqJsonLd();
    expect(ld['@type']).toBe('FAQPage');
    expect(ld.mainEntity).toHaveLength(FAQ.length);
    expect(ld.mainEntity[0].acceptedAnswer.text).toBe(FAQ[0].a);
  });
});
