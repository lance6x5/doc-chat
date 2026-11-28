/**
 * IndexedDB storage: collections, documents (with their extracted text) and
 * chunks (passage text, page, heading and embedding vector). Everything
 * stays in this browser. If IndexedDB is unavailable (some private modes) the
 * app keeps working with an in-memory store for the session.
 */
const DB_NAME = 'folio';
const DB_VERSION = 1;
export const STORES = ['collections', 'docs', 'chunks'];

let dbPromise = null;
let usingMemory = false;
const memory = { collections: new Map(), docs: new Map(), chunks: new Map() };

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    const fallback = () => {
      usingMemory = true;
      resolve(null);
    };
    try {
      if (typeof indexedDB === 'undefined') return fallback();
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('collections')) db.createObjectStore('collections', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' }).createIndex('collectionId', 'collectionId');
        if (!db.objectStoreNames.contains('chunks')) {
          const s = db.createObjectStore('chunks', { keyPath: 'id' });
          s.createIndex('docId', 'docId');
          s.createIndex('collectionId', 'collectionId');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = fallback;
      req.onblocked = fallback;
    } catch {
      fallback();
    }
  });
  return dbPromise;
}

const reqP = (r) => new Promise((res, rej) => ((r.onsuccess = () => res(r.result)), (r.onerror = () => rej(r.error))));

function tx(db, stores, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let result;
    Promise.resolve(fn(t, (r) => (result = r))).catch(reject);
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error || new Error('Storage error'));
    t.onabort = () => reject(t.error || new Error('Storage aborted (is the disk full?)'));
  });
}

export function isMemoryOnly() {
  return usingMemory;
}

async function getAll(store, indexName, key) {
  const db = await open();
  if (!db) {
    const all = [...memory[store].values()];
    return indexName ? all.filter((r) => r[indexName] === key) : all;
  }
  return tx(db, store, 'readonly', async (t, set) => {
    const s = t.objectStore(store);
    set(await reqP(indexName ? s.index(indexName).getAll(key) : s.getAll()));
  });
}

async function putAll(store, rows) {
  const db = await open();
  if (!db) {
    for (const r of rows) memory[store].set(r.id, r);
    return;
  }
  try {
    await tx(db, store, 'readwrite', (t) => {
      const s = t.objectStore(store);
      for (const r of rows) s.put(r);
    });
  } catch (err) {
    throw new Error(`Could not save to this browser's storage: ${err?.message || err}`);
  }
}

// Collections
export const listCollections = async () => (await getAll('collections')).sort((a, b) => a.createdAt - b.createdAt);
export const putCollection = (c) => putAll('collections', [c]);

// Documents
export const listDocs = async (collectionId) => (await getAll('docs', collectionId ? 'collectionId' : null, collectionId)).sort((a, b) => a.name.localeCompare(b.name));
export async function getDoc(id) {
  const db = await open();
  if (!db) return memory.docs.get(id) || null;
  return (await tx(db, 'docs', 'readonly', async (t, set) => set(await reqP(t.objectStore('docs').get(id))))) || null;
}
export const putDoc = (d) => putAll('docs', [d]);

// Chunks
export const listChunks = (collectionId) => getAll('chunks', collectionId ? 'collectionId' : null, collectionId);
export const listDocChunks = async (docId) => (await getAll('chunks', 'docId', docId)).sort((a, b) => a.index - b.index);
export const putChunks = (rows) => putAll('chunks', rows);

/** Replace a document and all of its chunks in one go. */
export async function saveDocWithChunks(doc, chunks) {
  const db = await open();
  if (!db) {
    for (const [id, c] of memory.chunks) if (c.docId === doc.id) memory.chunks.delete(id);
    memory.docs.set(doc.id, doc);
    for (const c of chunks) memory.chunks.set(c.id, c);
    return;
  }
  try {
    await tx(db, ['docs', 'chunks'], 'readwrite', async (t) => {
      const cs = t.objectStore('chunks');
      const keys = await reqP(cs.index('docId').getAllKeys(doc.id));
      for (const k of keys) cs.delete(k);
      t.objectStore('docs').put(doc);
      for (const c of chunks) cs.put(c);
    });
  } catch (err) {
    throw new Error(`Could not save to this browser's storage: ${err?.message || err}`);
  }
}

export async function deleteDoc(id) {
  const db = await open();
  if (!db) {
    memory.docs.delete(id);
    for (const [k, c] of memory.chunks) if (c.docId === id) memory.chunks.delete(k);
    return;
  }
  await tx(db, ['docs', 'chunks'], 'readwrite', async (t) => {
    const cs = t.objectStore('chunks');
    for (const k of await reqP(cs.index('docId').getAllKeys(id))) cs.delete(k);
    t.objectStore('docs').delete(id);
  });
}

export async function deleteCollection(id) {
  const db = await open();
  if (!db) {
    memory.collections.delete(id);
    for (const [k, d] of memory.docs) if (d.collectionId === id) memory.docs.delete(k);
    for (const [k, c] of memory.chunks) if (c.collectionId === id) memory.chunks.delete(k);
    return;
  }
  await tx(db, STORES, 'readwrite', async (t) => {
    for (const store of ['docs', 'chunks']) {
      const s = t.objectStore(store);
      for (const k of await reqP(s.index('collectionId').getAllKeys(id))) s.delete(k);
    }
    t.objectStore('collections').delete(id);
  });
}

export async function clearAll() {
  for (const m of Object.values(memory)) m.clear();
  const db = await open();
  if (!db) return;
  await tx(db, STORES, 'readwrite', (t) => {
    for (const s of STORES) t.objectStore(s).clear();
  });
}

/** Everything, for JSON export. */
export async function dumpAll() {
  return { collections: await listCollections(), docs: await getAll('docs'), chunks: await getAll('chunks') };
}

/** Bulk insert (import). */
export async function restoreAll({ collections, docs, chunks }) {
  await putAll('collections', collections);
  await putAll('docs', docs);
  for (let i = 0; i < chunks.length; i += 500) await putAll('chunks', chunks.slice(i, i + 500));
}
