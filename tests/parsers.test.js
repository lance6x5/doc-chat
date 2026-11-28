import { describe, it, expect } from 'vitest';
import { parsePlainText, parseMarkdown, htmlToBlocks, decodeEntities, stripInlineMarkdown } from '../src/lib/parsers/text.js';
import { linesFromItems, blocksFromPages, bodySize, itemSize } from '../src/lib/parsers/pdfLayout.js';
import { fileKind } from '../src/lib/parsers/index.js';
import { chunkDocument, buildDocText } from '../src/lib/chunking.js';

/** A pdf.js-like text item at (x, y) with font size `size`. */
const item = (str, x, y, size = 11, extra = {}) => ({ str, transform: [size, 0, 0, size, x, y], height: size, hasEOL: false, fontName: extra.font || 'g_d0_f1', ...extra });

describe('file kinds', () => {
  it('detects by extension or MIME type', () => {
    expect(fileKind('a.PDF')).toBe('pdf');
    expect(fileKind('report.docx')).toBe('docx');
    expect(fileKind('notes.markdown')).toBe('md');
    expect(fileKind('x', 'text/plain')).toBe('txt');
    expect(fileKind('old.doc')).toBe(null);
    expect(fileKind('photo.png', 'image/png')).toBe(null);
  });
});

describe('plain text', () => {
  it('splits paragraphs and treats form feeds as page breaks', () => {
    expect(parsePlainText('One\nline.\n\nTwo.\r\n\r\n')).toEqual([
      { type: 'text', text: 'One line.', page: null },
      { type: 'text', text: 'Two.', page: null },
    ]);
    expect(parsePlainText('Page one.\fPage two.\n\nMore.')).toEqual([
      { type: 'text', text: 'Page one.', page: 1 },
      { type: 'text', text: 'Page two.', page: 2 },
      { type: 'text', text: 'More.', page: 2 },
    ]);
    expect(parsePlainText('')).toEqual([]);
  });
});

describe('markdown', () => {
  it('finds ATX and setext headings, lists, tables, code and strips inline markup', () => {
    const md = [
      '---',
      'title: x',
      '---',
      '# Home **manual**',
      '',
      'Intro with a [link](http://x) and `code`.',
      'Same paragraph.',
      '',
      'Setup',
      '=====',
      '- First *step*',
      '- Second step',
      '',
      '## Wi-Fi ##',
      '| Key | Value |',
      '| --- | ----- |',
      '| SSID | HOME |',
      '',
      '```',
      'ping 10.0.0.1',
      '```',
      '***',
      '> quoted text',
    ].join('\n');
    expect(parseMarkdown(md)).toEqual([
      { type: 'heading', level: 1, text: 'Home manual', page: null },
      { type: 'text', text: 'Intro with a link and code. Same paragraph.', page: null },
      { type: 'heading', level: 1, text: 'Setup', page: null },
      { type: 'text', text: 'First step', page: null },
      { type: 'text', text: 'Second step', page: null },
      { type: 'heading', level: 2, text: 'Wi-Fi', page: null },
      { type: 'text', text: 'Key | Value', page: null },
      { type: 'text', text: 'SSID | HOME', page: null },
      { type: 'text', text: 'ping 10.0.0.1', page: null },
      { type: 'text', text: 'quoted text', page: null },
    ]);
  });
  it('a list item followed by --- is not a setext heading', () => {
    expect(parseMarkdown('- item\n---\n').map((b) => b.type)).toEqual(['text']);
  });
  it('strips inline markdown', () => {
    expect(stripInlineMarkdown('**b** _i_ ~~s~~ ![alt](x.png) snake_case_name')).toBe('b i s alt snake_case_name');
  });
});

