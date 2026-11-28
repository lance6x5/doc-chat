import { NOT_FOUND } from '../lib/prompt.js';
import { getProvider, KEY_NOTICE } from '../lib/providers/index.js';
import { maskKey } from '../lib/keyStore.js';
import { previewText } from '../lib/request.js';
import { href } from '../lib/router.js';
import { copyText } from '../lib/browser.js';

/** Answer text with [n] citations rendered as buttons that open the cited passage. */
export function AnswerText({ parsed, onCite }) {
  return (
    <p className="answer-text">
      {parsed.parts.map((p, i) =>
        p.type === 'cite' ? (
          <button key={i} type="button" className="cite" onClick={() => onCite(p.source)} aria-label={`Source ${p.n}: ${p.source.label}`} title={p.source.label}>
            {p.n}
          </button>
        ) : (
          <span key={i}>{p.text}</span>
        )
      )}
    </p>
  );
}

/**
 * The answer area: streaming text, final answer with citations, the
 * "couldn't find" result, and for bring-your-own-key the exact request
 * preview with Send / Stop.
 */
export default function AnswerPanel({ run, settings, keyStore, byokPreview, onSend, onStop, onCite, notify }) {
  const mode = run.answerMode;
  if (mode === 'search' || !run.question || run.status === 'searching') return null;
  const provider = getProvider(settings.provider);
  const key = provider.needsKey ? keyStore.get(provider.id) : '';
  const generating = run.status === 'generating';
  const answer = run.answer;

  return (
    <section className="panel answer" aria-labelledby="answer-h" aria-busy={generating}>
      <h2 id="answer-h">Answer</h2>
      {answer?.local && (
        <>
          <p className="answer-text not-found">{NOT_FOUND}</p>
          <p className="small muted">
            No passage was relevant enough, so no model was asked (it could only have guessed). Try other words, keyword or hybrid search, a larger
            top-k, or add the document that has the answer.
          </p>
        </>
      )}

      {!answer && mode === 'byok' && run.prompt && run.status !== 'generating' && (
        <div className="byok">
          {provider.needsKey && !key ? (
            <p>
              To get a written answer from {provider.shortLabel}, add your own API key in <a href={href('settings')}>Settings</a>. Search results are
              below either way.
            </p>
          ) : (
            <>
              <p className="small">
                Only the question and the {run.prompt.sources.length} passage{run.prompt.sources.length === 1 ? '' : 's'} below go directly from your
                browser to <strong>{provider.label}</strong>
                {provider.needsKey ? ` with your key ${maskKey(key)}` : ' (Ollama on this computer)'}. {KEY_NOTICE}
              </p>
              <details className="preview" open>
                <summary>
                  <strong>Exactly what will be sent</strong> (about {run.prompt.tokens.toLocaleString()} input tokens; key masked)
                </summary>
                <pre className="raw" tabIndex={0}>
                  {byokPreview ? previewText(byokPreview) : ''}
                </pre>
              </details>
              <div className="actions start">
                <button type="button" className="btn primary" onClick={onSend}>
                  Send to {provider.shortLabel}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {!answer && mode === 'webllm' && run.status === 'searched' && run.prompt && (
        <p className="small muted">The on-device model will answer from the passages below.</p>
      )}

      {generating && (
        <>
          <p className="small" role="status">
            {mode === 'webllm' ? 'The on-device model is writing…' : `Waiting for ${provider.shortLabel}…`}
          </p>
          <p className="answer-text streaming">{run.streamText}</p>
          <div className="actions start">
            <button type="button" className="btn danger" onClick={onStop}>
              Stop
            </button>
          </div>
        </>
      )}

      {answer && !answer.local && (
        <>
          {answer.parsed.notFound ? (
            <>
              <p className="answer-text not-found">{NOT_FOUND}</p>
              <p className="small muted">The model read the passages and found no answer in them.</p>
            </>
          ) : (
            <AnswerText parsed={answer.parsed} onCite={onCite} />
          )}
          {answer.parsed.uncited && (
            <p className="warning small" role="note">
              This answer cites no sources, so it may not come from your documents. Check it against the passages below.
            </p>
          )}
          {answer.parsed.invalid.length > 0 && (
            <p className="warning small" role="note">
              The model cited source number{answer.parsed.invalid.length === 1 ? '' : 's'} {answer.parsed.invalid.join(', ')}, which{' '}
              {answer.parsed.invalid.length === 1 ? 'does' : 'do'} not exist. Treat those parts with care.
            </p>
          )}
          {run.stopReason === 'stopped' && <p className="small muted">Stopped.</p>}
          {(run.stopReason === 'max_tokens' || run.stopReason === 'length') && <p className="small muted">The answer hit the max tokens limit.</p>}
          {answer.parsed.cited.length > 0 && (
            <>
              <h3 className="sources-h">Sources</h3>
              <ol className="sources">
                {run.prompt.sources
                  .filter((s) => answer.parsed.cited.includes(s.n))
                  .map((s) => (
                    <li key={s.n} value={s.n}>
                      <button type="button" className="link-btn" onClick={() => onCite(s)}>
                        {s.label}
                      </button>
                    </li>
                  ))}
              </ol>
            </>
          )}
          <div className="actions start">
            <button type="button" className="btn small-btn" onClick={async () => notify((await copyText(answer.text)) ? 'Answer copied' : 'Copy failed')}>
              Copy answer
            </button>
          </div>
        </>
      )}
      {run.error && (
        <p className="error" role="alert">
          {run.error}
          {(run.errorKind === 'invalid_key' || run.errorKind === 'no_key') && (
            <>
              {' '}
              <a href={href('settings')}>Open Settings</a>
            </>
          )}
        </p>
      )}
    </section>
  );
}
