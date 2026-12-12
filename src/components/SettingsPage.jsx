import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { maskKey } from '../lib/keyStore.js';
import { KEYED_PROVIDERS, KEY_NOTICE, getProvider } from '../lib/providers/index.js';
import { EMBED_MODELS, LLM_MODELS, getEmbedModel, modelCardUrl, sizeLabel } from '../lib/models.js';
import { clearEmbedModels, clearLlmModels, clearAllModels, listCachedModels, storageEstimate, requestPersistentStorage } from '../lib/modelCache.js';
import { formatBytes } from '../lib/progress.js';
import { dumpAll, restoreAll, clearAll } from '../lib/db.js';
import { buildBackup, parseBackup } from '../lib/library.js';
import { clearSettings, effectiveMinScore } from '../lib/settings.js';
import { clearNotes } from '../lib/notes.js';
import { clampChunking, LIMITS } from '../lib/chunking.js';
import { downloadText } from '../lib/browser.js';
import { APP_VERSION } from '../lib/feedback.js';
import ModelFields from './ModelFields.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { EmbedderStatus } from './common.jsx';

const hostOf = (origin) => origin.replace(/^https?:\/\//, '');

/** One provider's key slot (from Promptvault): status, forget, replace, remember-on-device. */
function KeySlot({ provider, keyStore, onKeyChange, notify }) {
  const uid = useId();
  const [draft, setDraft] = useState('');
  const [remember, setRemember] = useState(keyStore.isRemembered(provider.id));
  const savedKey = keyStore.get(provider.id);
  const name = provider.shortLabel;

  const saveKey = (e) => {
    e.preventDefault();
    if (!draft.trim()) return;
    keyStore.set(provider.id, draft, remember);
    setDraft('');
    onKeyChange();
    notify(remember ? `${name} key saved on this device` : `${name} key saved for this tab only`);
  };

  const toggleRemember = (checked) => {
    setRemember(checked);
    if (savedKey) {
      keyStore.setRemember(provider.id, checked);
      onKeyChange();
      notify(checked ? `${name} key will be remembered on this device` : `${name} key removed from device storage (kept for this tab)`);
    }
  };

  return (
    <details className="key-slot" open={Boolean(savedKey) || undefined}>
      <summary>
        <strong>{provider.label}</strong> <span className="small muted">{savedKey ? `key ${maskKey(savedKey)}` : 'no key'}</span>
      </summary>
      <p className="small muted">
        Sent only to <code>{hostOf(provider.origin)}</code>.{' '}
        <a href={provider.keyHelpUrl} target="_blank" rel="noopener noreferrer">
          Get a {name} key
        </a>{' '}
        (create a dedicated key with a spending limit).
      </p>
      {savedKey ? (
        <div className="key-status">
          <p>
            Current key: <code aria-label={`Key ending in ${savedKey.slice(-4)}`}>{maskKey(savedKey)}</code>{' '}
            <span className="small muted">({keyStore.isRemembered(provider.id) ? 'remembered on this device' : 'in memory only — cleared when this tab closes'})</span>
          </p>
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              keyStore.forget(provider.id);
              setRemember(false);
              onKeyChange();
              notify(`${name} key forgotten`);
            }}
          >
            Forget key
          </button>
        </div>
      ) : (
        <p className="small">No key set.</p>
      )}
      <form onSubmit={saveKey} className="key-form">
        <div className="field">
          <label htmlFor={`${uid}-key`}>{savedKey ? `Replace ${name} API key` : `${name} API key`}</label>
          <input id={`${uid}-key`} type="password" value={draft} onChange={(e) => setDraft(e.target.value)} autoComplete="off" spellCheck="false" placeholder="Paste your key" />
        </div>
        <div className="field checkbox-field">
          <label>
            <input type="checkbox" checked={remember} onChange={(e) => toggleRemember(e.target.checked)} /> Remember on this device
          </label>
          {remember && (
            <p className="warning small" role="note">
              Warning: the key will be saved in this browser's localStorage. Anyone with access to this browser or device (including browser extensions)
              could read it. Use only on a personal device.
            </p>
          )}
        </div>
        <button type="submit" className="btn primary" disabled={!draft.trim()}>
          Save key
        </button>
      </form>
    </details>
  );
}

