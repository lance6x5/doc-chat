import { useCallback, useEffect, useRef, useState } from 'react';
import { WorkerRpc } from './lib/worker-client.js';
import { splitVectors, makeChunkRecords, makeCollection, newId, DEFAULT_COLLECTION_NAME } from './lib/library.js';
import { chunkDocument, embeddingText, clampChunking } from './lib/chunking.js';
import { getEmbedModel, getLlmModel, llmVariant } from './lib/models.js';
import { parseFile, fileKind } from './lib/parsers/index.js';
import * as db from './lib/db.js';
import { requestPersistentStorage } from './lib/modelCache.js';
import embedWorkerUrl from './worker/embed.worker.js?worker&url';
import llmWorkerUrl from './worker/llm.worker.js?worker&url';

/** Subscribe to location.hash. */
export function useHash() {
  const [hash, setHash] = useState(() => (typeof location !== 'undefined' ? location.hash : ''));
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

/** Tiny toast helper: returns [message, notify]. */
export function useToast() {
  const [msg, setMsg] = useState('');
  const timer = useRef(0);
  const notify = useCallback((m) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(''), 4000);
  }, []);
  return [msg, notify];
}

/** WebGPU availability (checked once): { checked, available, hasF16, reason }. */
export function useWebGpu() {
  const [gpu, setGpu] = useState({ checked: false, available: false, hasF16: false, reason: '' });
  useEffect(() => {
    let alive = true;
    (async () => {
      let r = { checked: true, available: false, hasF16: false, reason: 'WebGPU is not available in this browser.' };
      try {
        if (navigator.gpu) {
          const adapter = await navigator.gpu.requestAdapter();
          if (adapter) r = { checked: true, available: true, hasF16: adapter.features?.has?.('shader-f16') || false, reason: '' };
          else r.reason = 'WebGPU is present, but no compatible GPU adapter was found.';
        }
      } catch {
        r.reason = 'WebGPU could not start in this browser.';
      }
      if (alive) setGpu(r);
    })();
    return () => {
      alive = false;
    };
  }, []);
  return gpu;
}

const EMBED_IDLE = { status: 'idle', device: null, reason: '', readyModel: null, download: null, error: '' };

