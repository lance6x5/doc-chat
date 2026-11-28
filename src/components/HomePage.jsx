import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { listChunks } from '../lib/db.js';
import { searchStep, answerStep } from '../lib/pipeline.js';
import { retrieve } from '../lib/search.js';
import { buildRagPrompt, parseAnswer, notFoundAnswer } from '../lib/prompt.js';
import { effectiveMinScore, effectiveModel } from '../lib/settings.js';
import { getProvider, clampMaxTokens } from '../lib/providers/index.js';
import { previewRequest } from '../lib/request.js';
import { getLlmModel, getEmbedModel, LLM_MODELS, sizeLabel } from '../lib/models.js';
import { href } from '../lib/router.js';
import { FAQ } from '../lib/faq.js';
import { CollectionSelect, DropZone, EmbedderStatus, IngestJobs } from './common.jsx';
import AnswerPanel from './AnswerPanel.jsx';
import ResultsList from './ResultsList.jsx';
import PipelinePanel from './PipelinePanel.jsx';
import PassageModal from './PassageModal.jsx';
import Modal from './Modal.jsx';

const IDLE = { status: 'idle', question: '', results: [], relevant: [], prompt: null, answer: null, streamText: '' };
const MODES = [
  ['hybrid', 'Hybrid', 'meaning + keywords'],
  ['semantic', 'Semantic', 'by meaning'],
  ['keyword', 'Keyword', 'exact words'],
];

/** Confirmation before downloading the on-device chat model. */
function WebLlmConsent({ settings, onSettingsChange, onAccept, onClose }) {
  const model = getLlmModel(settings.llmModel);
  return (
    <Modal title="Download an on-device model?" onClose={onClose}>
      <p>
        Written answers without an API key need a small language model running on your GPU. It is downloaded <strong>once</strong> and cached in
        this browser.
      </p>
      <fieldset>
        <legend>Model</legend>
        {LLM_MODELS.map((m) => (
          <label key={m.id} className="radio-row">
            <input type="radio" name="llm-consent" checked={settings.llmModel === m.id} onChange={() => onSettingsChange({ llmModel: m.id })} /> {m.label}{' '}
            <span className="small muted">
              — download {sizeLabel(m.downloadMB)}, {m.hint}
            </span>
          </label>
        ))}
      </fieldset>
      <p className="warning small">
        This is a large download ({sizeLabel(model.downloadMB)} for {model.label}) from huggingface.co plus a ~6 MB model library from
        raw.githubusercontent.com. Use Wi-Fi. It needs about {Math.ceil(model.variants.f32.vramMB / 100) / 10} GB of free GPU memory. Your documents
        are not sent anywhere.
      </p>
      <div className="actions">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            onClose();
            onAccept();
          }}
        >
          Download and use
        </button>
      </div>
    </Modal>
  );
}

