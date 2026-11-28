/**
 * Library helpers: ids, record shapes, and JSON backup/restore (pure, tested).
 */
import { vectorToBase64, base64ToVector } from './vector.js';
import { clampChunking } from './chunking.js';

export const BACKUP_FORMAT = 'folio-backup';
export const BACKUP_VERSION = 1;
export const DEFAULT_COLLECTION_NAME = 'My documents';

export function newId(prefix = '') {
  const rnd = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix + rnd;
}

export function makeCollection(name, now = Date.now()) {
  const n = String(name || '').trim().slice(0, 80) || DEFAULT_COLLECTION_NAME;
  return { id: newId('c_'), name: n, createdAt: now };
}

/** Chunk records for IndexedDB. `vectors` is optional (keyword-only until embedded). */
export function makeChunkRecords(doc, chunks, vectors = null, model = null) {
  return chunks.map((c, i) => ({
    id: `${doc.id}:${c.index}`,
    docId: doc.id,
    collectionId: doc.collectionId,
    index: c.index,
    text: c.text,
    start: c.start,
    end: c.end,
    page: c.page,
    pageEnd: c.pageEnd,
    heading: c.heading,
    tokens: c.tokens,
    vector: vectors ? vectors[i] : null,
    model: vectors ? model : null,
  }));
}

/** Split a flat Float32Array (n × dims) into one vector per chunk. */
export function splitVectors(flat, dims) {
  const out = [];
  for (let i = 0; i + dims <= flat.length; i += dims) out.push(flat.slice(i, i + dims));
  return out;
}

/** Document status: 'semantic' when every chunk has a vector for `modelId`, else 'keyword'. */
export function docIndexState(chunks, modelId) {
  if (!chunks.length) return 'empty';
  return chunks.every((c) => c.vector && c.model === modelId) ? 'semantic' : 'keyword';
}

export function buildBackup({ collections, docs, chunks }, appVersion) {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    app: 'Folio',
    appVersion,
    exportedAt: new Date().toISOString(),
    collections,
    docs,
    chunks: chunks.map(({ vector, ...c }) => (vector ? { ...c, vector: vectorToBase64(vector) } : c)),
  };
}

const str = (v, max = 100000000) => (typeof v === 'string' ? v.slice(0, max) : '');
const numOrNull = (v) => (Number.isFinite(v) ? v : null);

/** Validate and normalise a backup file. Throws a readable Error. */
export function parseBackup(text) {
  let data;
  try {
    data = typeof text === 'string' ? JSON.parse(text) : text;
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (!data || data.format !== BACKUP_FORMAT) throw new Error('That file is not a Folio backup.');
  if (Number(data.version) > BACKUP_VERSION) throw new Error('That backup was made by a newer version of Folio. Update the app first.');
  if (!Array.isArray(data.collections) || !Array.isArray(data.docs) || !Array.isArray(data.chunks)) throw new Error('The backup is missing collections, documents or chunks.');
  const collections = data.collections
    .filter((c) => c && typeof c.id === 'string')
    .map((c) => ({ id: c.id, name: str(c.name, 80) || DEFAULT_COLLECTION_NAME, createdAt: Number(c.createdAt) || Date.now() }));
  const colIds = new Set(collections.map((c) => c.id));
  const docs = data.docs
    .filter((d) => d && typeof d.id === 'string' && colIds.has(d.collectionId))
    .map((d) => ({
      id: d.id,
      collectionId: d.collectionId,
      name: str(d.name, 300) || 'Untitled',
      kind: ['pdf', 'docx', 'md', 'txt'].includes(d.kind) ? d.kind : 'txt',
      size: Number(d.size) || 0,
      pages: numOrNull(d.pages),
      addedAt: Number(d.addedAt) || Date.now(),
      text: str(d.text),
      blocks: Array.isArray(d.blocks) ? d.blocks.filter((b) => b && typeof b.text === 'string').map((b) => ({ type: b.type === 'heading' ? 'heading' : 'text', level: Number(b.level) || undefined, text: b.text, page: numOrNull(b.page) })) : [],
      chunking: clampChunking(d.chunking || {}),
      chunkCount: Number(d.chunkCount) || 0,
    }));
  const docIds = new Set(docs.map((d) => d.id));
  const docCol = new Map(docs.map((d) => [d.id, d.collectionId]));
  const chunks = data.chunks
    .filter((c) => c && typeof c.id === 'string' && docIds.has(c.docId) && typeof c.text === 'string')
    .map((c) => {
      let vector = null;
      if (typeof c.vector === 'string' && c.vector) {
        try {
          vector = base64ToVector(c.vector);
        } catch {
          vector = null;
        }
      }
      return {
        id: c.id,
        docId: c.docId,
        collectionId: docCol.get(c.docId),
        index: Number(c.index) || 0,
        text: c.text,
        start: Number(c.start) || 0,
        end: Number(c.end) || 0,
        page: numOrNull(c.page),
        pageEnd: numOrNull(c.pageEnd),
        heading: str(c.heading, 400),
        tokens: Number(c.tokens) || 0,
        vector,
        model: vector ? str(c.model, 40) || null : null,
      };
    });
  return { collections, docs, chunks };
}