/** Owns the embedding worker. embed(texts, kind) -> Float32Array[] */
export function useEmbedder(settings) {
  const [state, setState] = useState(EMBED_IDLE);
  const rpcRef = useRef(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const rpc = useCallback(() => {
    if (!rpcRef.current) {
      rpcRef.current = new WorkerRpc(
        embedWorkerUrl,
        'folio-embed',
        (msg) => {
          if (msg.type === 'status') {
            setState((s) => ({
              ...s,
              status: msg.phase === 'ready' ? 'ready' : 'loading',
              device: msg.device || s.device,
              reason: msg.reason ?? s.reason,
              readyModel: msg.phase === 'ready' ? msg.model : null,
              error: '',
              download: msg.phase === 'ready' ? null : s.download,
            }));
          } else if (msg.type === 'download') {
            setState((s) => ({ ...s, status: 'loading', download: { percent: msg.percent, loaded: msg.loaded, total: msg.total } }));
          } else if (msg.type === 'error' && msg.id == null) {
            setState((s) => ({ ...s, status: 'error', error: msg.message }));
          }
        },
        () => ({ type: 'init', ortBase: new URL(`${import.meta.env.BASE_URL}ort/${__ORT_VERSION__}/`, location.href).href })
      );
    }
    return rpcRef.current;
  }, []);

  useEffect(() => () => rpcRef.current?.terminate(), []);

  const embed = useCallback(
    async (texts, kind = 'passage', onProgress) => {
      const s = settingsRef.current;
      const model = getEmbedModel(s.embedModel);
      try {
        const res = await rpc().request({ type: 'embed', texts, kind, model: model.id, backend: s.backend }, { onProgress });
        return splitVectors(res.vectors, res.dims);
      } catch (err) {
        if (err.kind !== 'aborted') setState((st) => ({ ...st, status: 'error', error: err.message }));
        throw err;
      }
    },
    [rpc]
  );

  const preload = useCallback(async () => {
    const s = settingsRef.current;
    setState((st) => ({ ...st, status: 'loading', error: '', download: null }));
    requestPersistentStorage();
    try {
      await rpc().request({ type: 'load', model: s.embedModel, backend: s.backend });
    } catch (err) {
      if (err.kind !== 'aborted') setState((st) => ({ ...st, status: 'error', error: err.message }));
    }
  }, [rpc]);

  const abort = useCallback(() => {
    rpcRef.current?.terminate();
    rpcRef.current = null;
    setState(EMBED_IDLE);
  }, []);

  return { state, embed, preload, abort };
}

const LLM_IDLE = { status: 'idle', modelId: null, progress: 0, text: '', error: '' };

/** Owns the optional WebLLM worker. */
export function useLlm(gpu) {
  const [state, setState] = useState(LLM_IDLE);
  const rpcRef = useRef(null);
  const rpc = useCallback(() => {
    if (!rpcRef.current) {
      rpcRef.current = new WorkerRpc(llmWorkerUrl, 'folio-llm', (msg) => {
        if (msg.type === 'download') setState((s) => ({ ...s, status: 'loading', progress: msg.progress || 0, text: msg.text || '' }));
        else if (msg.type === 'status' && msg.phase === 'ready') setState((s) => ({ ...s, status: 'ready', modelId: msg.modelId, progress: 1, error: '' }));
        else if (msg.type === 'error' && msg.id == null) setState((s) => ({ ...s, status: 'error', error: msg.message }));
      });
    }
    return rpcRef.current;
  }, []);
  useEffect(() => () => rpcRef.current?.terminate(), []);

  const variantId = useCallback((llmModel) => llmVariant(getLlmModel(llmModel), gpu.hasF16).modelId, [gpu.hasF16]);

  const load = useCallback(
    async (llmModel) => {
      const modelId = variantId(llmModel);
      setState((s) => ({ ...s, status: s.modelId === modelId && s.status === 'ready' ? 'ready' : 'loading', error: '' }));
      requestPersistentStorage();
      try {
        await rpc().request({ type: 'load', modelId });
      } catch (err) {
        if (err.kind !== 'aborted') setState((s) => ({ ...s, status: 'error', error: err.message }));
        throw err;
      }
    },
    [rpc, variantId]
  );

  /** Stream an answer. Resolves to the full text. */
  const generate = useCallback(
    async ({ llmModel, messages, maxTokens, onText }) => {
      const modelId = variantId(llmModel);
      let text = '';
      const res = await rpc().request(
        { type: 'chat', modelId, messages, maxTokens },
        {
          onProgress: (m) => {
            if (m.delta) {
              text += m.delta;
              onText?.(m.delta);
            }
          },
        }
      );
      return { text, stopReason: res.stopReason };
    },
    [rpc, variantId]
  );

  const interrupt = useCallback(() => rpcRef.current?.post({ type: 'interrupt' }), []);
  const unload = useCallback(() => {
    rpcRef.current?.terminate();
    rpcRef.current = null;
    setState(LLM_IDLE);
  }, []);

  return { state, load, generate, interrupt, unload, variantId };
}

/** Collections + documents, loaded from IndexedDB. Guarantees one collection exists. */
export function useLibrary() {
  const [collections, setCollections] = useState(null);
  const [docs, setDocs] = useState([]);
  const refresh = useCallback(async () => {
    let cols = await db.listCollections();
    if (!cols.length) {
      const c = makeCollection(DEFAULT_COLLECTION_NAME);
      await db.putCollection(c);
      cols = [c];
    }
    setCollections(cols);
    setDocs(await db.listDocs());
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  return { collections: collections || [], docs, loaded: collections !== null, refresh };
}

/**
 * Ingestion queue: read -> chunk -> save (keyword search works right away)
 * -> embed -> save vectors. Also re-indexes stored documents.
 */
export function useIngest({ embedder, settings, onChange, notify }) {
  const [jobs, setJobs] = useState([]);
  const queueRef = useRef(Promise.resolve());
  const cancelRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const update = (id, patch) => setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...patch } : j)));

  const embedDoc = useCallback(
    async (doc, chunkRecs, jobId) => {
      const s = settingsRef.current;
      const model = getEmbedModel(s.embedModel);
      update(jobId, { status: 'embedding', progress: 0 });
      const vectors = await embedder.embed(
        chunkRecs.map((c) => embeddingText(c)),
        'passage',
        (p) => update(jobId, { progress: p.total ? p.done / p.total : 0 })
      );
      const withVec = chunkRecs.map((c, i) => ({ ...c, vector: vectors[i], model: model.id }));
      await db.putChunks(withVec);
      await db.putDoc({ ...doc, embedModel: model.id });
    },
    [embedder]
  );

  const process = useCallback(
    async (job) => {
      const s = settingsRef.current;
      if (cancelRef.current) {
        update(job.id, { status: 'cancelled' });
        return;
      }
      try {
        let doc;
        if (job.file) {
          update(job.id, { status: 'reading', progress: 0 });
          const parsed = await parseFile(job.file, (p) => update(job.id, { progress: p }));
          doc = {
            id: newId('d_'),
            collectionId: job.collectionId,
            name: job.name,
            kind: parsed.kind,
            size: job.file.size,
            pages: parsed.pages,
            addedAt: Date.now(),
            blocks: parsed.blocks,
          };
        } else {
          doc = await db.getDoc(job.docId);
          if (!doc) throw new Error('Document not found.');
        }
        update(job.id, { status: 'chunking' });
        const chunking = clampChunking({ chunkTokens: s.chunkTokens, overlapTokens: s.overlapTokens });
        const { text, chunks } = chunkDocument(doc.blocks, chunking);
        if (!chunks.length) throw new Error('No text found in this file.');
        doc = { ...doc, text, chunking, chunkCount: chunks.length, embedModel: null };
        const recs = makeChunkRecords(doc, chunks);
        await db.saveDocWithChunks(doc, recs);
        onChange();
        if (job.keywordOnly) {
          update(job.id, { status: 'done', chunks: chunks.length, keywordOnly: true });
          return;
        }
        try {
          await embedDoc(doc, recs, job.id);
          update(job.id, { status: 'done', chunks: chunks.length });
        } catch (err) {
          update(job.id, { status: 'done', chunks: chunks.length, keywordOnly: true, warning: err.kind === 'aborted' ? 'Embedding stopped.' : err.message });
        }
        onChange();
      } catch (err) {
        update(job.id, { status: 'error', error: err.message || 'Could not read this file.' });
      }
    },
    [embedDoc, onChange]
  );

  const enqueue = useCallback(
    (newJobs) => {
      cancelRef.current = false;
      setJobs((js) => [...js.filter((j) => !['done', 'error', 'cancelled'].includes(j.status)), ...newJobs]);
      for (const job of newJobs) queueRef.current = queueRef.current.then(() => process(job));
      queueRef.current.then(() => notify?.('Finished processing'));
    },
    [process, notify]
  );

  /** Add files (from a picker, folder or drop) to a collection. Unsupported files are skipped. */
  const addFiles = useCallback(
    (files, collectionId) => {
      const list = [...files].filter((f) => fileKind(f.name, f.type));
      const skipped = files.length - list.length;
      if (skipped) notify?.(`Skipped ${skipped} unsupported file${skipped === 1 ? '' : 's'} (use PDF, DOCX, Markdown or TXT)`);
      if (!list.length) return;
      requestPersistentStorage();
      enqueue(list.map((file) => ({ id: newId('j_'), file, name: file.webkitRelativePath || file.relativePath || file.name, collectionId, status: 'queued', progress: 0 })));
    },
    [enqueue, notify]
  );

  /** Re-chunk (with the current settings) and re-embed stored documents. */
  const reindex = useCallback(
    (docs, { keywordOnly = false } = {}) => {
      if (!docs.length) return;
      enqueue(docs.map((d) => ({ id: newId('j_'), docId: d.id, name: d.name, collectionId: d.collectionId, status: 'queued', progress: 0, keywordOnly })));
    },
    [enqueue]
  );

  /** Embed stored chunks as they are (e.g. after switching models or when the model was unreachable). */
  const embedExisting = useCallback(
    (docs) => {
      cancelRef.current = false;
      const newJobs = docs.map((d) => ({ id: newId('j_'), docId: d.id, name: d.name, status: 'queued', progress: 0 }));
      setJobs((js) => [...js.filter((j) => !['done', 'error', 'cancelled'].includes(j.status)), ...newJobs]);
      newJobs.forEach((job, i) => {
        queueRef.current = queueRef.current.then(async () => {
          if (cancelRef.current) return update(job.id, { status: 'cancelled' });
          try {
            const doc = docs[i];
            const recs = await db.listDocChunks(doc.id);
            await embedDoc(doc, recs, job.id);
            update(job.id, { status: 'done', chunks: recs.length });
          } catch (err) {
            update(job.id, { status: 'error', error: err.message });
          }
          onChange();
        });
      });
    },
    [embedDoc, onChange]
  );

  const cancel = useCallback(() => {
    cancelRef.current = true;
    embedder.abort();
  }, [embedder]);

  const clear = useCallback(() => setJobs((js) => js.filter((j) => !['done', 'error', 'cancelled'].includes(j.status))), []);
  const busy = jobs.some((j) => !['done', 'error', 'cancelled'].includes(j.status));

  return { jobs, busy, addFiles, reindex, embedExisting, cancel, clear };
}

/** Recursively collect files from a drag-and-drop DataTransfer (supports dropped folders). */
export async function filesFromDataTransfer(dt) {
  const items = [...(dt.items || [])];
  const entries = items.map((it) => it.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) return [...(dt.files || [])];
  const out = [];
  const walk = async (entry, path) => {
    if (entry.isFile) {
      const file = await new Promise((res, rej) => entry.file(res, rej));
      try {
        Object.defineProperty(file, 'relativePath', { value: path + file.name });
      } catch {
        /* ignore */
      }
      out.push(file);
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      let batch;
      do {
        batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        for (const e of batch) await walk(e, `${path}${entry.name}/`);
      } while (batch.length);
    }
  };
  for (const e of entries) await walk(e, '');
  return out;
}
