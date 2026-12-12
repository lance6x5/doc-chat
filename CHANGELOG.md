# Changelog

All notable changes to Folio (repo: `doc-chat`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-11

### Changed
- A new look: the paperback reading room. Cream book paper and black ink with orange and teal bands in the light theme, and a warm reading-lamp brown with cream text in the dark theme (it follows your system setting). Headings and answers are set in Fraunces, the interface in Commissioner; both fonts are part of the app, so nothing is fetched from the internet.
- Your documents now stand on a shelf as paperback spines, and the Library shows them as covers. Every document gets its own band colour, and the same colour marks its footnotes and passages, so you can see at a glance which book an answer came from.
- Answers read like a book page: footnote numbers in the text, footnotes underneath, and a running head that says which collection was searched.
- Clicking a footnote now jumps to its passage further down the page and underlines it in pencil, instead of opening a dialog. "Read in context" still shows the passage inside its document, underlined the same way.
- The question you asked sits in the margin beside the answer, like a reader's note.
- The ask box is calmer: search mode, collection, answer source and learning mode are tucked into "Search options", with a one-line summary of what is selected. The introduction is only shown until you add your first document.
- Clearer wording for passages ("Relevant" or "Below the cut-off, not used") alongside the scores, and for the "no passages matched" message.
- Larger touch targets (44 px) for buttons, links in menus and options; icons are now drawn consistently instead of using emoji or text symbols.

### Added
- Earlier questions: Folio remembers your last 12 questions on this device and shows them in the margin (and as "Ask again" buttons before you ask), so you can ask them again with one click. "Clear earlier questions" and "Reset all data" remove them; they are never sent anywhere or included in backups.
- A sample book for first-time visitors: "Add the sample book" adds a short guide, *Caring for paperbacks*, with suggested questions to try. It is processed on your device like any other file and can be deleted in the Library.
- "Copy with sources" copies an answer together with its numbered footnotes.
- Press "/" anywhere on the Ask page to start typing a question.

## [1.0.1] - 2026-12-02

### Security
- Fixed GHSA-g3hv-75wg-m249 (minimatch, build tooling only): the precache glob used by vite-plugin-pwa / workbox-build now resolves to glob 14.0.7 with minimatch 11.0.10 via npm `overrides` (glob 11 does not work with minimatch 11, so glob itself is lifted).
- The glob upgrade also clears GHSA-3g3m-2fjr-6pw4 (glob) and GHSA-ghv9-86vm-4v8m (cross-spawn, no longer installed); `npm audit` reports 0 vulnerabilities.
- Build tooling floors raised to vite ^7.3.8 and vite-plugin-pwa ^1.3.0. No runtime dependency changes; nothing in the shipped app changes apart from the version number.

## [1.0.0] - 2026-11-27

### Added
- Folio, "Ask your documents. Privately.": private document search and question answering with a retrieval-augmented generation (RAG) pipeline that runs in the browser. No uploads, no account.
- Ingestion of PDF (self-hosted pdf.js in a CSP-guarded worker), DOCX (mammoth), Markdown and TXT files, several at once or a whole folder (picker or drag and drop).
- Heading- and page-aware chunking (~500 tokens with overlap by default, both configurable) that keeps the source file, page range and heading path of every chunk.
- Embeddings in a Web Worker with Transformers.js 4 (BGE small en v1.5 by default, or all-MiniLM-L6-v2), WebGPU when available with WASM fallback, active backend shown, per-file progress, self-hosted ONNX Runtime WASM.
- IndexedDB storage of collections, documents and chunks with vectors; create, rename and delete collections; delete and re-process documents; documents stay keyword-searchable when the embedding model can't be downloaded, with one-click "Create embeddings" later.
- Local search: semantic (cosine similarity), keyword (BM25) and hybrid (reciprocal rank fusion), with passage, file, page, heading and score, and "Open in context" with the passage highlighted in its document.
- Optional answers: on-device Qwen2.5 0.5B/1.5B Instruct via WebLLM 0.2.89 (only when WebGPU is available, after a download-size warning; model libraries pinned to a commit and verified by SRI hash), or bring-your-own-key Anthropic, OpenAI, Gemini, OpenRouter and Ollama reusing Promptvault's provider code, sending only the question and top passages after showing the exact request, with a Stop button.
- Clickable source citations, warnings for uncited answers or unknown source numbers, and the "I couldn't find that in your documents." rule (no model call when nothing is relevant; the model is instructed to use the same sentence).
- Learning mode "Show the pipeline": question embedding preview, top-k chunks with scores and cut-off, exact prompt (and full BYOK request), raw response and citation mapping, with plain-language explanations and sliders for chunk size, overlap and top-k.
- Settings: embedding model, backend, relevance cut-off, chunk size and overlap; downloaded models (embedding and chat) with sizes, Remove per model and "Clear downloaded models"; on-device model choice; API keys (memory-only by default, opt-in remember, masked, Forget key / Forget all); JSON export/import with embeddings; Reset all data.
- About & models page with every model's name, size, license and link, and every network request the app can make.
- Privacy: no analytics and no visit counter; strict CSP with exact hosts (Hugging Face model hosts, raw.githubusercontent.com for WebLLM libraries, BYOK providers); all workers inherit it via blob: starts.
- Installable offline PWA with an "Install app" button; SEO title, FAQ with FAQPage JSON-LD, Open Graph image, sitemap.xml and robots.txt.
- Branding: Folio logo (open book with a gold bookmark), burgundy, cream and gold palette for light and dark mode, favicon and PWA icons.
- Version in the footer; in-app Feedback menu with GitHub issue forms; CONTRIBUTING.md.
- Studio credit in the footer (Silverlight DevTech mark, copyright, license link, "More apps"); LICENSE.md (PolyForm Noncommercial 1.0.0); README License and Trademarks sections; THIRD-PARTY-NOTICES.md.
- Unit tests for chunking, parsers (plus real pdf.js and mammoth on generated fixtures in CI), vector maths, BM25, semantic/keyword/hybrid retrieval with fixture vectors, prompt assembly, citations, the not-found rule, the mocked end-to-end pipeline, BYOK request previews, settings, routing, CSP, WebLLM pinning, cache grouping, backups, FAQ JSON-LD, feedback URLs and the provider suite.

[Unreleased]: https://github.com/lance6x5/doc-chat/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/lance6x5/doc-chat/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/lance6x5/doc-chat/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/lance6x5/doc-chat/releases/tag/v1.0.0
