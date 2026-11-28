/**
 * FAQ shown on the home page. The same list is turned into FAQPage JSON-LD
 * at build time (vite.config.js), so the structured data always matches the
 * visible text.
 */
export const FAQ = [
  {
    q: 'Are my documents uploaded anywhere?',
    a: 'No. Folio reads, splits, embeds and searches your files inside your browser, and stores them in this browser only (IndexedDB). There is no Folio server, no account and no analytics. The only outside requests are model downloads (the embedding model from Hugging Face; the optional on-device chat model if you turn it on) and, only if you choose to use your own API key, the AI provider you pick.',
  },
  {
    q: 'What is RAG (retrieval-augmented generation)?',
    a: 'Instead of asking a language model to answer from memory, the app first searches your documents for the passages most related to your question, then gives the model only those passages and asks it to answer from them, with citations. Turn on "Show the pipeline" to watch every step: the question as numbers (an embedding), the passages found with their scores, the exact prompt and the reply.',
  },
  {
    q: 'Do I need an API key?',
    a: 'No. Search works on its own and always runs locally. For written answers you can use an on-device model (needs WebGPU and a one-time download of roughly 0.3 to 0.9 GB) or, optionally, your own API key for Anthropic, OpenAI, Google Gemini or OpenRouter, or a local Ollama server.',
  },
  {
    q: 'What is sent when I use my own API key?',
    a: 'Only your question and the top retrieved passages, never whole documents. Folio shows you the exact request before anything is sent, and you can stop the reply at any time. The key stays in your browser (memory only unless you choose to remember it) and is sent only to that provider.',
  },
  {
    q: 'Which files can I add?',
    a: 'PDF (with text, not scanned images), Word .docx, Markdown and plain text files, one by one or a whole folder at once. Documents are organised into collections such as "Work notes" or "Home manuals".',
  },
  {
    q: 'What do semantic, keyword and hybrid search mean?',
    a: 'Semantic search compares meaning using embeddings and cosine similarity, so "reset the router" also finds "restart your Wi-Fi box". Keyword search (BM25) finds exact words such as product codes. Hybrid runs both and merges the rankings, which is usually best.',
  },
  {
    q: 'Why does it say "I couldn\'t find that in your documents"?',
    a: 'Folio never lets a model guess. If no passage is relevant enough, it says so without calling any model, and the model is instructed to reply with that sentence when the passages do not contain the answer. Try different wording, keyword or hybrid search, a larger top-k, or adding the right document.',
  },
  {
    q: 'Does it work offline?',
    a: 'Yes, after the first visit. The app is an installable PWA and models are cached in your browser, so once the embedding model has downloaded you can add documents and search with no connection. Keyword search works even before any model is downloaded.',
  },
];

/** schema.org FAQPage object for JSON-LD. */
export function faqJsonLd(items = FAQ) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };
}
