import { DEFAULT_MAX_TOKENS, DEFAULT_PROVIDER, getProvider, PROVIDER_IDS } from './providers/index.js';
import { DEFAULT_EMBED_MODEL, DEFAULT_LLM_MODEL, EMBED_MODELS, LLM_MODELS, getEmbedModel } from './models.js';
import { DEFAULT_CHUNKING, clampChunking } from './chunking.js';
import { SEARCH_MODES, DEFAULT_TOP_K } from './search.js';

/** Small UI settings kept in localStorage (never an API key - see keyStore.js). */
export const SETTINGS_KEY = 'folio.settings';
export const ANSWER_MODES = ['search', 'webllm', 'byok'];

export const DEFAULT_SETTINGS = {
  // Ingestion
  embedModel: DEFAULT_EMBED_MODEL,
  backend: 'auto', // 'auto' (WebGPU when available) | 'wasm'
  chunkTokens: DEFAULT_CHUNKING.chunkTokens,
  overlapTokens: DEFAULT_CHUNKING.overlapTokens,
  // Search
  searchMode: 'hybrid',
  topK: DEFAULT_TOP_K,
  minScore: null, // null = the embedding model's default cut-off
  collectionId: '', // '' = all collections
  // Answers
  answerMode: 'search', // 'search' | 'webllm' | 'byok'
  llmModel: DEFAULT_LLM_MODEL,
  webllmAccepted: false, // the user accepted the download-size warning
  showPipeline: false,
  // Bring-your-own-key (same shape as Promptvault / Hushscribe)
  provider: DEFAULT_PROVIDER,
  models: {},
  customModels: {},
  fetchedModels: {},
  maxTokens: DEFAULT_MAX_TOKENS,
};

/** Normalise stored settings, dropping anything unknown or invalid. */
export function migrateSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const s = { ...DEFAULT_SETTINGS };
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? { ...v } : {});
  if (EMBED_MODELS.some((m) => m.id === r.embedModel)) s.embedModel = r.embedModel;
  s.backend = r.backend === 'wasm' ? 'wasm' : 'auto';
  const c = clampChunking({ chunkTokens: r.chunkTokens ?? s.chunkTokens, overlapTokens: r.overlapTokens ?? s.overlapTokens });
  s.chunkTokens = c.chunkTokens;
  s.overlapTokens = c.overlapTokens;
  if (SEARCH_MODES.includes(r.searchMode)) s.searchMode = r.searchMode;
  const k = Math.round(Number(r.topK));
  if (k >= 1 && k <= 10) s.topK = k;
  if (r.minScore !== null && Number(r.minScore) >= -1 && Number(r.minScore) <= 1 && r.minScore !== '') s.minScore = Number(r.minScore);
  if (typeof r.collectionId === 'string') s.collectionId = r.collectionId;
  if (ANSWER_MODES.includes(r.answerMode)) s.answerMode = r.answerMode;
  if (LLM_MODELS.some((m) => m.id === r.llmModel)) s.llmModel = r.llmModel;
  s.webllmAccepted = r.webllmAccepted === true;
  s.showPipeline = r.showPipeline === true;
  if (PROVIDER_IDS.includes(r.provider)) s.provider = r.provider;
  s.models = obj(r.models);
  s.customModels = obj(r.customModels);
  s.fetchedModels = obj(r.fetchedModels);
  if (r.maxTokens === '' || Number(r.maxTokens) > 0) s.maxTokens = r.maxTokens;
  return s;
}

/** Relevance cut-off in effect (user override or the model default). */
export function effectiveMinScore(s) {
  return s.minScore == null ? getEmbedModel(s.embedModel).minScore : s.minScore;
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return migrateSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return migrateSettings(null);
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage full or unavailable - settings just won't persist */
  }
}

export function clearSettings() {
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    /* ignore */
  }
}

/** The model selection for a provider: a model id or 'custom'. */
export function selectedModel(s, providerId = s.provider) {
  return s.models?.[providerId] || getProvider(providerId).defaultModel;
}

/** Resolve the effective model id for a provider (default: the active one). */
export function effectiveModel(s, providerId = s.provider) {
  const provider = getProvider(providerId);
  const sel = selectedModel(s, providerId);
  if (sel === 'custom') return String(s.customModels?.[providerId] || '').trim() || provider.defaultModel;
  return sel;
}

/** Patch helper: set one provider's entry in a per-provider map. */
export function withProviderValue(s, field, providerId, value) {
  return { [field]: { ...(s[field] || {}), [providerId]: value } };
}
