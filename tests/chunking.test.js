import { describe, it, expect } from 'vitest';
import {
  estimateTokens,
  clampChunking,
  sentenceSpans,
  splitLongSpan,
  buildDocText,
  chunkUnits,
  chunkDocument,
  embeddingText,
  pageLabel,
  DEFAULT_CHUNKING,
} from '../src/lib/chunking.js';

/** n sentences of exactly 40 characters (10 tokens) each. */
const sentences = (n, tag = 'S') => Array.from({ length: n }, (_, i) => `${tag}${String(i).padStart(3, '0')} lorem ipsum dolor sit amet ok.`.padEnd(39, 'x').slice(0, 39) + '.').join(' ');

describe('token estimate and settings', () => {
  it('estimates ~4 characters per token', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
    expect(estimateTokens('x'.repeat(2000))).toBe(500);
  });
  it('clamps chunk size and limits overlap to half a chunk', () => {
    expect(clampChunking({ chunkTokens: 10, overlapTokens: 5 })).toEqual({ chunkTokens: 100, overlapTokens: 5 });
    expect(clampChunking({ chunkTokens: 5000, overlapTokens: 0 })).toEqual({ chunkTokens: 1000, overlapTokens: 0 });
    expect(clampChunking({ chunkTokens: 300, overlapTokens: 400 })).toEqual({ chunkTokens: 300, overlapTokens: 150 });
    expect(clampChunking({ chunkTokens: 'x', overlapTokens: -3 })).toEqual({ chunkTokens: 500, overlapTokens: 0 });
    expect(clampChunking()).toEqual({ chunkTokens: 500, overlapTokens: 0 });
    expect(DEFAULT_CHUNKING).toEqual({ chunkTokens: 500, overlapTokens: 75 });
  });
});

describe('sentence splitting', () => {
  it('splits on . ! ? and keeps offsets exact', () => {
    const t = 'First one. Second one! Third? Last without stop';
    const parts = sentenceSpans(t).map(([s, e]) => t.slice(s, e));
    expect(parts).toEqual(['First one.', 'Second one!', 'Third?', 'Last without stop']);
  });
  it('does not split on common abbreviations, initials or decimals', () => {
    const t = 'See e.g. the manual by Dr. Smith and J. R. Doe. Version 2.5 is out. Done.';
    const parts = sentenceSpans(t).map(([s, e]) => t.slice(s, e));
    expect(parts).toEqual(['See e.g. the manual by Dr. Smith and J. R. Doe.', 'Version 2.5 is out.', 'Done.']);
  });
  it('cuts long spans at word boundaries', () => {
    const t = 'aaaa bbbb cccc dddd eeee';
    expect(splitLongSpan(t, 0, t.length, 10).map(([s, e]) => t.slice(s, e))).toEqual(['aaaa bbbb', 'cccc dddd', 'eeee']);
    const w = 'x'.repeat(25);
    expect(splitLongSpan(w, 0, 25, 10).map(([s, e]) => e - s)).toEqual([10, 10, 5]);
  });
});

describe('buildDocText', () => {
  it('tracks heading paths and pages per unit', () => {
    const { text, units } = buildDocText([
      { type: 'heading', level: 1, text: 'Manual', page: 1 },
      { type: 'text', text: 'Intro text here.', page: 1 },
      { type: 'heading', level: 2, text: 'Wi-Fi', page: 2 },
      { type: 'text', text: 'Hold the button. Wait.', page: 2 },
      { type: 'heading', level: 2, text: 'Battery', page: 3 },
      { type: 'text', text: 'Charge it.', page: 3 },
      { type: 'heading', level: 1, text: 'Appendix', page: 4 },
      { type: 'text', text: '   ', page: 4 },
      { type: 'text', text: 'Notes.', page: 4 },
    ]);
    for (const u of units) expect(text.slice(u.start, u.end).trim()).toBe(text.slice(u.start, u.end));
    const byText = Object.fromEntries(units.map((u) => [text.slice(u.start, u.end), u]));
    expect(byText['Intro text here.'].heading).toBe('Manual');
    expect(byText['Hold the button.'].heading).toBe('Manual › Wi-Fi');
    expect(byText['Hold the button.'].page).toBe(2);
    expect(byText['Charge it.'].heading).toBe('Manual › Battery');
    expect(byText['Notes.'].heading).toBe('Appendix');
    expect(byText['Wi-Fi'].isHeading).toBe(true);
    expect(units.filter((u) => u.isHeading)).toHaveLength(4);
  });
  it('normalises whitespace and drops control characters and soft hyphens', () => {
    const { text } = buildDocText([{ type: 'text', text: 'a­b  \t c\u0007d', page: null }]);
    expect(text).toBe('ab c d');
  });
});

