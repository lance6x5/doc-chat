/**
 * Embedding worker: loads a sentence-embedding model with Transformers.js and
 * turns text into vectors, off the main thread.
 *
 * Network: the only requests made here are model-weight downloads from the
 * Hugging Face Hub (cached afterwards by Transformers.js in the Cache API)
 * and the self-hosted ONNX Runtime WASM files from this site. Document text
 * never leaves this worker. The page's CSP applies here too (worker-client.js).
 */
import { pipeline, env } from '@huggingface/transformers';
import { getEmbedModel, EMBED_DTYPES, EMBED_REVISION } from '../lib/models.js';
import { ortFiles } from '../lib/ort.js';
import { createProgressTracker } from '../lib/progress.js';

env.allowLocalModels = false; // only the Hub (no probing of /models/ on this site)
env.useBrowserCache = true; // cache weights in the Cache API ("transformers-cache")
// Load ONNX Runtime's .mjs/.wasm straight from this site (script-src stays 'self').
env.useWasmCache = false;

const post = (msg, transfer) => self.postMessage(msg, transfer || []);
const BATCH = 8;

let extractor = null;
let loaded = { model: null, device: null, pref: null };
let queue = Promise.resolve();

function configureOrt(ortBase) {
  const files = ortFiles(self.navigator?.userAgent || '', self.navigator?.vendor || '', 'gpu' in (self.navigator || {}));
  const wasm = env.backends?.onnx?.wasm;
  if (wasm) {
    wasm.wasmPaths = { mjs: new URL(files.mjs, ortBase).href, wasm: new URL(files.wasm, ortBase).href };
    wasm.numThreads = 1; // no cross-origin isolation on GitHub Pages, so no threads
  }
}

async function pickDevice(pref) {
  if (pref === 'wasm') return { device: 'wasm', reason: 'WASM selected in Settings' };
  if (!self.navigator?.gpu) return { device: 'wasm', reason: 'WebGPU is not available in this browser' };
  try {
    const adapter = await self.navigator.gpu.requestAdapter();
    return adapter ? { device: 'webgpu', reason: '' } : { device: 'wasm', reason: 'No compatible GPU adapter was found' };
  } catch {
    return { device: 'wasm', reason: 'WebGPU could not start' };
  }
}

function create(model, device) {
  const tracker = createProgressTracker();
  return pipeline('feature-extraction', model.repo, {
    revision: EMBED_REVISION,
    device,
    dtype: EMBED_DTYPES[device === 'webgpu' ? 'webgpu' : 'wasm'],
    progress_callback: (ev) => {
      if (ev?.status === 'progress' || ev?.status === 'done') post({ type: 'download', model: model.id, file: ev.file, ...tracker.update(ev) });
    },
  });
}

async function load(modelId, pref) {
  const model = getEmbedModel(modelId);
  if (extractor && loaded.model === model.id && loaded.pref === pref) return model;
  const want = await pickDevice(pref);
  if (extractor) {
    try {
      await extractor.dispose();
    } catch {
      /* ignore */
    }
    extractor = null;
  }
  post({ type: 'status', phase: 'loading', model: model.id, device: want.device, reason: want.reason });
  try {
    extractor = await create(model, want.device);
    loaded = { model: model.id, device: want.device, pref };
  } catch (err) {
    if (want.device !== 'webgpu' || isDownloadError(err)) throw err;
    post({ type: 'status', phase: 'loading', model: model.id, device: 'wasm', reason: `WebGPU failed (${shortError(err)}), using WASM` });
    extractor = await create(model, 'wasm');
    loaded = { model: model.id, device: 'wasm', pref };
  }
  post({ type: 'status', phase: 'ready', model: model.id, device: loaded.device });
  return model;
}

async function embed({ id, texts, model: modelId, backend, kind }) {
  const model = await load(modelId, backend);
  const prefix = kind === 'query' ? model.queryPrefix : model.passagePrefix;
  const dims = model.dims;
  const out = new Float32Array(texts.length * dims);
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH).map((t) => prefix + t);
    const tensor = await extractor(batch, { pooling: model.pooling, normalize: true });
    out.set(tensor.data.subarray(0, batch.length * dims), i * dims);
    post({ type: 'progress', id, done: Math.min(texts.length, i + BATCH), total: texts.length });
  }
  post({ type: 'result', id, vectors: out, dims, model: model.id, device: loaded.device }, [out.buffer]);
}

const DOWNLOAD_RE = /fetch|network|Failed to load|NetworkError|Forbidden|Unauthorized|Could not locate|not found|Content Security Policy|\b40[134]\b|\b5\d\d\b/i;
const isDownloadError = (err) => DOWNLOAD_RE.test(shortError(err));
const shortError = (err) => String(err?.message || err || 'unknown error').slice(0, 160);

function friendlyError(err) {
  const m = shortError(err);
  if (isDownloadError(err)) {
    return `Couldn't download the embedding model (${m}). Check your connection; if a firewall or content filter blocks huggingface.co, model downloads won't work on this network. Keyword search still works.`;
  }
  if (/memory|allocation|OOM|out of bounds/i.test(m)) return `Your device ran out of memory (${m}). Try the smaller MiniLM model.`;
  return `Embedding failed: ${m}`;
}

self.onmessage = (e) => {
  const msg = e.data || {};
  if (msg.type === 'init') {
    configureOrt(msg.ortBase);
    return;
  }
  // One job at a time, in order.
  queue = queue.then(async () => {
    try {
      if (msg.type === 'load') {
        await load(msg.model, msg.backend);
        post({ type: 'result', id: msg.id });
      } else if (msg.type === 'embed') await embed(msg);
    } catch (err) {
      post({ type: 'error', id: msg.id, message: friendlyError(err), kind: isDownloadError(err) ? 'download' : 'engine' });
    }
  });
};
