/**
 * Turns pdf.js text items into blocks with page numbers and headings.
 * PDFs have no real paragraphs or headings, only positioned text runs, so:
 *  - runs on the same baseline are joined into lines;
 *  - a bigger vertical gap than usual, or a font-size change, starts a new paragraph;
 *  - short lines clearly larger than the body text (or a short bold line on its
 *    own) become headings; bigger text gets a higher heading level.
 * Pure functions (input: plain objects shaped like pdf.js TextItems).
 */

/** Font size of a pdf.js text item (its transform's vertical scale, or its height). */
export function itemSize(it) {
  const t = it.transform || [];
  const s = Math.hypot(t[2] || 0, t[3] || 0) || Math.abs(t[3] || 0) || it.height || 0;
  return Math.round(s * 10) / 10;
}

/**
 * Group one page's items into lines (top to bottom).
 * @returns {{ text: string, size: number, y: number, bold: boolean }[]}
 */
export function linesFromItems(items) {
  const runs = (items || [])
    .filter((it) => typeof it.str === 'string')
    .map((it) => ({ str: it.str, x: it.transform?.[4] ?? 0, y: it.transform?.[5] ?? 0, size: itemSize(it), eol: it.hasEOL, bold: /bold|black|heavy/i.test(it.fontName || '') }));
  const lines = [];
  let cur = null;
  for (const r of runs) {
    const tol = Math.max(2, (r.size || 10) * 0.4);
    if (cur && Math.abs(r.y - cur.y) <= tol) {
      const needsSpace = cur.text && !/\s$/.test(cur.text) && r.str && !/^\s/.test(r.str) && r.x > cur.lastX + 0.5;
      cur.text += (needsSpace ? ' ' : '') + r.str;
      cur.size = Math.max(cur.size, r.str.trim() ? r.size : 0);
      cur.bold = cur.bold && (r.bold || !r.str.trim());
      cur.lastX = r.x;
    } else {
      if (cur) lines.push(cur);
      cur = { text: r.str, size: r.str.trim() ? r.size : 0, y: r.y, bold: r.bold, lastX: r.x };
    }
    if (r.eol && cur) {
      lines.push(cur);
      cur = null;
    }
  }
  if (cur) lines.push(cur);
  return lines
    .map((l) => ({ text: l.text.replace(/\s+/g, ' ').trim(), size: l.size, y: l.y, bold: l.bold }))
    .filter((l) => l.text);
}

/** Most common font size weighted by characters (the body text size). */
export function bodySize(lines) {
  const w = new Map();
  for (const l of lines) w.set(l.size, (w.get(l.size) || 0) + l.text.length);
  let best = 0;
  let bestN = -1;
  for (const [s, n] of w) if (n > bestN || (n === bestN && s < best)) [best, bestN] = [s, n];
  return best || 10;
}

const isPageNumber = (t) => /^(page\s*)?\d{1,4}(\s*(of|\/)\s*\d{1,4})?$/i.test(t);

/**
 * @param {{ page: number, items: object[] }[]} pages
 * @returns {{ type: 'heading'|'text', text: string, level?: number, page: number }[]}
 */
export function blocksFromPages(pages) {
  const perPage = pages.map((p) => ({ page: p.page, lines: linesFromItems(p.items) }));
  const all = perPage.flatMap((p) => p.lines);
  const body = bodySize(all);
  // Distinct heading sizes, largest first -> levels 1, 2, 3.
  const headingSizes = [...new Set(all.filter((l) => l.size >= body * 1.18 && l.text.length <= 120).map((l) => l.size))].sort((a, b) => b - a);
  const levelOf = (size) => Math.min(3, headingSizes.indexOf(size) + 1 || 3);

  const blocks = [];
  for (const { page, lines } of perPage) {
    let para = [];
    let paraSize = 0;
    let lastY = null;
    let gap = null; // typical line spacing on this page
    const flush = () => {
      const t = para.join(' ').replace(/-\s+(?=[a-z])/g, '').replace(/\s+/g, ' ').trim();
      if (t) blocks.push({ type: 'text', text: t, page });
      para = [];
    };
    lines.forEach((l, i) => {
      if (isPageNumber(l.text) && (i === 0 || i === lines.length - 1)) return; // running page numbers
      const big = l.size >= body * 1.18 && l.text.length <= 120;
      const boldAlone = l.bold && l.text.length <= 80 && !/[.:;,]$/.test(l.text) && Math.abs(l.size - body) < 0.6 && para.length === 0;
      if (big || boldAlone) {
        flush();
        const prev = blocks[blocks.length - 1];
        // A heading wrapped over two lines: merge with the previous heading line.
        if (prev && prev.type === 'heading' && prev.page === page && prev._size === l.size && lastY != null && Math.abs(lastY - l.y) < l.size * 1.8) {
          prev.text += ` ${l.text}`;
        } else {
          blocks.push({ type: 'heading', level: big ? levelOf(l.size) : Math.min(3, headingSizes.length + 1), text: l.text, page, _size: l.size });
        }
        lastY = l.y;
        return;
      }
      const dy = lastY == null ? 0 : Math.abs(lastY - l.y);
      if (para.length && dy > 0) {
        if (gap == null || dy < gap) gap = gap == null ? dy : Math.min(gap, dy);
        if (dy > (gap || l.size * 1.2) * 1.45 || Math.abs(l.size - paraSize) > 0.6) flush();
      }
      para.push(l.text);
      paraSize = l.size;
      lastY = l.y;
    });
    flush();
  }
  return blocks.map(({ _size, ...b }) => b);
}