describe('mammoth HTML (DOCX)', () => {
  it('maps headings, paragraphs, list items and table cells; decodes entities', () => {
    const html =
      '<h1>Leave policy</h1><p>Staff get <strong>25</strong> days&nbsp;off &amp; 8 public holidays.</p>' +
      '<ul><li>Carry over up to 5 days<ul><li>nested</li></ul></li></ul>' +
      '<h2>Sick leave</h2><table><tr><td><p>Days</p></td><td><p>10</p></td></tr></table><p></p><p>&#x2603; &#9731; &quot;q&quot;</p>';
    expect(htmlToBlocks(html)).toEqual([
      { type: 'heading', level: 1, text: 'Leave policy', page: null },
      { type: 'text', text: 'Staff get 25 days off & 8 public holidays.', page: null },
      { type: 'text', text: 'Carry over up to 5 days nested', page: null },
      { type: 'heading', level: 2, text: 'Sick leave', page: null },
      { type: 'text', text: 'Days', page: null },
      { type: 'text', text: '10', page: null },
      { type: 'text', text: '☃ ☃ "q"', page: null },
    ]);
    expect(decodeEntities('&bogus; &lt;')).toBe('&bogus; <');
  });
});

describe('PDF layout (pdf.js text items)', () => {
  it('joins runs on the same baseline into lines', () => {
    const lines = linesFromItems([item('Hello', 72, 700), item('world', 110, 700.5), item('Next line', 72, 686)]);
    expect(lines.map((l) => l.text)).toEqual(['Hello world', 'Next line']);
    expect(itemSize(item('x', 0, 0, 24))).toBe(24);
  });
  it('detects headings by size, paragraphs by gaps, drops page numbers, keeps page numbers per block', () => {
    const pages = [
      {
        page: 1,
        items: [
          item('User Guide', 72, 740, 24),
          item('Getting started', 72, 700, 16),
          item('Plug the device in and wait for', 72, 680),
          item('the green light.', 72, 667),
          item('Then open the app.', 72, 640), // bigger gap -> new paragraph
          item('1', 300, 40),
        ],
      },
      {
        page: 2,
        items: [item('Troubleshooting', 72, 740, 16), item('If the light is red, restart. This takes a', 72, 720), item('minute.', 72, 707), item('Page 2 of 2', 280, 40)],
      },
    ];
    const blocks = blocksFromPages(pages);
    expect(blocks).toEqual([
      { type: 'heading', level: 1, text: 'User Guide', page: 1 },
      { type: 'heading', level: 2, text: 'Getting started', page: 1 },
      { type: 'text', text: 'Plug the device in and wait for the green light.', page: 1 },
      { type: 'text', text: 'Then open the app.', page: 1 },
      { type: 'heading', level: 2, text: 'Troubleshooting', page: 2 },
      { type: 'text', text: 'If the light is red, restart. This takes a minute.', page: 2 },
    ]);
    const { text, units } = buildDocText(blocks);
    const u = units.find((x) => text.slice(x.start, x.end).startsWith('If the light'));
    expect(u.page).toBe(2);
    expect(u.heading).toBe('User Guide › Troubleshooting');
    const small = chunkDocument(blocks, { chunkTokens: 100, overlapTokens: 0 }).chunks;
    expect(small[0].page).toBe(1);
    expect(small[small.length - 1].pageEnd).toBe(2);
  });
  it('a short bold line at body size becomes a heading; hyphenated line breaks are joined', () => {
    const blocks = blocksFromPages([
      { page: 3, items: [item('Warranty', 72, 700, 11, { font: 'Helvetica-Bold' }), item('Claims must be sub-', 72, 686), item('mitted in writing.', 72, 673)] },
    ]);
    expect(blocks[0]).toEqual({ type: 'heading', level: 1, text: 'Warranty', page: 3 });
    expect(blocks[1].text).toBe('Claims must be submitted in writing.');
  });
  it('body size is the most common size by characters', () => {
    expect(bodySize([{ size: 11, text: 'x'.repeat(100) }, { size: 20, text: 'Title' }])).toBe(11);
    expect(bodySize([])).toBe(10);
  });
});
