/**
 * Runs the real document readers (pdf.js legacy build and mammoth, the same
 * libraries the app bundles) on generated fixtures, then the app's own
 * layout/chunking code. Needs node_modules, so it runs in CI.
 */
import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import mammoth from 'mammoth';
import { buildPdf, buildDocx } from './helpers/fixtures.js';
import { blocksFromPages } from '../src/lib/parsers/pdfLayout.js';
import { htmlToBlocks } from '../src/lib/parsers/text.js';
import { chunkDocument, buildDocText } from '../src/lib/chunking.js';

const STD_FONTS = fileURLToPath(new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url));

describe('PDF via pdf.js', () => {
  it('extracts text per page and detects headings by font size', async () => {
    const bytes = buildPdf([
      [
        { text: 'Router Manual', size: 24 },
        { text: 'Setup', size: 16, gap: 40 },
        { text: 'Plug in the router and wait for the light.', size: 11 },
        { text: 'The light turns green after a minute.', size: 11 },
      ],
      [
        { text: 'Reset', size: 16 },
        { text: 'Hold the reset button for ten seconds.', size: 11 },
      ],
    ]);
    const task = getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, standardFontDataUrl: STD_FONTS });
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) pages.push({ page: i, items: (await (await doc.getPage(i)).getTextContent()).items });
    await task.destroy();
    const blocks = blocksFromPages(pages);
    expect(blocks).toEqual([
      { type: 'heading', level: 1, text: 'Router Manual', page: 1 },
      { type: 'heading', level: 2, text: 'Setup', page: 1 },
      { type: 'text', text: 'Plug in the router and wait for the light. The light turns green after a minute.', page: 1 },
      { type: 'heading', level: 2, text: 'Reset', page: 2 },
      { type: 'text', text: 'Hold the reset button for ten seconds.', page: 2 },
    ]);
    const { text, units } = buildDocText(blocks);
    const u = units.find((x) => text.slice(x.start, x.end).startsWith('Hold the reset'));
    expect(u.page).toBe(2);
    expect(u.heading).toBe('Router Manual › Reset');
  });
});

describe('DOCX via mammoth', () => {
  it('keeps Word headings and paragraphs', async () => {
    const buffer = buildDocx([
      { style: 'Heading1', text: 'Leave policy' },
      { text: 'Staff get 25 days off & 8 public holidays.' },
      { style: 'Heading2', text: 'Sick leave' },
      { text: 'Up to 10 paid sick days per year.' },
    ]);
    const { value } = await mammoth.convertToHtml({ buffer });
    const blocks = htmlToBlocks(value);
    expect(blocks).toEqual([
      { type: 'heading', level: 1, text: 'Leave policy', page: null },
      { type: 'text', text: 'Staff get 25 days off & 8 public holidays.', page: null },
      { type: 'heading', level: 2, text: 'Sick leave', page: null },
      { type: 'text', text: 'Up to 10 paid sick days per year.', page: null },
    ]);
    const { chunks } = chunkDocument(blocks, { chunkTokens: 100, overlapTokens: 0 });
    expect(chunks[0].heading).toBe('Leave policy');
    expect(chunks.some((c) => c.text.includes('10 paid sick days'))).toBe(true);
  });
});
