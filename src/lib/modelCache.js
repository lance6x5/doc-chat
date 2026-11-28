/**
 * Downloaded model files live in the browser's Cache API:
 *  - "transformers-cache": embedding models (Transformers.js)
 *  - "webllm/model", "webllm/config", "webllm/wasm": the optional on-device
 *    chat model (WebLLM)
 * This module lists them grouped by model and clears them. No network.
 */
export const TRANSFORMERS_CACHE = 'transformers-cache';
export const WEBLLM_CACHES = ['webllm/model', 'webllm/config', 'webllm/wasm'];

/**
 * Model key for a cached URL:
 *  "https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/main/onnx/x.onnx" -> "Xenova/bge-small-en-v1.5"
 *  ".../binary-mlc-llm-libs/<sha>/web-llm-models/v0_2_87/base/Qwen2-0.5B-Instruct-q4f16_1_cs1k-webgpu.wasm" -> "lib:Qwen2-0.5B-Instruct-q4f16_1"
 */
export function repoFromCacheUrl(url) {
  try {
    const u = new URL(url);
    const m = u.pathname.match(/^\/([^/]+\/[^/]+)\/resolve\//);
    if (m) return decodeURIComponent(m[1]);
    const lib = u.pathname.match(/\/([^/]+?)(?:_cs\d+k)?-webgpu\.wasm$/);
    if (lib) return `lib:${lib[1]}`;
    return null;
  } catch {
    return null;
  }
}

/** Group [{ url, size }] by model: [{ repo, files, bytes }], largest first. */
export function groupCacheEntries(entries) {
  const map = new Map();
  for (const e of entries) {
    const repo = repoFromCacheUrl(e.url);
    if (!repo) continue;
    const g = map.get(repo) || { repo, files: 0, bytes: 0 };
    g.files++;
    g.bytes += Number(e.size) || 0;
    map.set(repo, g);
  }
  return [...map.values()].sort((a, b) => b.bytes - a.bytes);
}

const hasCaches = () => typeof caches !== 'undefined';

async function sizeOf(response) {
  const len = Number(response.headers.get('content-length'));
  if (len > 0) return len;
  try {
    return (await response.blob()).size;
  } catch {
    return 0;
  }
}

async function entriesOf(name) {
  if (!(await caches.has(name))) return [];
  const cache = await caches.open(name);
  const out = [];
  for (const req of await cache.keys()) {
    const res = await cache.match(req);
    out.push({ url: req.url, size: res ? await sizeOf(res) : 0, cache: name });
  }
  return out;
}

/** @returns {Promise<{ embed: object[], llm: object[] }>} */
export async function listCachedModels() {
  if (!hasCaches()) return { embed: [], llm: [] };
  const embed = groupCacheEntries(await entriesOf(TRANSFORMERS_CACHE));
  const llmEntries = [];
  for (const name of WEBLLM_CACHES) llmEntries.push(...(await entriesOf(name)));
  return { embed, llm: groupCacheEntries(llmEntries) };
}

/** Delete one model's files from the given caches (or everything in them when repo is omitted). */
async function clearIn(names, repo) {
  if (!hasCaches()) return 0;
  let n = 0;
  for (const name of names) {
    if (!repo) {
      if (await caches.delete(name)) n++;
      continue;
    }
    if (!(await caches.has(name))) continue;
    const cache = await caches.open(name);
    for (const req of await cache.keys()) if (repoFromCacheUrl(req.url) === repo && (await cache.delete(req))) n++;
  }
  return n;
}

export const clearEmbedModels = (repo) => clearIn([TRANSFORMERS_CACHE], repo);
export const clearLlmModels = (repo) => clearIn(WEBLLM_CACHES, repo);
export async function clearAllModels() {
  return (await clearEmbedModels()) + (await clearLlmModels());
}

/** Browser-wide storage estimate for this site (models + documents + app). */
export async function storageEstimate() {
  try {
    const est = await navigator.storage?.estimate?.();
    return est ? { usage: est.usage || 0, quota: est.quota || 0 } : null;
  } catch {
    return null;
  }
}

/** Ask the browser not to evict downloaded models and documents under storage pressure (best effort). */
export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) || false;
  } catch {
    return false;
  }
}
