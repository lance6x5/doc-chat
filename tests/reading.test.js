import { describe, it, expect } from 'vitest';
import { BAND_COUNT, bandIndex, bandVar, bandStyle, spineTitle } from '../src/lib/bands.js';
import { NOTES_KEY, MAX_NOTES, parseNotes, addNote, removeNote, loadNotes, saveNotes, clearNotes, answerWithFootnotes } from '../src/lib/notes.js';
import { SAMPLE_TEXT, SAMPLE_NAME, SAMPLE_QUESTIONS, isSampleDoc } from '../src/lib/sample.js';
import { parseMarkdown } from '../src/lib/parsers/text.js';
import { chunkDocument } from '../src/lib/chunking.js';
import { keywordSearch } from '../src/lib/search.js';
import { fileKind } from '../src/lib/parsers/index.js';

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

describe('paperback band colours', () => {
  it('gives every document a stable band in range', () => {
    for (const id of ['d1', 'abc', '', 'a-long-document-id-123', null]) {
      const i = bandIndex(id);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(BAND_COUNT);
      expect(bandIndex(id)).toBe(i);
    }
    expect(bandVar('d1')).toBe(`var(--band-${bandIndex('d1')})`);
    expect(bandStyle('d1')).toEqual({ '--band': bandVar('d1') });
  });
  it('spine titles drop the file extension and the sample prefix', () => {
    expect(spineTitle('Employee Handbook 2026.pdf')).toBe('Employee Handbook 2026');
    expect(spineTitle('Sample - Caring for paperbacks.md')).toBe('Caring for paperbacks');
    expect(spineTitle('notes.v2.TXT')).toBe('notes.v2');
    expect(spineTitle('archive.zip')).toBe('archive.zip');
    expect(spineTitle('Report_pdf')).toBe('Report_pdf');
  });
  it('spreads ids over the palette', () => {
    const used = new Set(Array.from({ length: 200 }, (_, i) => bandIndex(`doc-${i}`)));
    expect(used.size).toBe(BAND_COUNT);
  });
});

describe('reading notes (question history)', () => {
  it('adds newest first, moves repeats up and caps the list', () => {
    let notes = [];
    notes = addNote(notes, 'How many days carry over?', 1);
    notes = addNote(notes, '  What is the notice period? ', 2);
    notes = addNote(notes, 'how many days   carry over?', 3);
    expect(notes.map((n) => n.q)).toEqual(['how many days carry over?', 'What is the notice period?']);
    expect(addNote(notes, '   ', 4)).toBe(notes);
    for (let i = 0; i < 30; i++) notes = addNote(notes, `Question ${i}`, 10 + i);
    expect(notes).toHaveLength(MAX_NOTES);
    expect(notes[0].q).toBe('Question 29');
    expect(removeNote(notes, 'question 29').some((n) => n.q === 'Question 29')).toBe(false);
  });
  it('parses stored data defensively', () => {
    expect(parseNotes('not json')).toEqual([]);
    expect(parseNotes('{"q":"x"}')).toEqual([]);
    expect(parseNotes([{ q: 'A' }, { q: 'a' }, { q: '' }, null, { q: 'B', at: 5 }])).toEqual([
      { q: 'A', at: 0 },
      { q: 'B', at: 5 },
    ]);
  });
  it('saves to and clears from its own storage key', () => {
    const s = memoryStorage();
    expect(loadNotes(s)).toEqual([]);
    saveNotes(addNote([], 'Where is the warranty?', 7), s);
    expect(JSON.parse(s.getItem(NOTES_KEY))).toEqual([{ q: 'Where is the warranty?', at: 7 }]);
    expect(loadNotes(s)).toEqual([{ q: 'Where is the warranty?', at: 7 }]);
    clearNotes(s);
    expect(s.getItem(NOTES_KEY)).toBeNull();
    expect(loadNotes({ getItem() { throw new Error('blocked'); } })).toEqual([]);
  });
});

describe('copy with sources', () => {
  const sources = [
    { n: 1, label: 'Handbook.pdf, page 14' },
    { n: 2, label: 'Benefits.docx' },
    { n: 3, label: 'Notes.md' },
  ];
  it('appends only the cited sources, in order', () => {
    expect(answerWithFootnotes('Five days carry over [1][3].', sources, [3, 1])).toBe('Five days carry over [1][3].\n\nSources\n[1] Handbook.pdf, page 14\n[3] Notes.md');
  });
  it('leaves an uncited answer as it is', () => {
    expect(answerWithFootnotes(' No citations. ', sources, [])).toBe('No citations.');
  });
});

describe('sample book', () => {
  it('is a Markdown file that chunks with headings and answers its suggested questions', () => {
    expect(fileKind(SAMPLE_NAME, 'text/markdown')).toBe('md');
    expect(isSampleDoc({ name: SAMPLE_NAME })).toBe(true);
    const { chunks } = chunkDocument(parseMarkdown(SAMPLE_TEXT), { chunkTokens: 120, overlapTokens: 20 });
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.some((c) => /Fixing a loose page/.test(c.heading || ''))).toBe(true);
    const records = chunks.map((c, i) => ({ ...c, id: `s:${i}`, docId: 's' }));
    for (const q of SAMPLE_QUESTIONS) expect(keywordSearch(q, records, { topK: 3 }).length).toBeGreaterThan(0);
  });
});
