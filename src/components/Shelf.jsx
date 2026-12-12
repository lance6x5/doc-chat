import { bandStyle, spineTitle } from '../lib/bands.js';
import { href } from '../lib/router.js';

/** Spine height grows a little with the document's length, like real paperbacks. */
export function spineHeight(doc) {
  const n = Math.max(0, Number(doc?.chunkCount) || 0);
  return Math.round(118 + Math.min(52, Math.log2(n + 1) * 7));
}

/** One document as a paperback spine in its own band colour. */
export function Spine({ doc, embedModel }) {
  const keywordOnly = embedModel && doc.embedModel !== embedModel;
  return (
    <li className={`spine${keywordOnly ? ' keyword-only' : ''}`} style={{ ...bandStyle(doc.id), '--h': `${spineHeight(doc)}px` }}>
      <span className="spine-title">{spineTitle(doc.name)}</span>
      {keywordOnly && <span className="visually-hidden"> (keywords only)</span>}
    </li>
  );
}

/** The documents a question will search, standing on a shelf. */
export default function Shelf({ docs, embedModel, scopeName, max = 30 }) {
  if (!docs.length) return null;
  const shown = docs.slice(0, max);
  const more = docs.length - shown.length;
  return (
    <div className="shelf-wrap">
      <p className="shelf-caption" id="shelf-caption">
        {docs.length} document{docs.length === 1 ? '' : 's'} on the shelf · searching {scopeName}
      </p>
      <ul className="shelf" aria-labelledby="shelf-caption">
        {shown.map((d) => (
          <Spine key={d.id} doc={d} embedModel={embedModel} />
        ))}
        {more > 0 && (
          <li className="shelf-more">
            <a href={href('library')}>and {more} more</a>
          </li>
        )}
      </ul>
    </div>
  );
}