function CacheTable({ title, rows, label, onRemove }) {
  if (!rows.length) return <p className="small">No {title} downloaded.</p>;
  return (
    <table className="simple-table">
      <caption className="visually-hidden">{title}</caption>
      <thead>
        <tr>
          <th scope="col">Model</th>
          <th scope="col">Files</th>
          <th scope="col">Size</th>
          <th scope="col">
            <span className="visually-hidden">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((m) => (
          <tr key={m.repo}>
            <td>
              {label(m.repo)} <span className="small muted">({m.repo})</span>
            </td>
            <td>{m.files}</td>
            <td>{formatBytes(m.bytes)}</td>
            <td>
              <button type="button" className="btn small-btn" onClick={() => onRemove(m.repo)}>
                Remove
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ModelStorage({ embedder, llm, settings, notify }) {
  const [list, setList] = useState(null);
  const [est, setEst] = useState(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const refresh = useCallback(async () => {
    setList(await listCachedModels().catch(() => ({ embed: [], llm: [] })));
    setEst(await storageEstimate());
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh, embedder.state.readyModel, llm.state.status]);
  const total = list ? [...list.embed, ...list.llm].reduce((n, m) => n + m.bytes, 0) : 0;
  const embedLabel = (repo) => EMBED_MODELS.find((m) => m.repo === repo)?.label || repo;
  const llmLabel = (repo) => {
    const hit = LLM_MODELS.find((m) => Object.values(m.variants).some((v) => repo.endsWith(v.modelId) || repo === `lib:${v.lib.replace(/_cs\d+k-webgpu\.wasm$/, '')}`));
    return hit ? `${hit.label}${repo.startsWith('lib:') ? ' (model library)' : ''}` : repo;
  };

  return (
    <div className="panel">
      <h2>Downloaded models</h2>
      <p className="small muted">
        Model files are cached in this browser (Cache API) so they download only once.
        {est ? ` This site currently uses ${formatBytes(est.usage)} of storage in total (models and documents).` : ''}
      </p>
      {list === null ? (
        <p role="status">Checking…</p>
      ) : (
        <>
          <h3>Embedding models</h3>
          <CacheTable
            title="embedding models"
            rows={list.embed}
            label={embedLabel}
            onRemove={async (repo) => {
              embedder.abort();
              await clearEmbedModels(repo);
              notify(`Removed ${embedLabel(repo)}`);
              refresh();
            }}
          />
          <h3>On-device chat models</h3>
          <CacheTable
            title="chat models"
            rows={list.llm}
            label={llmLabel}
            onRemove={async (repo) => {
              llm.unload();
              await clearLlmModels(repo);
              notify(`Removed ${llmLabel(repo)}`);
              refresh();
            }}
          />
        </>
      )}
      <div className="actions start">
        <button
          type="button"
          className="btn"
          onClick={() => {
            requestPersistentStorage();
            embedder.preload();
          }}
          disabled={embedder.state.status === 'loading'}
        >
          Download {getEmbedModel(settings.embedModel).label} now
        </button>
        <button type="button" className="btn danger" disabled={!total} onClick={() => setConfirmAll(true)}>
          Clear downloaded models ({formatBytes(total)})
        </button>
      </div>
      <EmbedderStatus embedder={embedder} settings={settings} />
      {confirmAll && (
        <ConfirmDialog
          title="Clear downloaded models?"
          message="All embedding and chat model files are removed from this browser. They download again when needed. Your documents and their embeddings are not affected."
          confirmLabel="Clear models"
          danger
          onClose={() => setConfirmAll(false)}
          onConfirm={async () => {
            embedder.abort();
            llm.unload();
            await clearAllModels();
            notify('Downloaded models cleared');
            refresh();
          }}
        />
      )}
    </div>
  );
}

function DataPanel({ notify, keyStore, onReset, embedder, llm, library, ingest }) {
  const fileRef = useRef(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const exportAll = async () => {
    const data = await dumpAll();
    downloadText(JSON.stringify(buildBackup(data, APP_VERSION)), `folio-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    notify(`Exported ${data.docs.length} document${data.docs.length === 1 ? '' : 's'}`);
  };

  const importFile = async (file) => {
    if (!file) return;
    try {
      const data = parseBackup(await file.text());
      await restoreAll(data);
      await library.refresh();
      notify(`Imported ${data.collections.length} collection${data.collections.length === 1 ? '' : 's'} and ${data.docs.length} document${data.docs.length === 1 ? '' : 's'}`);
    } catch (err) {
      notify(err.message || 'Import failed');
    }
  };

  return (
    <div className="panel">
      <h2>Your data</h2>
      <p className="small muted">
        Collections, documents (their extracted text), chunks and embeddings are stored only in this browser. Back them up as one JSON file
        (embeddings included, so nothing needs to be re-computed); restore it here on any device. Importing adds to or updates what's already here.
      </p>
      <div className="actions start">
        <button type="button" className="btn" onClick={exportAll}>
          Export all (JSON)
        </button>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          Import (JSON)
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          tabIndex={-1}
          aria-label="Import a Folio backup"
          onChange={(e) => {
            importFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button type="button" className="btn danger" onClick={() => setConfirmReset(true)}>
          Reset all data
        </button>
      </div>
      {confirmReset && (
        <ConfirmDialog
          title="Reset all data?"
          message="This deletes every collection, document, chunk and embedding, your settings, your earlier questions, any remembered API keys and the downloaded models from this browser. Export a backup first if you want to keep anything."
          confirmLabel="Delete everything"
          danger
          requireText="RESET"
          onClose={() => setConfirmReset(false)}
          onConfirm={async () => {
            ingest.cancel();
            embedder.abort();
            llm.unload();
            await clearAll();
            keyStore.forgetAll();
            clearSettings();
            clearNotes();
            await clearAllModels();
            onReset();
            notify('All data reset');
          }}
        />
      )}
    </div>
  );
}

export default function SettingsPage(props) {
  const { settings, onSettingsChange: onChange, keyStore, onKeyChange, notify, titleRef, gpu, ingest } = props;
  const uid = useId();
  const [slotsVersion, setSlotsVersion] = useState(0);
  const active = getProvider(settings.provider);
  const anyKey = KEYED_PROVIDERS.some((p) => keyStore.has(p.id));
  const embedModel = getEmbedModel(settings.embedModel);
  const chunking = clampChunking({ chunkTokens: settings.chunkTokens, overlapTokens: settings.overlapTokens });

  return (
    <section aria-labelledby="page-title">
      <h1 id="page-title" ref={titleRef} tabIndex={-1}>
        Settings
      </h1>

      <div className="panel">
        <h2>Embeddings and search</h2>
        <fieldset>
          <legend>Embedding model</legend>
          <div className="radio-cards two">
            {EMBED_MODELS.map((m) => (
              <label key={m.id} className={`radio-card${settings.embedModel === m.id ? ' selected' : ''}`}>
                <input type="radio" name={`${uid}-em`} checked={settings.embedModel === m.id} onChange={() => onChange({ embedModel: m.id, minScore: null })} disabled={ingest.busy} />
                <span className="rc-title">{m.label}</span>
                <span className="rc-meta small">
                  {m.hint} · {sizeLabel(m.sizeMB.wasm)} (WASM) / {sizeLabel(m.sizeMB.webgpu)} (WebGPU) · reads up to {m.maxTokens} tokens · {m.license}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="small muted">Switching models means documents need new embeddings (the Library offers a button); until then they're found by keywords.</p>
        <div className="grid-2">
          <div className="field">
            <label htmlFor={`${uid}-backend`}>Compute backend</label>
            <select id={`${uid}-backend`} value={settings.backend} onChange={(e) => onChange({ backend: e.target.value })} disabled={ingest.busy}>
              <option value="auto">Automatic (WebGPU when available, else WASM)</option>
              <option value="wasm">WASM only (CPU)</option>
            </select>
            <p className="small muted">{gpu.available ? 'WebGPU is available in this browser.' : `WASM will be used. ${gpu.reason}`}</p>
          </div>
          <div className="field">
            <label htmlFor={`${uid}-min`}>Relevance cut-off (cosine similarity)</label>
            <input
              id={`${uid}-min`}
              type="number"
              min="0"
              max="1"
              step="0.01"
              value={effectiveMinScore(settings)}
              onChange={(e) => onChange({ minScore: e.target.value === '' ? null : Math.min(1, Math.max(0, Number(e.target.value))) })}
            />
            <p className="small muted">
              Passages below this aren't used for answers. Default for {embedModel.label}: {embedModel.minScore}.{' '}
              {settings.minScore != null && (
                <button type="button" className="link-btn" onClick={() => onChange({ minScore: null })}>
                  Use default
                </button>
              )}
            </p>
          </div>
          <div className="field">
            <label htmlFor={`${uid}-size`}>Chunk size (tokens)</label>
            <input
              id={`${uid}-size`}
              type="number"
              min={LIMITS.minChunk}
              max={LIMITS.maxChunk}
              step="50"
              value={settings.chunkTokens}
              onChange={(e) => onChange({ chunkTokens: Number(e.target.value) })}
              onBlur={() => onChange(chunking)}
            />
          </div>
          <div className="field">
            <label htmlFor={`${uid}-ov`}>Overlap (tokens)</label>
            <input
              id={`${uid}-ov`}
              type="number"
              min="0"
              max={Math.floor(chunking.chunkTokens / 2)}
              step="5"
              value={settings.overlapTokens}
              onChange={(e) => onChange({ overlapTokens: Number(e.target.value) })}
              onBlur={() => onChange(chunking)}
            />
          </div>
        </div>
        <p className="small muted">Chunk settings apply to new documents and to “Re-process”. A token is roughly ¾ of a word.</p>
      </div>

      <ModelStorage {...props} />

      <div className="panel">
        <h2>On-device answers (WebLLM)</h2>
        {gpu.available ? (
          <>
            <fieldset>
              <legend>Chat model</legend>
              <div className="radio-cards two">
                {LLM_MODELS.map((m) => (
                  <label key={m.id} className={`radio-card${settings.llmModel === m.id ? ' selected' : ''}`}>
                    <input type="radio" name={`${uid}-llm`} checked={settings.llmModel === m.id} onChange={() => onChange({ llmModel: m.id })} />
                    <span className="rc-title">{m.label}</span>
                    <span className="rc-meta small">
                      {m.hint} · download {sizeLabel(m.downloadMB)} · {m.license}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="small muted">
              Uses {gpu.hasF16 ? '16-bit (q4f16) builds: your GPU supports shader-f16.' : '32-bit (q4f32) builds, because your GPU lacks shader-f16.'} The model
              downloads the first time you pick “On-device model” on the Ask page.
            </p>
          </>
        ) : (
          <p>{gpu.checked ? gpu.reason : 'Checking WebGPU…'} On-device answers need WebGPU (recent Chrome or Edge on desktop, for example). Search and your own API key still work.</p>
        )}
      </div>

      <div className="panel">
        <h2>Answers with your own API key (optional)</h2>
        <p className="notice" role="note">
          <strong>{KEY_NOTICE}</strong>
        </p>
        <p className="small muted">
          When you choose “My API key” on the Ask page, only your question and the top retrieved passages are sent, directly from your browser to the
          provider below, after you've seen the exact request. Folio has no server. Each key is kept in its own slot and only ever sent to that provider’s
          API.
        </p>
        <h3>Provider and model</h3>
        <ModelFields settings={settings} onChange={onChange} getKey={(id) => keyStore.get(id)} notify={notify} />
        {!active.needsKey && (
          <div className="notice small" role="note">
            <p>
              <strong>Ollama runs models locally and needs no key.</strong> It only works on the computer that runs Ollama, which must allow this site’s
              origin. Start it with:
            </p>
            <pre className="raw">OLLAMA_ORIGINS=https://lance6x5.github.io ollama serve</pre>
          </div>
        )}
        <h3>API keys</h3>
        <div className="key-slots" key={slotsVersion}>
          {KEYED_PROVIDERS.map((p) => (
            <KeySlot key={p.id} provider={p} keyStore={keyStore} onKeyChange={onKeyChange} notify={notify} />
          ))}
        </div>
        <div className="actions start">
          <button
            type="button"
            className="btn danger"
            disabled={!anyKey}
            onClick={() => {
              keyStore.forgetAll();
              setSlotsVersion((v) => v + 1);
              onKeyChange();
              notify('All keys forgotten');
            }}
          >
            Forget all keys
          </button>
        </div>
      </div>

      <DataPanel {...props} />

      <p className="small muted">
        Model cards:{' '}
        {EMBED_MODELS.map((m) => (
          <span key={m.id}>
            <a href={modelCardUrl(m.repo)} target="_blank" rel="noopener noreferrer">
              {m.repo}
            </a>
            ,{' '}
          </span>
        ))}
        {LLM_MODELS.map((m, i) => (
          <span key={m.id}>
            {i ? ', ' : ''}
            <a href={m.licenseUrl} target="_blank" rel="noopener noreferrer">
              {m.baseRepo}
            </a>
          </span>
        ))}
        .
      </p>
    </section>
  );
}
