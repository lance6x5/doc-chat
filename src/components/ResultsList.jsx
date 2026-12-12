import { pageLabel } from '../lib/chunking.js';
import { scoreLabel, isRelevant } from '../lib/search.js';
import { bandStyle } from '../lib/bands.js';

/** DOM id of a passage, so a footnote can jump to it. */
export const passageDomId = (chunkId) => `passage-${String(chunkId).replace(/[^\w-]/g, '_')}`;

/**
 * Retrieved passages: text, source file, page, heading and score. A passage a
 * footnote points to is marked with its footnote number; the one a footnote
 * just jumped to gets a pencil underline. "Read in context" opens it inside its document.
 */
export default function ResultsList({ run, docName, minScore, onOpen, cited = new Map(), target = null }) {
  if (!run.results?.length) {
    return run.status === 'searched' || run.status === 'answered' ? (
      <p className="muted">No passages matched. Try other words, or open Search options and switch to keyword or hybrid search.</p>
    ) : null;
  }
  return (
    <ol className="results">
      {run.results.map((r, i) => {
        const relevant = isRelevant(r, run.mode, minScore);
        const meta = [docName(r.chunk.docId), pageLabel(r.chunk), r.chunk.heading].filter(Boolean);
        const fn = cited.get(r.chunk.id);
        const label = fn ? `Footnote ${fn} · ${meta[0]}` : `#${i + 1} · ${meta[0]}`;
        const isTarget = target === r.chunk.id;
        return (
          <li key={r.chunk.id} id={passageDomId(r.chunk.id)} tabIndex={-1} className={`result${relevant ? '' : ' weak'}${isTarget ? ' is-target' : ''}`}>
            <div className="result-head">
              <span className="result-title">
                <button type="button" className="link-btn" onClick={() => onOpen(r.chunk, label)}>
                  <span className="chip" style={bandStyle(r.chunk.docId)} aria-hidden="true" /> {meta[0]}
                </button>
              </span>
              {fn && <span className="fn-tag">Footnote {fn}</span>}
            </div>
            {meta.length > 1 && <p className="small muted result-meta">{meta.slice(1).join(' · ')}</p>}
            <p className="passage">
              <span className="pencil">{r.chunk.text.length > 420 ? `${r.chunk.text.slice(0, 420)}…` : r.chunk.text}</span>
            </p>
            <div className="result-foot">
              <span className="relevance" title={relevant ? 'Relevant enough to use for answers' : 'Below the relevance cut-off: not used for answers'}>
                <span className="dot" aria-hidden="true" />
                {relevant ? 'Relevant' : 'Below the cut-off, not used'}
              </span>
              <span className="score small">{scoreLabel(r, run.mode)}</span>
              <button type="button" className="btn small-btn" onClick={() => onOpen(r.chunk, label)}>
                Read in context
              </button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
