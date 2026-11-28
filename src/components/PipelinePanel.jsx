import { useId, useMemo } from 'react';
import { previewVector, norm } from '../lib/vector.js';
import { chunkDocument, clampChunking, pageLabel, LIMITS } from '../lib/chunking.js';
import { scoreLabel, isRelevant } from '../lib/search.js';
import { getEmbedModel } from '../lib/models.js';
import { previewText } from '../lib/request.js';

function Step({ n, title, explain, children }) {
  return (
    <li className="step">
      <h3>
        <span className="step-n" aria-hidden="true">
          {n}
        </span>{' '}
        {title}
      </h3>
      <p className="explain">{explain}</p>
      {children}
    </li>
  );
}

/**
 * Learning mode ("Show the pipeline"): every step of retrieval-augmented
 * generation with a plain-language explanation, plus sliders for chunk
 * size, overlap and top-k.
 */
export default function PipelinePanel({ run, docName, settings, onSettingsChange, scopeDocs, minScore, byokPreview, onTopK, onReindex, reindexBusy }) {
  const uid = useId();
  const model = getEmbedModel(settings.embedModel);
  const chunking = clampChunking({ chunkTokens: settings.chunkTokens, overlapTokens: settings.overlapTokens });
  const maxOverlap = Math.floor(chunking.chunkTokens * LIMITS.maxOverlapRatio);

  // How many chunks the documents in scope would have with the slider values (computed locally, nothing is saved).
  const counts = useMemo(() => {
    let now = 0;
    let next = 0;
    for (const d of scopeDocs) {
      now += d.chunkCount || 0;
      if (Array.isArray(d.blocks)) next += chunkDocument(d.blocks, chunking).chunks.length;
    }
    return { now, next };
  }, [scopeDocs, chunking.chunkTokens, chunking.overlapTokens]);
  const outdated = scopeDocs.filter((d) => d.chunking && (d.chunking.chunkTokens !== chunking.chunkTokens || d.chunking.overlapTokens !== chunking.overlapTokens));

  return (
    <section className="panel pipeline" aria-labelledby={`${uid}-h`}>
      <h2 id={`${uid}-h`}>The pipeline, step by step</h2>
      <p className="small">
        This is retrieval-augmented generation (RAG): find the passages that match the question, then let a language model answer only from them.
        Everything up to step 3 runs in your browser.
      </p>

      <div className="sliders">
        <div className="field">
          <label htmlFor={`${uid}-size`}>
            Chunk size: <strong>{chunking.chunkTokens} tokens</strong> <span className="muted small">(≈{Math.round(chunking.chunkTokens * 0.75)} words)</span>
          </label>
          <input
            id={`${uid}-size`}
            type="range"
            min={LIMITS.minChunk}
            max={LIMITS.maxChunk}
            step="50"
            value={chunking.chunkTokens}
            onChange={(e) => {
              const size = Number(e.target.value);
              onSettingsChange(clampChunking({ chunkTokens: size, overlapTokens: settings.overlapTokens }));
            }}
          />
        </div>
        <div className="field">
          <label htmlFor={`${uid}-overlap`}>
            Overlap: <strong>{chunking.overlapTokens} tokens</strong>
          </label>
          <input
            id={`${uid}-overlap`}
            type="range"
            min="0"
            max={maxOverlap}
            step="5"
            value={chunking.overlapTokens}
            onChange={(e) => onSettingsChange({ overlapTokens: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${uid}-k`}>
            Top-k: <strong>{settings.topK} passages</strong>
          </label>
          <input id={`${uid}-k`} type="range" min="1" max="10" step="1" value={settings.topK} onChange={(e) => onTopK(Number(e.target.value))} />
        </div>
      </div>
      <p className="small explain">
        <strong>Chunk size</strong> sets how much text each passage holds: small chunks are precise but can cut an answer in half; big chunks keep
        context but dilute the match. <strong>Overlap</strong> repeats the end of one chunk at the start of the next, so a sentence on the boundary
        isn't lost. <strong>Top-k</strong> is how many passages are retrieved and shown to the model; changing it re-runs the search instantly.
      </p>
      {scopeDocs.length > 0 && (
        <div className="notice small">
          <p>
            Chunk size and overlap apply when documents are processed. With these settings the {scopeDocs.length} document
            {scopeDocs.length === 1 ? '' : 's'} in this search would have <strong>{counts.next}</strong> chunks (now {counts.now}).
          </p>
          <button type="button" className="btn small-btn" onClick={onReindex} disabled={reindexBusy || !outdated.length}>
            {outdated.length ? `Re-process ${outdated.length} document${outdated.length === 1 ? '' : 's'} with these settings` : 'All documents use these settings'}
          </button>
        </div>
      )}

      {!run.question ? (
        <p className="muted">Ask a question above to see each step filled in.</p>
      ) : (
        <ol className="steps-list">
          <Step
            n="1"
            title="Turn the question into numbers (embedding)"
            explain={`An embedding model reads text and outputs a list of ${model.dims} numbers that capture its meaning. Texts about the same thing get similar lists. Your documents were embedded the same way when you added them.`}
          >
            {run.mode === 'keyword' ? (
              <p className="small">{run.fellBackToKeyword ? 'Skipped: no embedding was available (see the note above), so keyword search was used.' : 'Skipped: keyword search compares words, not meanings.'}</p>
            ) : run.queryVec ? (
              <>
                <p className="small">
                  Text embedded:{' '}
                  <code>
                    {model.queryPrefix ? <span className="muted">{model.queryPrefix}</span> : null}
                    {run.question}
                  </code>
                  {model.queryPrefix && <span className="small muted"> (the grey instruction is what {model.label} recommends for search queries)</span>}
                </p>
                <pre className="raw vec" aria-label="Question embedding, first 8 numbers">
                  {previewVector(run.queryVec, 8)}
                  {`\n${run.queryVec.length} numbers in total, length ${norm(run.queryVec).toFixed(3)} (normalised to 1)`}
                </pre>
              </>
            ) : (
              <p className="small">No embedding.</p>
            )}
          </Step>

          <Step
            n="2"
            title={`Retrieve the top ${settings.topK} passages`}
            explain={
              run.mode === 'keyword'
                ? 'Keyword search (BM25) scores each passage by how many of the question’s words it contains, giving rare words more weight.'
                : run.mode === 'semantic'
                  ? `Cosine similarity compares the question’s numbers with every passage’s numbers: 1 means the same meaning, around 0 unrelated. Passages below the cut-off (${minScore}) are not used for answers.`
                  : `Hybrid runs both searches and merges the two rankings with reciprocal rank fusion (1 / (60 + rank), added up). A passage counts as relevant if its similarity is at least ${minScore} or it contains a question word.`
            }
          >
            {run.results?.length ? (
              <div className="table-wrap">
                <table className="simple-table">
                  <caption className="visually-hidden">Retrieved passages with scores</caption>
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Score</th>
                      <th scope="col">Source</th>
                      <th scope="col">Used?</th>
                    </tr>
                  </thead>
                  <tbody>
                    {run.results.map((r, i) => (
                      <tr key={r.chunk.id}>
                        <td>{i + 1}</td>
                        <td className="num">{scoreLabel(r, run.mode)}</td>
                        <td>
                          {docName(r.chunk.docId)}
                          {pageLabel(r.chunk) ? `, ${pageLabel(r.chunk)}` : ''}
                          <br />
                          <span className="small muted">“{r.chunk.text.slice(0, 90)}…”</span>
                        </td>
                        <td>{isRelevant(r, run.mode, minScore) ? 'yes' : 'no'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="small">Nothing matched.</p>
            )}
          </Step>

          <Step
            n="3"
            title="Assemble the prompt"
            explain="Only the relevant passages are pasted into the prompt, numbered so the model can cite them, together with rules: answer only from these sources, cite them, and say “I couldn’t find that in your documents” otherwise."
          >
            {run.prompt ? (
              <>
                <p className="small muted">System message:</p>
                <pre className="raw" tabIndex={0}>
                  {run.prompt.system}
                </pre>
                <p className="small muted">User message (about {run.prompt.tokens.toLocaleString()} tokens including the system message):</p>
                <pre className="raw" tabIndex={0}>
                  {run.prompt.prompt}
                </pre>
                {run.answerMode === 'byok' && byokPreview && (
                  <details>
                    <summary className="small">The full HTTP request for your provider (key masked)</summary>
                    <pre className="raw" tabIndex={0}>
                      {previewText(byokPreview)}
                    </pre>
                  </details>
                )}
              </>
            ) : (
              <p className="small">Not built: no passage was relevant, so no model is asked. The answer is “I couldn’t find that in your documents.”</p>
            )}
          </Step>

          <Step
            n="4"
            title="Generate the answer"
            explain="A language model reads the prompt and writes the answer. Folio then turns each [n] into a link to passage n, and warns if the answer cites nothing or a source that doesn't exist."
          >
            {run.answerMode === 'search' ? (
              <p className="small">Search only: no model is used. Choose the on-device model or your own API key above to try this step.</p>
            ) : run.answer ? (
              <>
                <p className="small muted">Raw response{run.answer.local ? ' (written by Folio, no model called)' : ''}:</p>
                <pre className="raw" tabIndex={0}>
                  {run.answer.text}
                </pre>
                <p className="small">
                  Citations found: {run.answer.parsed.cited.length ? run.answer.parsed.cited.map((n) => `[${n}]`).join(' ') : 'none'}
                  {run.answer.parsed.invalid.length ? ` · unknown: ${run.answer.parsed.invalid.map((n) => `[${n}]`).join(' ')}` : ''}
                  {run.answer.parsed.notFound ? ' · recognised as “not found”' : ''}
                </p>
              </>
            ) : run.status === 'generating' ? (
              <pre className="raw">{run.streamText || '…'}</pre>
            ) : (
              <p className="small">Waiting{run.answerMode === 'byok' ? ' for you to review and send the request' : ''}.</p>
            )}
          </Step>
        </ol>
      )}
    </section>
  );
}
