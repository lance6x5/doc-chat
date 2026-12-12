import { useId, useRef, useState } from 'react';
import { ACCEPT_ATTR } from '../lib/parsers/index.js';
import { filesFromDataTransfer } from '../hooks.js';
import { formatBytes } from '../lib/progress.js';
import { getEmbedModel } from '../lib/models.js';
import { ShelfArt } from './icons.jsx';

/** "WebGPU" / "WASM" badge with the reason WebGPU isn't used. */
export function BackendBadge({ device, reason }) {
  if (!device) return null;
  const gpu = device === 'webgpu';
  return (
    <span className={`badge ${gpu ? 'badge-gpu' : 'badge-wasm'}`} title={reason || undefined}>
      {gpu ? 'WebGPU' : 'WASM (CPU)'}
      {reason ? <span className="visually-hidden"> ({reason})</span> : null}
    </span>
  );
}

/** Embedding model status line + download progress. */
export function EmbedderStatus({ embedder, settings }) {
  const { state } = embedder;
  const model = getEmbedModel(settings.embedModel);
  if (state.status === 'idle') return null;
  return (
    <div className="embed-status" role="status">
      {state.status === 'loading' && (
        <>
          <p className="small">
            {state.download?.total
              ? `Downloading ${model.label} (one time): ${state.download.percent}% of ${formatBytes(state.download.total)}`
              : `Preparing ${model.label}…`}{' '}
            <BackendBadge device={state.device} reason={state.reason} />
          </p>
          <progress max="100" value={state.download?.total ? state.download.percent : undefined} aria-label="Embedding model download progress" />
        </>
      )}
      {state.status === 'ready' && (
        <p className="small muted">
          {model.label} ready on <BackendBadge device={state.device} reason={state.reason} />
          {state.reason ? <span className="small"> {state.reason}</span> : null}
        </p>
      )}
      {state.status === 'error' && <p className="error small">{state.error}</p>}
    </div>
  );
}

/** Collection picker. allowAll adds "All collections". */
export function CollectionSelect({ id, collections, value, onChange, allowAll = false, label = 'Collection' }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {allowAll && <option value="">All collections</option>}
        {collections.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Drop files or a folder, or pick them. */
export function DropZone({ onFiles, disabled }) {
  const uid = useId();
  const fileRef = useRef(null);
  const dirRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  return (
    <div
      className={`dropzone${dragging ? ' dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setDragging(false);
        if (disabled) return;
        onFiles(await filesFromDataTransfer(e.dataTransfer));
      }}
    >
      <ShelfArt />
      <p>
        <strong>Drop PDF, Word (.docx), Markdown or text files here</strong>, or a whole folder.
      </p>
      <div className="actions center">
        <button type="button" className="btn primary" onClick={() => fileRef.current?.click()} disabled={disabled}>
          Choose files
        </button>
        <button type="button" className="btn" onClick={() => dirRef.current?.click()} disabled={disabled}>
          Choose a folder
        </button>
      </div>
      <p className="small muted">Files are read on this device and never uploaded.</p>
      <input
        id={`${uid}-files`}
        ref={fileRef}
        type="file"
        multiple
        accept={ACCEPT_ATTR}
        className="visually-hidden"
        tabIndex={-1}
        aria-label="Choose files"
        onChange={(e) => {
          onFiles([...(e.target.files || [])]);
          e.target.value = '';
        }}
      />
      <input
        ref={dirRef}
        type="file"
        multiple
        webkitdirectory=""
        directory=""
        className="visually-hidden"
        tabIndex={-1}
        aria-label="Choose a folder"
        onChange={(e) => {
          onFiles([...(e.target.files || [])]);
          e.target.value = '';
        }}
      />
    </div>
  );
}

const STATUS = { queued: 'Waiting', reading: 'Reading', chunking: 'Splitting into chunks', embedding: 'Creating embeddings', done: 'Done', error: 'Failed', cancelled: 'Cancelled' };

/** Ingestion queue with per-file progress. */
export function IngestJobs({ ingest, bare = false }) {
  if (!ingest.jobs.length) return null;
  const Heading = bare ? 'h3' : 'h2';
  return (
    <div className={bare ? 'jobs' : 'panel jobs'} aria-live="polite">
      <Heading>Processing</Heading>
      <ul className="job-list">
        {ingest.jobs.map((j) => (
          <li key={j.id}>
            <div className="job-row">
              <span className="job-name">{j.name}</span>
              <span className={`small ${j.status === 'error' ? 'error' : 'muted'}`}>
                {STATUS[j.status]}
                {j.status === 'done' && j.chunks ? ` · ${j.chunks} chunks${j.keywordOnly ? ' · keyword search only' : ''}` : ''}
              </span>
            </div>
            {['reading', 'embedding'].includes(j.status) && <progress max="1" value={j.progress || 0} aria-label={`${j.name}: ${STATUS[j.status]}`} />}
            {j.error && <p className="error small">{j.error}</p>}
            {j.warning && <p className="warning small">{j.warning}</p>}
          </li>
        ))}
      </ul>
      <div className="actions start">
        {ingest.busy ? (
          <button type="button" className="btn danger" onClick={ingest.cancel}>
            Stop
          </button>
        ) : (
          <button type="button" className="btn" onClick={ingest.clear}>
            Clear list
          </button>
        )}
      </div>
    </div>
  );
}