describe('chunkUnits / chunkDocument', () => {
  it('respects the size budget and overlaps consecutive chunks', () => {
    const blocks = [{ type: 'text', text: sentences(60), page: 1 }]; // 60 x 10 tokens
    const { text, chunks } = chunkDocument(blocks, { chunkTokens: 100, overlapTokens: 20 });
    expect(chunks.length).toBeGreaterThan(5);
    for (const c of chunks) {
      expect(c.tokens).toBeLessThanOrEqual(100 + 1);
      expect(c.text).toBe(text.slice(c.start, c.end));
      expect(c.page).toBe(1);
    }
    for (let i = 1; i < chunks.length; i++) {
      // Overlap: the next chunk starts before the previous one ends, by whole sentences, at most 20 tokens.
      expect(chunks[i].start).toBeLessThan(chunks[i - 1].end);
      const overlap = text.slice(chunks[i].start, chunks[i - 1].end);
      expect(estimateTokens(overlap)).toBeLessThanOrEqual(20);
      expect(estimateTokens(overlap)).toBeGreaterThanOrEqual(10);
      expect(chunks[i].index).toBe(i);
    }
    // Every sentence is covered by some chunk.
    expect(chunks[0].start).toBe(0);
    expect(chunks[chunks.length - 1].end).toBe(text.length);
  });
  it('without overlap, chunks tile the text', () => {
    const { chunks } = chunkDocument([{ type: 'text', text: sentences(30), page: null }], { chunkTokens: 100, overlapTokens: 0 });
    for (let i = 1; i < chunks.length; i++) expect(chunks[i].start).toBeGreaterThan(chunks[i - 1].end - 1);
    expect(chunks[0].page).toBe(null);
  });
  it('bigger chunks -> fewer chunks', () => {
    const blocks = [{ type: 'text', text: sentences(200), page: 1 }];
    const small = chunkDocument(blocks, { chunkTokens: 100, overlapTokens: 0 }).chunks.length;
    const big = chunkDocument(blocks, { chunkTokens: 500, overlapTokens: 0 }).chunks.length;
    expect(small).toBeGreaterThan(big * 4);
  });
  it('starts a new chunk at a heading and records page range and heading', () => {
    const blocks = [
      { type: 'heading', level: 1, text: 'Setup', page: 1 },
      { type: 'text', text: sentences(8, 'A'), page: 1 },
      { type: 'text', text: sentences(4, 'B'), page: 2 },
      { type: 'heading', level: 1, text: 'Safety', page: 3 },
      { type: 'text', text: sentences(3, 'C'), page: 3 },
    ];
    const { chunks } = chunkDocument(blocks, { chunkTokens: 200, overlapTokens: 30 });
    expect(chunks).toHaveLength(2);
    expect(chunks[0].heading).toBe('Setup');
    expect(chunks[0].page).toBe(1);
    expect(chunks[0].pageEnd).toBe(2);
    expect(chunks[0].text.startsWith('Setup')).toBe(true);
    expect(chunks[1].heading).toBe('Safety');
    expect(chunks[1].text.startsWith('Safety')).toBe(true);
    expect(chunks[1].text).not.toMatch(/B00/); // no overlap across a section break
    expect(pageLabel(chunks[0])).toBe('pages 1–2');
    expect(pageLabel(chunks[1])).toBe('page 3');
    expect(pageLabel({ page: null })).toBe('');
  });
  it('a tiny section is not split off on its own', () => {
    const blocks = [
      { type: 'heading', level: 1, text: 'A', page: null },
      { type: 'text', text: 'Short.', page: null },
      { type: 'heading', level: 1, text: 'B', page: null },
      { type: 'text', text: 'Also short.', page: null },
    ];
    expect(chunkDocument(blocks, { chunkTokens: 200, overlapTokens: 0 }).chunks).toHaveLength(1);
  });
  it('splits one huge sentence into several chunks', () => {
    const words = Array.from({ length: 1000 }, (_, i) => `w${i}`).join(' ');
    const { chunks } = chunkDocument([{ type: 'text', text: words, page: 7 }], { chunkTokens: 100, overlapTokens: 0 });
    expect(chunks.length).toBeGreaterThan(10);
    for (const c of chunks) expect(c.tokens).toBeLessThanOrEqual(101);
  });
  it('handles empty input', () => {
    expect(chunkDocument([], DEFAULT_CHUNKING)).toEqual({ text: '', chunks: [] });
    expect(chunkUnits('', [], DEFAULT_CHUNKING)).toEqual([]);
  });
});

describe('embeddingText', () => {
  it('prefixes the heading path unless the chunk already starts with it', () => {
    expect(embeddingText({ heading: 'Manual › Wi-Fi', text: 'Hold the button.' })).toBe('Manual › Wi-Fi\nHold the button.');
    expect(embeddingText({ heading: 'Manual › Wi-Fi', text: 'Wi-Fi\nHold the button.' })).toBe('Wi-Fi\nHold the button.');
    expect(embeddingText({ heading: '', text: 'x' })).toBe('x');
  });
});
