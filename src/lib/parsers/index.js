/**
 * File -> blocks. Everything runs locally: pdf.js (self-hosted, in a
 * CSP-guarded worker) for PDF, mammoth for DOCX, and plain string parsing for
 * Markdown and TXT. pdf.js and mammoth are loaded on demand.
 */
import { parsePlainText, parseMarkdown, htmlToBlocks } from './text.js';
import { blocksFromPages } from './pdfLayout.js';

export const ACCEPT = {
  pdf: ['application/pdf'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  md: ['text/markdown'],
  txt: ['text/plain'],
};
export const ACCEPT_ATTR = '.pdf,.docx,.md,.markdown,.txt,.text,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const MAX_FILE_BYTES = 100 * 1024 * 1024;

/** 'pdf' | 'docx' | 'md' | 'txt' | null */
export function fileKind(name = '', type = '') {
  const ext = String(name).toLowerCase().split('.').pop();
  if (ext === 'pdf' || type === 'application/pdf') return 'pdf';
  if (ext === 'docx' || ACCEPT.docx.includes(type)) return 'docx';
  if (ext === 'md' || ext === 'markdown' || type === 'text/markdown') return 'md';
  if (ext === 'txt' || ext === 'text' || type === 'text/plain') return 'txt';
  return null;
}

async function parsePdf(file, onProgress) {
  const { openPdf } = await import('../pdfjs.js');
  const { doc, close } = await openPdf(new Uint8Array(await file.arrayBuffer()));
  try {
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      pages.push({ page: i, items: tc.items });
      page.cleanup();
      onProgress?.(i / doc.numPages);
    }
    const blocks = blocksFromPages(pages);
    return { blocks, pages: doc.numPages };
  } finally {
    close();
  }
}

async function parseDocx(file) {
  let mammoth;
  try {
    mammoth = (await import('mammoth/mammoth.browser.js')).default;
  } catch {
    throw new Error('The Word reader could not load. Reload the page and try again.');
  }
  let result;
  try {
    result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  } catch {
    throw new Error('This Word file could not be read. It may be damaged, password-protected or an old .doc file (save it as .docx).');
  }
  return { blocks: htmlToBlocks(result.value), pages: null };
}

/**
 * @param {File} file
 * @returns {Promise<{ kind: string, blocks: object[], pages: number|null }>}
 */
export async function parseFile(file, onProgress) {
  const kind = fileKind(file.name, file.type);
  if (!kind) throw new Error('Unsupported file type. Use PDF, DOCX, Markdown or TXT.');
  if (file.size > MAX_FILE_BYTES) throw new Error('That file is larger than 100 MB. Split it into smaller files first.');
  let out;
  if (kind === 'pdf') out = await parsePdf(file, onProgress);
  else if (kind === 'docx') out = await parseDocx(file);
  else {
    const text = await file.text();
    out = { blocks: kind === 'md' ? parseMarkdown(text) : parsePlainText(text), pages: null };
  }
  if (!out.blocks.some((b) => b.type === 'text' || b.type === 'heading')) {
    throw new Error(kind === 'pdf' ? 'No text found. This PDF may be scanned images; run it through OCR first.' : 'No text found in this file.');
  }
  return { kind, ...out };
}
