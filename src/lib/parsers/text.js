/**
 * Plain-text, Markdown and HTML (from mammoth's DOCX conversion) to blocks:
 *   { type: 'heading', level, text, page } | { type: 'text', text, page }
 * Pure string functions, so they are unit-tested in Node.
 */

/** TXT: paragraphs split on blank lines; form feeds (\f) count as page breaks. */
export function parsePlainText(input) {
  const src = String(input || '').replace(/\r\n?/g, '\n');
  const pages = src.split('\f');
  const paged = pages.length > 1;
  const blocks = [];
  pages.forEach((pageText, i) => {
    for (const para of pageText.split(/\n\s*\n/)) {
      const t = para.replace(/\s+/g, ' ').trim();
      if (t) blocks.push({ type: 'text', text: t, page: paged ? i + 1 : null });
    }
  });
  return blocks;
}

/** Remove the most common inline Markdown so passages read as plain text. */
export function stripInlineMarkdown(s) {
  return String(s)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // images -> alt text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links -> text
    .replace(/<[^>]+>/g, '') // inline HTML
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[^\w*])\*(?!\s)(.+?)\*(?!\w)/g, '$1$2')
    .replace(/(^|[^\w_])_(?!\s)(.+?)_(?!\w)/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/~~(.+?)~~/g, '$1');
}

/**
 * Markdown: ATX (#) and setext (=== / ---) headings, paragraphs, list items,
 * block quotes and fenced code (kept verbatim). YAML front matter is skipped.
 */
export function parseMarkdown(input) {
  let src = String(input || '').replace(/\r\n?/g, '\n');
  src = src.replace(/^---\n[\s\S]*?\n---\n/, '');
  const lines = src.split('\n');
  const blocks = [];
  let para = [];
  const flush = () => {
    const t = stripInlineMarkdown(para.join(' ')).replace(/\s+/g, ' ').trim();
    if (t) blocks.push({ type: 'text', text: t, page: null });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^\s*(```|~~~)/);
    if (fence) {
      flush();
      const code = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) code.push(lines[i++]);
      const t = code.join('\n').trim();
      if (t) blocks.push({ type: 'text', text: t, page: null });
      continue;
    }
    const atx = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (atx) {
      flush();
      blocks.push({ type: 'heading', level: atx[1].length, text: stripInlineMarkdown(atx[2]).trim(), page: null });
      continue;
    }
    const next = lines[i + 1] || '';
    if (line.trim() && para.length === 0 && /^\s{0,3}(=+|-+)\s*$/.test(next) && !/^\s*[-*+]\s/.test(line)) {
      blocks.push({ type: 'heading', level: next.trim()[0] === '=' ? 1 : 2, text: stripInlineMarkdown(line).trim(), page: null });
      i++;
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush(); // horizontal rule
      continue;
    }
    const item = line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (item) {
      flush();
      para.push(item[1]);
      flush();
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) continue; // table divider row
      para.push(line.replace(/^\s*\||\|\s*$/g, '').split('|').map((c) => c.trim()).join(' | '));
      flush();
      continue;
    }
    para.push(line.replace(/^\s*>\s?/, ''));
  }
  flush();
  return blocks;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/**
 * HTML produced by mammoth (DOCX -> semantic HTML) to blocks. Mammoth emits
 * simple markup: h1-h6, p, li, table cells, pre. Tags are matched in document
 * order; table cells become one block per cell.
 */
export function htmlToBlocks(html) {
  const blocks = [];
  const re = /<(h[1-6]|p|li|td|th|pre|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const tag = m[1].toLowerCase();
    const inner = m[2]
      .replace(/<\/?(?:br|p|li|ul|ol|div|table|tr|td|th)\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, '');
    const t = decodeEntities(inner).replace(/\s+/g, ' ').trim();
    if (!t) continue;
    if (tag[0] === 'h' && tag.length === 2) blocks.push({ type: 'heading', level: Number(tag[1]), text: t, page: null });
    else blocks.push({ type: 'text', text: t, page: null });
  }
  return blocks;
}
