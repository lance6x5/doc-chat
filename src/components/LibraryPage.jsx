import { useId, useState } from 'react';
import { makeCollection } from '../lib/library.js';
import { putCollection, deleteCollection, deleteDoc } from '../lib/db.js';
import { formatBytes } from '../lib/progress.js';
import { getEmbedModel } from '../lib/models.js';
import { CollectionSelect, DropZone, EmbedderStatus, IngestJobs } from './common.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';

const KIND = { pdf: 'PDF', docx: 'Word', md: 'Markdown', txt: 'Text' };

export default function LibraryPage({ titleRef, notify, settings, onSettingsChange, embedder, library, ingest }) {
  const uid = useId();
  const { collections, docs, refresh } = library;
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(null); // { id, name }
  const [confirm, setConfirm] = useState(null); // { kind: 'doc'|'collection', item }
  const current = collections.find((c) => c.id === settings.collectionId) || collections[0];
  const colDocs = current ? docs.filter((d) => d.collectionId === current.id) : [];
  const model = getEmbedModel(settings.embedModel);
  const needEmbed = colDocs.filter((d) => d.embedModel !== model.id);
  const chunkTotal = colDocs.reduce((n, d) => n + (d.chunkCount || 0), 0);

  const create = async (e) => {
    e.preventDefault();
    const c = makeCollection(newName);
    await putCollection(c);
    setNewName('');
    onSettingsChange({ collectionId: c.id });
    await refresh();
    notify(`Created “${c.name}”`);
  };

  const rename = async (e) => {
    e.preventDefault();
    const c = collections.find((x) => x.id === renaming.id);
    const name = renaming.name.trim().slice(0, 80);
    if (c && name) await putCollection({ ...c, name });
    setRenaming(null);
    await refresh();
  };

  return (
    <section aria-labelledby="page-title">
      <h1 id="page-title" ref={titleRef} tabIndex={-1}>
        Library
      </h1>
      <p className="lead">Organise documents into collections and search one collection or all of them. Everything is stored only in this browser.</p>

      <div className="panel">
        <h2>Collections</h2>
        <div className="grid-2">
          <CollectionSelect id={`${uid}-col`} collections={collections} value={current?.id || ''} onChange={(v) => onSettingsChange({ collectionId: v })} label="Current collection" />
          <form className="field" onSubmit={create}>
            <label htmlFor={`${uid}-new`}>New collection</label>
            <div className="inline-form">
              <input id={`${uid}-new`} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Home manuals" maxLength={80} />
              <button type="submit" className="btn" disabled={!newName.trim()}>
                Create
              </button>
            </div>
          </form>
        </div>
        {current && (
          <div className="actions start">
            {renaming ? (
              <form onSubmit={rename} className="inline-form">
                <label htmlFor={`${uid}-ren`} className="visually-hidden">
                  New name for {current.name}
                </label>
                <input id={`${uid}-ren`} value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} maxLength={80} autoFocus />
                <button type="submit" className="btn primary">
                  Save
                </button>
                <button type="button" className="btn" onClick={() => setRenaming(null)}>
                  Cancel
                </button>
              </form>
            ) : (
              <button type="button" className="btn small-btn" onClick={() => setRenaming({ id: current.id, name: current.name })}>
                Rename “{current.name}”
              </button>
            )}
            <button type="button" className="btn small-btn danger" onClick={() => setConfirm({ kind: 'collection', item: current })} disabled={ingest.busy}>
              Delete collection
            </button>
          </div>
        )}
      </div>

      {current && (
        <div className="panel">
          <h2>Add to “{current.name}”</h2>
          <DropZone onFiles={(files) => ingest.addFiles(files, current.id)} />
          <p className="small muted">
            New documents are split into chunks of about {settings.chunkTokens} tokens with {settings.overlapTokens} tokens of overlap (change this in the
            pipeline panel on the Ask page or in Settings) and embedded with {model.label}.
          </p>
          <EmbedderStatus embedder={embedder} settings={settings} />
        </div>
      )}

      <IngestJobs ingest={ingest} />

      {current && (
        <div className="panel">
          <h2>
            Documents in “{current.name}” <span className="small muted">({colDocs.length} documents, {chunkTotal} chunks)</span>
          </h2>
          {needEmbed.length > 0 && (
            <p className="warning small">
              {needEmbed.length} document{needEmbed.length === 1 ? ' is' : 's are'} searchable by keywords only (no embeddings for {model.label}).{' '}
              <button type="button" className="link-btn" onClick={() => ingest.embedExisting(needEmbed)} disabled={ingest.busy}>
                Create embeddings
              </button>
            </p>
          )}
          {colDocs.length === 0 ? (
            <p className="muted">No documents yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="simple-table">
                <caption className="visually-hidden">Documents in {current.name}</caption>
                <thead>
                  <tr>
                    <th scope="col">Document</th>
                    <th scope="col">Chunks</th>
                    <th scope="col">Search</th>
                    <th scope="col">
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {colDocs.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <span className="doc-name">{d.name}</span>
                        <br />
                        <span className="small muted">
                          {KIND[d.kind] || d.kind}
                          {d.pages ? ` · ${d.pages} pages` : ''} · {formatBytes(d.size)} · added {new Date(d.addedAt).toLocaleDateString()}
                        </span>
                      </td>
                      <td>
                        {d.chunkCount}
                        {d.chunking && (
                          <span className="small muted">
                            <br />
                            {d.chunking.chunkTokens}/{d.chunking.overlapTokens}
                          </span>
                        )}
                      </td>
                      <td>{d.embedModel === model.id ? <span className="badge badge-ok">Meaning + keywords</span> : <span className="badge badge-kw">Keywords only</span>}</td>
                      <td className="row-actions">
                        <button type="button" className="btn small-btn" onClick={() => ingest.reindex([d])} disabled={ingest.busy} aria-label={`Re-process ${d.name}`}>
                          Re-process
                        </button>
                        <button type="button" className="btn small-btn danger" onClick={() => setConfirm({ kind: 'doc', item: d })} disabled={ingest.busy} aria-label={`Delete ${d.name}`}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {colDocs.length > 0 && (
            <div className="actions start">
              <button type="button" className="btn" onClick={() => ingest.reindex(colDocs)} disabled={ingest.busy}>
                Re-process all with current chunk settings
              </button>
            </div>
          )}
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.kind === 'doc' ? `Delete “${confirm.item.name}”?` : `Delete the collection “${confirm.item.name}”?`}
          message={
            confirm.kind === 'doc'
              ? 'The document, its text and its chunks are removed from this browser. The original file on your device is not touched.'
              : `This removes the collection and all ${docs.filter((d) => d.collectionId === confirm.item.id).length} documents in it from this browser. Your original files are not touched.`
          }
          confirmLabel="Delete"
          danger
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            if (confirm.kind === 'doc') await deleteDoc(confirm.item.id);
            else {
              await deleteCollection(confirm.item.id);
              onSettingsChange({ collectionId: '' });
            }
            await refresh();
            notify('Deleted');
          }}
        />
      )}
    </section>
  );
}
