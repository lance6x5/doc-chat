import { pageLabel } from '../lib/chunking.js';
import { scoreLabel, isRelevant } from '../lib/search.js';

/** Retrieved passages: text, source file, page, heading and score. Click to open in context. */
export default function ResultsList({ run, docName, minScore, onOpen }) {
  if (!run.results?.length) {
    return run.status === 'searched' || run.status === 'answered' ? <p className="muted">No passages matched. Try other words or another search mode.</p> : null;
  }
  return (
    <ol className="results">
      {run.results.map((r, i) => {
        const relevant = isRelevant(r, run.mode, minScore);
        const meta = [docName(r.chunk.docId), pageLabel(r.chunk), r.chunk.heading].filter(Boolean);
        return (
          <li key={r.chunk.id} className={`result${relevant ? '' : ' weak'}`}>
            <div className="result-head">
              <button type="button" className="link-btn result-title" onClick={() => onOpen(r.chunk, `#${i + 1} · ${meta[0]}`)}>
                {meta[0]}
              </button>
              <span className="score small" title={relevant ? 'Relevant enough to use for answers' : 'Below the relevance cut-off: not used for answers'}>
                {scoreLabel(r, run.mode)}
                {!relevant && ' · below cut-off'}
              </span>
            </div>
            {meta.length > 1 && <p className="small muted">{meta.slice(1).join(' · ')}</p>}
            <p className="passage">{r.chunk.text.length > 420 ? `${r.chunk.text.slice(0, 420)}…` : r.chunk.text}</p>
            <button type="button" className="btn small-btn" onClick={() => onOpen(r.chunk, `#${i + 1} · ${meta[0]}`)}>
              Open in context
            </button>
          </li>
        );
      })}
    </ol>
  );
}
