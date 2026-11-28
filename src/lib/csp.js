/**
 * Production Content-Security-Policy (injected as a <meta> tag by vite.config.js;
 * the dev server skips it because HMR needs inline scripts and websockets).
 *
 * connect-src lists EXACTLY what the app may talk to - no wildcards:
 *  - 'self' (the app, its self-hosted ONNX Runtime and pdf.js files) plus
 *    blob:/data: for local-only object URLs.
 *  - MODEL_HOSTS: where model weights come from. Transformers.js (embedding
 *    model) and WebLLM (optional chat model) request
 *    huggingface.co/<repo>/resolve/<revision>/<file>; large files answer with a
 *    redirect to Hugging Face's storage CDNs (Xet bridge or the older LFS
 *    CDNs), and a redirect target must be allowed too.
 *  - WEBLLM_LIB_HOSTS: WebLLM's compiled WebGPU model libraries, fetched from
 *    an exact commit of github.com/mlc-ai/binary-mlc-llm-libs on
 *    raw.githubusercontent.com and checked against SRI hashes (src/lib/models.js).
 *    Only contacted if the user turns on the on-device chat model.
 *  - The bring-your-own-key AI providers (src/lib/providers/*), contacted only
 *    when the user presses Send after reviewing the exact request, plus a
 *    local Ollama server on its default port.
 * Documents never travel over any of these connections. No analytics and no
 * visit counter: nothing else is allowed.
 *
 * Workers (embeddings, WebLLM, pdf.js) are started from blob: URLs
 * (src/lib/worker-client.js), so they inherit this same policy.
 */
export const MODEL_HOSTS = [
  'https://huggingface.co',
  'https://cas-bridge.xethub.hf.co',
  'https://cdn-lfs.hf.co',
  'https://cdn-lfs-us-1.hf.co',
  'https://cdn-lfs-eu-1.hf.co',
  'https://cdn-lfs.huggingface.co',
];

export const WEBLLM_LIB_HOSTS = ['https://raw.githubusercontent.com'];

export const PROVIDER_HOSTS = [
  'https://api.anthropic.com',
  'https://api.openai.com',
  'https://generativelanguage.googleapis.com',
  'https://openrouter.ai',
  'http://localhost:11434',
  'http://127.0.0.1:11434',
];

export const CONNECT_SRC = ["'self'", 'blob:', 'data:', ...MODEL_HOSTS, ...WEBLLM_LIB_HOSTS, ...PROVIDER_HOSTS];

/**
 * The full policy string. 'wasm-unsafe-eval' lets ONNX Runtime, WebLLM and
 * the tokenizer compile their WebAssembly (it does not allow JavaScript eval).
 */
export function buildCsp() {
  return [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${CONNECT_SRC.join(' ')}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
}
