import { useEffect, useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { getDoc } from '../lib/db.js';
import { pageLabel } from '../lib/chunking.js';

const CONTEXT = 1200; // characters shown before and after the passage

/** Shows a retrieved passage highlighted inside its document. */
export default function PassageModal({ chunk, docName, label, onClose }) {
  const [doc, setDoc] = useState(undefined);
  const markRef = useRef(null);
  useEffect(() => {
    let alive = true;
    getDoc(chunk.docId).then((d) => alive && setDoc(d || null));
    return () => {
      alive = false;
    };
  }, [chunk.docId]);
  useEffect(() => {
    markRef.current?.scrollIntoView({ block: 'center' });
  }, [doc]);

  const text = doc?.text || '';
  const valid = text && chunk.end <= text.length && text.slice(chunk.start, chunk.end) === chunk.text;
  const from = valid ? Math.max(0, chunk.start - CONTEXT) : 0;
  const to = valid ? Math.min(text.length, chunk.end + CONTEXT) : 0;
  const meta = [docName, pageLabel(chunk), chunk.heading].filter(Boolean).join(' · ');

  return (
    <Modal title={label || 'Passage in context'} onClose={onClose} wide>
      <p className="small muted">{meta}</p>
      {doc === undefined ? (
        <p role="status">Loading…</p>
      ) : valid ? (
        <div className="context" tabIndex={0} aria-label="Passage in its document">
          {from > 0 && <span className="muted">… </span>}
          {text.slice(from, chunk.start)}
          <mark ref={markRef} className="pencil">
            {chunk.text}
          </mark>
          {text.slice(chunk.end, to)}
          {to < text.length && <span className="muted"> …</span>}
        </div>
      ) : (
        <div className="context" tabIndex={0}>
          <mark className="pencil">{chunk.text}</mark>
          <p className="small muted">The full document text isn't available, so only the passage is shown.</p>
        </div>
      )}
    </Modal>
  );
}
