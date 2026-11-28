/**
 * Optional on-device chat model (WebLLM on WebGPU), off the main thread.
 * Only started when the user turns on "On-device model" and accepts the
 * download. It receives the assembled prompt (question + retrieved
 * passages) and streams the answer back. Nothing is sent anywhere: the only
 * requests are the model weights (Hugging Face) and the pinned, SRI-checked
 * model library (raw.githubusercontent.com), both cached by WebLLM.
 */
import { CreateMLCEngine } from '@mlc-ai/web-llm';
import { webllmAppConfig } from '../lib/models.js';

const post = (msg) => self.postMessage(msg);
let engine = null;
let loadedId = null;
let loading = null;

async function ensure(modelId) {
  if (engine && loadedId === modelId) return engine;
  const run = async () => {
    const onProgress = (r) => post({ type: 'download', progress: r.progress, text: r.text });
    if (!engine) {
      engine = await CreateMLCEngine(modelId, { appConfig: webllmAppConfig(), initProgressCallback: onProgress });
    } else {
      engine.setInitProgressCallback?.(onProgress);
      await engine.reload(modelId);
    }
    loadedId = modelId;
    post({ type: 'status', phase: 'ready', modelId });
    return engine;
  };
  loading = (loading || Promise.resolve()).then(run, run);
  return loading;
}

async function chat({ id, modelId, messages, maxTokens }) {
  const eng = await ensure(modelId);
  const stream = await eng.chat.completions.create({ messages, stream: true, temperature: 0.2, max_tokens: maxTokens || 512, stream_options: { include_usage: true } });
  let stopReason = null;
  for await (const chunk of stream) {
    const delta = chunk.choices?.[0]?.delta?.content;
    if (delta) post({ type: 'progress', id, delta });
    if (chunk.choices?.[0]?.finish_reason) stopReason = chunk.choices[0].finish_reason;
  }
  post({ type: 'result', id, stopReason });
}

const short = (err) => String(err?.message || err || 'unknown error').slice(0, 200);

function friendly(err) {
  const m = short(err);
  if (/fetch|network|Failed to load|NetworkError|403|404|Content Security Policy/i.test(m)) {
    return `Couldn't download the on-device model (${m}). If a firewall or content filter blocks huggingface.co or raw.githubusercontent.com, use search only or your own API key instead.`;
  }
  if (/integrity/i.test(m)) return `The model library failed its integrity check, so it was not run (${m}).`;
  if (/memory|OOM|allocation|device lost|DeviceLost/i.test(m)) return `Your GPU ran out of memory (${m}). Try the smaller model or close other tabs.`;
  if (/shader-f16|feature/i.test(m)) return `Your GPU doesn't support a feature this model needs (${m}).`;
  return `The on-device model failed: ${m}`;
}

self.onmessage = async (e) => {
  const msg = e.data || {};
  try {
    if (msg.type === 'load') {
      await ensure(msg.modelId);
      post({ type: 'result', id: msg.id });
    } else if (msg.type === 'chat') await chat(msg);
    else if (msg.type === 'interrupt') engine?.interruptGenerate();
  } catch (err) {
    post({ type: 'error', id: msg.id, message: friendly(err) });
  }
};
