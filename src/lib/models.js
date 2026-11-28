/**
 * Models Folio can use. Weights are downloaded once by the user's browser
 * from the Hugging Face Hub and cached (Cache API). Documents never travel
 * over those connections.
 */

/** Hub revision for the embedding models (Transformers.js accepts a branch, tag or commit hash). */
export const EMBED_REVISION = 'main';

/**
 * Sentence-embedding models (Transformers.js, ONNX). Both are permissively
 * licensed and allow commercial use.
 */
export const EMBED_MODELS = [
  {
    id: 'bge-small',
    label: 'BGE small (English)',
    hint: 'default, best quality',
    repo: 'Xenova/bge-small-en-v1.5',
    source: 'BAAI/bge-small-en-v1.5',
    dims: 384,
    pooling: 'cls',
    maxTokens: 512,
    // BGE v1.5 recommends this instruction in front of short search queries (not passages).
    queryPrefix: 'Represent this sentence for searching relevant passages: ',
    passagePrefix: '',
    // Default relevance cut-off. BGE's cosine scores are compressed into the upper range.
    minScore: 0.55,
    sizeMB: { wasm: 34, webgpu: 134 },
    license: 'MIT',
    licenseUrl: 'https://huggingface.co/BAAI/bge-small-en-v1.5',
  },
  {
    id: 'minilm',
    label: 'MiniLM L6 (English)',
    hint: 'smallest, fastest',
    repo: 'Xenova/all-MiniLM-L6-v2',
    source: 'sentence-transformers/all-MiniLM-L6-v2',
    dims: 384,
    pooling: 'mean',
    maxTokens: 256,
    queryPrefix: '',
    passagePrefix: '',
    minScore: 0.3,
    sizeMB: { wasm: 23, webgpu: 90 },
    license: 'Apache-2.0',
    licenseUrl: 'https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2',
  },
];
export const DEFAULT_EMBED_MODEL = 'bge-small';

/** Precision per backend: 8-bit weights on WASM (small, fast on CPU), full precision on WebGPU. */
export const EMBED_DTYPES = { webgpu: 'fp32', wasm: 'q8' };

export function getEmbedModel(id) {
  return EMBED_MODELS.find((m) => m.id === id) || EMBED_MODELS.find((m) => m.id === DEFAULT_EMBED_MODEL);
}

export function modelCardUrl(repo) {
  return `https://huggingface.co/${repo}`;
}

/** "≈34 MB" style label. */
export function sizeLabel(mb) {
  return mb >= 1000 ? `≈${(mb / 1000).toFixed(1)} GB` : `≈${mb} MB`;
}

/**
 * In-browser chat models for answers (WebLLM, WebGPU only).
 *
 * Weights: https://huggingface.co/mlc-ai/<id>/resolve/main/ (MLC's
 * quantized conversions of Qwen2.5, Apache-2.0).
 * Compiled model libraries (WebGPU kernels, ~6 MB each): pinned to an exact
 * commit of github.com/mlc-ai/binary-mlc-llm-libs and verified with SRI
 * hashes (WebLLM checks them before running the code).
 */
export const WEBLLM_LIB_COMMIT = '5b7251f3bdce957be2a7bf73a6f6c560d9874df4';
export const WEBLLM_LIB_BASE = `https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/${WEBLLM_LIB_COMMIT}/web-llm-models/v0_2_87/base/`;

export const LLM_MODELS = [
  {
    id: 'qwen2.5-0.5b',
    label: 'Qwen2.5 0.5B Instruct',
    hint: 'smaller download, faster',
    baseRepo: 'Qwen/Qwen2.5-0.5B-Instruct',
    downloadMB: 300,
    variants: {
      f16: {
        modelId: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
        lib: 'Qwen2-0.5B-Instruct-q4f16_1_cs1k-webgpu.wasm',
        sri: 'sha256-KiA6qSgARP1LbSecLIvz7xHp5FBDW5c+9JTl1GHk8t0=',
        vramMB: 945,
      },
      f32: {
        modelId: 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC',
        lib: 'Qwen2-0.5B-Instruct-q4f32_1_cs1k-webgpu.wasm',
        sri: 'sha256-a6i4+Fvi6G98oWRU0Zm/yD5nLsAQ9PbiZSQMIlBfWCk=',
        vramMB: 1060,
      },
    },
    license: 'Apache-2.0',
    licenseUrl: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct',
  },
  {
    id: 'qwen2.5-1.5b',
    label: 'Qwen2.5 1.5B Instruct',
    hint: 'better answers, bigger download',
    baseRepo: 'Qwen/Qwen2.5-1.5B-Instruct',
    downloadMB: 900,
    variants: {
      f16: {
        modelId: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
        lib: 'Qwen2-1.5B-Instruct-q4f16_1_cs1k-webgpu.wasm',
        sri: 'sha256-FV73NZyFn31kb0xa3FSNd5R12j4xlnAcep1LgoJ1Wag=',
        vramMB: 1630,
      },
      f32: {
        modelId: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
        lib: 'Qwen2-1.5B-Instruct-q4f32_1_cs1k-webgpu.wasm',
        sri: 'sha256-jo5he7dldXq4ZVVwVGlnmIDpY22xDCGY0mqg89HujpA=',
        vramMB: 1890,
      },
    },
    license: 'Apache-2.0',
    licenseUrl: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct',
  },
];
export const DEFAULT_LLM_MODEL = 'qwen2.5-0.5b';

export function getLlmModel(id) {
  return LLM_MODELS.find((m) => m.id === id) || LLM_MODELS.find((m) => m.id === DEFAULT_LLM_MODEL);
}

/** q4f16 needs the GPU's 16-bit float support ("shader-f16"); otherwise use the q4f32 build. */
export function llmVariant(model, hasF16) {
  return model.variants[hasF16 ? 'f16' : 'f32'];
}

export function webllmWeightsUrl(modelId) {
  return `https://huggingface.co/mlc-ai/${modelId}/resolve/main/`;
}

/** WebLLM AppConfig containing only our pinned models (both variants). */
export function webllmAppConfig() {
  const model_list = [];
  for (const m of LLM_MODELS) {
    for (const v of Object.values(m.variants)) {
      model_list.push({
        model: webllmWeightsUrl(v.modelId),
        model_id: v.modelId,
        model_lib: WEBLLM_LIB_BASE + v.lib,
        vram_required_MB: v.vramMB,
        low_resource_required: true,
        overrides: { context_window_size: 4096 },
        integrity: { model_lib: v.sri, onFailure: 'error' },
      });
    }
  }
  return { model_list, cacheBackend: 'cache' };
}