export default function HomePage({ titleRef, notify, settings, onSettingsChange, embedder, llm, gpu, library, ingest, keyStore }) {
  const uid = useId();
  const [question, setQuestion] = useState('');
  const [run, setRun] = useState(IDLE);
  const [open, setOpen] = useState(null); // { chunk, label }
  const [consent, setConsent] = useState(false);
  const abortRef = useRef(null);
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => () => abortRef.current?.abort(), []);

  const { collections, docs } = library;
  const names = useMemo(() => new Map(docs.map((d) => [d.id, d.name])), [docs]);
  const docName = useCallback((id) => names.get(id) || 'Deleted document', [names]);
  const scope = settings.collectionId && collections.some((c) => c.id === settings.collectionId) ? settings.collectionId : '';
  const scopeDocs = useMemo(() => docs.filter((d) => !scope || d.collectionId === scope), [docs, scope]);
  const minScore = effectiveMinScore(settings);
  const keywordOnlyDocs = scopeDocs.filter((d) => d.embedModel !== settings.embedModel);
  const provider = getProvider(settings.provider);
  const maxTokens = clampMaxTokens(settings.maxTokens);

  const byokPreview = useMemo(() => {
    if (run.answerMode !== 'byok' || !run.prompt) return null;
    const key = provider.needsKey ? keyStore.get(provider.id) : '';
    return previewRequest(provider, { key, model: effectiveModel(settings, provider.id), maxTokens, system: run.prompt.system, prompt: run.prompt.prompt });
  }, [run.answerMode, run.prompt, provider, keyStore, settings, maxTokens]);

  const generateWebllm = useCallback(
    async (prompt) => {
      setRun((r) => ({ ...r, status: 'generating', streamText: '', error: '' }));
      try {
        const { text, stopReason } = await llm.generate({
          llmModel: settings.llmModel,
          messages: prompt.messages,
          maxTokens,
          onText: (t) => setRun((r) => ({ ...r, streamText: r.streamText + t })),
        });
        setRun((r) => ({ ...r, status: 'answered', answer: { text, parsed: parseAnswer(text, prompt.sources), local: false }, stopReason: stopReason === 'abort' ? 'stopped' : stopReason }));
      } catch (err) {
        setRun((r) => ({ ...r, status: 'searched', error: err.message }));
      }
    },
    [llm, settings.llmModel, maxTokens]
  );

  const ask = async (e) => {
    e?.preventDefault();
    const q = question.trim();
    if (!q) return;
    abortRef.current?.abort();
    const answerMode = settings.answerMode === 'webllm' && !(gpu.available && settings.webllmAccepted) ? 'search' : settings.answerMode;
    setRun({ ...IDLE, status: 'searching', question: q, answerMode });
    try {
      const chunks = await listChunks(scope || undefined);
      const s = await searchStep({
        question: q,
        chunks,
        mode: settings.searchMode,
        topK: settings.topK,
        minScore,
        modelId: settings.embedModel,
        embedQuery: async (text) => (await embedder.embed([text], 'query'))[0],
      });
      const { prompt, answer } = await answerStep({ question: q, retrieval: s, docName, generate: null });
      const next = { ...IDLE, ...s, chunks, question: q, answerMode, prompt, answer: answerMode === 'search' ? null : answer, status: answer ? 'answered' : 'searched' };
      if (answerMode === 'search') next.status = 'searched';
      setRun(next);
      if (answerMode === 'webllm' && prompt) generateWebllm(prompt);
    } catch (err) {
      setRun((r) => ({ ...r, status: 'error', error: err.message || 'Search failed.' }));
    }
  };

  /** Top-k slider: re-run retrieval on the last question without re-embedding it. */
  const changeTopK = (k) => {
    onSettingsChange({ topK: k });
    const r = runRef.current;
    if (!r.chunks || r.status === 'generating' || r.status === 'searching') return;
    const ret = retrieve({ mode: r.mode, query: r.question, queryVec: r.queryVec, chunks: r.chunks, topK: k, minScore, modelId: settings.embedModel });
    const prompt = ret.found ? buildRagPrompt(r.question, ret.relevant, docName) : null;
    setRun({ ...r, ...ret, prompt, answer: r.answerMode !== 'search' && !ret.found ? notFoundAnswer() : null, status: 'searched', streamText: '', error: '' });
  };

  const sendByok = async () => {
    const r = runRef.current;
    if (!r.prompt) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRun((x) => ({ ...x, status: 'generating', streamText: '', error: '', errorKind: null }));
    let text = '';
    try {
      const res = await provider.stream({
        key: provider.needsKey ? keyStore.get(provider.id) : '',
        model: effectiveModel(settings, provider.id),
        maxTokens,
        system: r.prompt.system,
        prompt: r.prompt.prompt,
        signal: ctrl.signal,
        onText: (t) => {
          text += t;
          setRun((x) => ({ ...x, streamText: x.streamText + t }));
        },
      });
      setRun((x) => ({ ...x, status: 'answered', answer: { text, parsed: parseAnswer(text, r.prompt.sources), local: false }, stopReason: res.stopReason }));
    } catch (err) {
      if (err.kind === 'aborted') {
        setRun((x) => ({ ...x, status: 'answered', answer: { text, parsed: parseAnswer(text, r.prompt.sources), local: false }, stopReason: 'stopped' }));
      } else setRun((x) => ({ ...x, status: 'searched', error: err.message, errorKind: err.kind }));
    }
  };

  const stop = () => {
    if (run.answerMode === 'webllm') llm.interrupt();
    else abortRef.current?.abort();
  };

  const chooseAnswerMode = (m) => {
    if (m === 'webllm' && !settings.webllmAccepted) {
      setConsent(true);
      return;
    }
    onSettingsChange({ answerMode: m });
    if (m === 'webllm') llm.load(settings.llmModel).catch(() => {});
  };

  const empty = library.loaded && docs.length === 0;
  const busy = run.status === 'searching' || run.status === 'generating';

  return (
    <section aria-labelledby="page-title">
      <div className="hero">
        <h1 id="page-title" ref={titleRef} tabIndex={-1}>
          Ask your documents. Privately.
        </h1>
        <p className="lead">
          Search and ask questions about your own PDFs, Word files, Markdown and notes. Folio finds the right passages and answers with citations,
          and it all runs in your browser. Turn on <strong>Show the pipeline</strong> to see how retrieval-augmented generation (RAG) works.
        </p>
        <p className="privacy-badge">
          <span aria-hidden="true">🔒</span> Your documents never leave this device
        </p>
      </div>

      {empty ? (
        <div className="panel">
          <h2>Start by adding documents</h2>
          <p className="small">They go into the collection “{collections[0]?.name}”. You can make more collections in the Library.</p>
          <DropZone onFiles={(files) => ingest.addFiles(files, collections[0]?.id)} disabled={!collections.length} />
          <EmbedderStatus embedder={embedder} settings={settings} />
          <IngestJobs ingest={ingest} />
        </div>
      ) : (
        <form className="panel ask" onSubmit={ask} role="search" aria-label="Ask your documents">
          <div className="ask-row">
            <div className="field grow">
              <label htmlFor={`${uid}-q`}>Your question</label>
              <input
                id={`${uid}-q`}
                type="search"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g. How many vacation days carry over?"
                autoComplete="off"
                enterKeyHint="search"
              />
            </div>
            <button type="submit" className="btn primary ask-btn" disabled={!question.trim() || busy}>
              {run.status === 'searching' ? 'Searching…' : 'Ask'}
            </button>
          </div>
          <div className="ask-options">
            <CollectionSelect id={`${uid}-col`} collections={collections} value={scope} onChange={(v) => onSettingsChange({ collectionId: v })} allowAll label="Search in" />
            <fieldset className="field">
              <legend>Search mode</legend>
              <div className="segmented">
                {MODES.map(([id, label, hint]) => (
                  <label key={id} className={settings.searchMode === id ? 'on' : ''} title={hint}>
                    <input type="radio" name={`${uid}-mode`} value={id} checked={settings.searchMode === id} onChange={() => onSettingsChange({ searchMode: id })} />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="field">
              <legend>Answers</legend>
              <div className="segmented">
                <label className={settings.answerMode === 'search' ? 'on' : ''}>
                  <input type="radio" name={`${uid}-ans`} checked={settings.answerMode === 'search'} onChange={() => chooseAnswerMode('search')} />
                  Search only
                </label>
                <label className={`${settings.answerMode === 'webllm' ? 'on' : ''}${gpu.available ? '' : ' disabled'}`} title={gpu.available ? 'Runs a small model on your GPU' : gpu.reason}>
                  <input type="radio" name={`${uid}-ans`} checked={settings.answerMode === 'webllm'} disabled={!gpu.available} onChange={() => chooseAnswerMode('webllm')} />
                  On-device model
                </label>
                <label className={settings.answerMode === 'byok' ? 'on' : ''}>
                  <input type="radio" name={`${uid}-ans`} checked={settings.answerMode === 'byok'} onChange={() => chooseAnswerMode('byok')} />
                  My API key
                </label>
              </div>
            </fieldset>
          </div>
          {gpu.checked && !gpu.available && <p className="small muted">On-device answers need WebGPU. {gpu.reason} Search and your own API key still work.</p>}
          {settings.answerMode === 'webllm' && gpu.available && (
            <div className="small">
              {llm.state.status === 'loading' && (
                <>
                  <p role="status">Loading {getLlmModel(settings.llmModel).label}: {llm.state.text || 'starting…'}</p>
                  <progress max="1" value={llm.state.progress || 0} aria-label="On-device model download progress" />
                </>
              )}
              {llm.state.status === 'ready' && <p className="muted">{getLlmModel(settings.llmModel).label} is ready on your GPU.</p>}
              {llm.state.status === 'idle' && (
                <button type="button" className="btn small-btn" onClick={() => llm.load(settings.llmModel).catch(() => {})}>
                  Load {getLlmModel(settings.llmModel).label}
                </button>
              )}
              {llm.state.status === 'error' && <p className="error">{llm.state.error}</p>}
            </div>
          )}
          {settings.answerMode === 'byok' && (
            <p className="small muted">
              Using {provider.label} ({effectiveModel(settings)}). You'll see exactly what will be sent before anything leaves this device.{' '}
              <a href={href('settings')}>Change provider or key</a>
            </p>
          )}
          <label className="inline pipeline-toggle">
            <input type="checkbox" checked={settings.showPipeline} onChange={(e) => onSettingsChange({ showPipeline: e.target.checked })} /> Show the pipeline
            (learning mode)
          </label>
          {keywordOnlyDocs.length > 0 && settings.searchMode !== 'keyword' && (
            <p className="warning small">
              {keywordOnlyDocs.length} document{keywordOnlyDocs.length === 1 ? ' has' : 's have'} no embeddings for {getEmbedModel(settings.embedModel).label} yet,
              so {keywordOnlyDocs.length === 1 ? 'it is' : 'they are'} only found by keywords.{' '}
              <button type="button" className="link-btn" onClick={() => ingest.embedExisting(keywordOnlyDocs)} disabled={ingest.busy}>
                Create embeddings now
              </button>
            </p>
          )}
          <EmbedderStatus embedder={embedder} settings={settings} />
          {ingest.busy && <IngestJobs ingest={ingest} />}
        </form>
      )}

      {run.status === 'error' && (
        <p className="error" role="alert">
          {run.error}
        </p>
      )}
      {run.embedError && (
        <p className="warning small" role="note">
          The question couldn't be embedded ({run.embedError.message}), so keyword search was used instead.
        </p>
      )}

      <AnswerPanel
        run={run}
        settings={settings}
        keyStore={keyStore}
        byokPreview={byokPreview}
        onSend={sendByok}
        onStop={stop}
        onCite={(s) => setOpen({ chunk: s.chunk, label: `Source ${s.n} · ${docName(s.chunk.docId)}` })}
        notify={notify}
      />

      {settings.showPipeline && !empty && (
        <PipelinePanel
          run={run}
          docName={docName}
          settings={settings}
          onSettingsChange={onSettingsChange}
          scopeDocs={scopeDocs}
          minScore={minScore}
          byokPreview={byokPreview}
          onTopK={changeTopK}
          onReindex={() => ingest.reindex(scopeDocs.filter((d) => d.chunking && (d.chunking.chunkTokens !== settings.chunkTokens || d.chunking.overlapTokens !== settings.overlapTokens)))}
          reindexBusy={ingest.busy}
        />
      )}

      {run.question && run.status !== 'searching' && (
        <section className="panel" aria-labelledby={`${uid}-res`}>
          <h2 id={`${uid}-res`}>
            Passages found <span className="small muted">({run.mode} search, top {settings.topK})</span>
          </h2>
          {run.fellBackToKeyword && !run.embedError && <p className="small muted">These documents have no embeddings yet, so keyword search was used.</p>}
          <ResultsList run={run} docName={docName} minScore={minScore} onOpen={(chunk, label) => setOpen({ chunk, label })} />
        </section>
      )}

      {open && <PassageModal chunk={open.chunk} docName={docName(open.chunk.docId)} label={open.label} onClose={() => setOpen(null)} />}
      {consent && (
        <WebLlmConsent
          settings={settings}
          onSettingsChange={onSettingsChange}
          onClose={() => setConsent(false)}
          onAccept={() => {
            onSettingsChange({ webllmAccepted: true, answerMode: 'webllm' });
            llm.load(settings.llmModel).catch(() => {});
          }}
        />
      )}

      <section className="landing" aria-labelledby="how">
        <h2 id="how">How it works</h2>
        <ol className="steps">
          <li>
            <strong>Add documents.</strong> PDF, Word, Markdown and text files are read in your browser and split into overlapping passages (chunks),
            keeping the file name, page and heading of each.
          </li>
          <li>
            <strong>Embed.</strong> A small open-source model turns every passage into a list of numbers that captures its meaning, in a background
            worker. Everything is saved in this browser.
          </li>
          <li>
            <strong>Ask.</strong> Your question is embedded the same way and compared with every passage (cosine similarity), optionally combined with
            keyword search.
          </li>
          <li>
            <strong>Answer (optional).</strong> The best passages go to an on-device model, or to your own AI provider after you've reviewed the exact
            request. Answers cite their sources, and Folio says “I couldn't find that in your documents” instead of guessing.
          </li>
        </ol>
        <p className="small">
          Index state: {docs.length} document{docs.length === 1 ? '' : 's'}, {docs.filter((d) => d.embedModel === settings.embedModel).length} with
          embeddings. <a href={href('library')}>Manage the library</a> · <a href={href('about')}>Models and privacy</a>
        </p>
        <h2 id="faq">Questions and answers</h2>
        <div className="faq">
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
        <p className="small muted">
          More private tools: <a href="https://lance6x5.github.io/private-file-toolkit/">Fileward</a> (PDF and image tools, no uploads) ·{' '}
          <a href="https://lance6x5.github.io/prompt-library/">Promptvault</a> (prompt library) · <a href="https://lance6x5.github.io/">all apps</a>
        </p>
      </section>
    </section>
  );
}
