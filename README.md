<p align="center"><img src="public/logo.svg" alt="Folio logo" width="320"></p>

# Folio

**Ask your documents. Privately.**

A **Silverlight DevTech** project · © 2026 Silverlight DevTech. Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).

More apps: https://lance6x5.github.io/

Folio (repo: `doc-chat`) lets you search and ask questions about your own documents with a **retrieval-augmented generation (RAG)** pipeline that runs **in your browser**. Drop in PDFs, Word files, Markdown and text; Folio splits them into passages, embeds them with a small open-source model ([Transformers.js](https://github.com/huggingface/transformers.js)), and finds the passages that answer your question. Optional written answers come from an on-device model ([WebLLM](https://github.com/mlc-ai/web-llm), WebGPU) or your own API key, and always cite their sources. It is also a learning tool: **Show the pipeline** reveals every step. React + Vite, hosted on GitHub Pages.

**Live app:** https://lance6x5.github.io/doc-chat/

## Features

- **Ingestion.** PDF (pdf.js, self-hosted, in a CSP-guarded worker), DOCX (mammoth), Markdown and TXT, one by one, several at once, or a **whole folder** (picker or drag and drop). Text is split into chunks of **~500 tokens with overlap** (both configurable), keeping the **source file, page number and heading path** ("Manual › Setup › Wi-Fi") of every chunk. PDF headings are detected from font sizes; Word headings from paragraph styles; Markdown from `#`/setext headings.
- **Embeddings in a Web Worker** with Transformers.js (BGE small or MiniLM), with progress per file. WebGPU when available, WASM fallback, and the active backend is shown.
- **Storage in IndexedDB**: collections ("Work notes", "Home manuals"), documents (their extracted text) and chunks with vectors. Rename and delete collections, delete or re-process documents.
- **Search, always local:** **semantic** (cosine similarity of embeddings), **keyword** (BM25) and **hybrid** (reciprocal rank fusion of both). Results show the passage, file, page, heading and score; **Open in context** shows the passage highlighted inside its document.
- **Keyword search works immediately**, even before (or without) the embedding model: if the model can't be downloaded, documents stay searchable by keywords and can be embedded later with one click.
- **Answers (optional):**
  - **On-device model (no key):** Qwen2.5 0.5B or 1.5B Instruct via WebLLM, **only offered when WebGPU is available**, after a clear **download-size warning** (≈0.3 GB or ≈0.9 GB).
  - **Your API key (BYOK):** Anthropic, OpenAI, Google Gemini, OpenRouter or a local Ollama. **Only the top retrieved passages and the question** are sent, and the app shows **exactly what will be sent** before you press Send. Stop button while streaming.
  - Answers **cite sources as clickable references** to the retrieved chunks. Folio says **"I couldn't find that in your documents."** instead of guessing: if no passage passes the relevance cut-off it answers that itself without calling any model, and the model is instructed to reply with exactly that sentence when the passages don't contain the answer. Answers with no citations, or with citations to non-existent sources, get a warning.
- **Learning mode ("Show the pipeline"):** the question's embedding (first numbers of 384), the top-k chunks with scores and whether each is used, the exact assembled prompt (system + user message, and the full HTTP request for BYOK), and the raw response with the citations found, each with a short plain-language explanation. **Sliders for chunk size, overlap and top-k**: top-k re-runs retrieval instantly; chunk size and overlap show how many chunks your documents would have and re-process them on request.
- **Reading room design:** documents stand on a shelf as paperback spines (and as covers in the Library), each with its own band colour; answers are set like a book page with numbered footnotes that jump to their passage and underline it in pencil; your question sits in the margin. Light theme (cream paper, black ink, orange and teal bands) and dark theme (a reading lamp at night), following the system setting. Fraunces and Commissioner fonts are self-hosted.
- **Earlier questions** (last 12, kept only in this browser under `folio.notes`, never in backups), a **sample book** to try Folio without your own files, **Copy with sources**, and **/** to start a question.
- **Your data:** one JSON backup with everything (embeddings included as base64), import on any device, and **Reset all data** with a typed confirmation.
- **Installable PWA** with an "Install app" button, works offline after the first visit (adding documents and searching need no network once the embedding model is cached), light and dark mode, mobile-first (375px and up), keyboard accessible.
- **SEO:** title "Private Doc Chat – Ask Your PDFs and Notes, No Upload", FAQ with FAQPage JSON-LD generated from the visible list, Open Graph image, `sitemap.xml`, `robots.txt`.

## Models

| Use | Model | Repo / source | Approx. download | License |
| --- | --- | --- | --- | --- |
| Embeddings (default) | BGE small en v1.5 | [Xenova/bge-small-en-v1.5](https://huggingface.co/Xenova/bge-small-en-v1.5) (ONNX of [BAAI/bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5)) | ≈34 MB (8-bit, WASM) / ≈134 MB (fp32, WebGPU) | MIT |
| Embeddings (fastest) | all-MiniLM-L6-v2 | [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) (ONNX of [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)) | ≈23 MB / ≈90 MB | Apache-2.0 |
| On-device answers | Qwen2.5 0.5B Instruct | [mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC](https://huggingface.co/mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC) (or `-q4f32_1-MLC`) of [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) | ≈0.3 GB | Apache-2.0 |
| On-device answers | Qwen2.5 1.5B Instruct | [mlc-ai/Qwen2.5-1.5B-Instruct-q4f16_1-MLC](https://huggingface.co/mlc-ai/Qwen2.5-1.5B-Instruct-q4f16_1-MLC) (or `-q4f32_1-MLC`) of [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) | ≈0.9 GB | Apache-2.0 |

- All models are under **permissive licenses that allow commercial use**, so none blocks Silverlight DevTech's commercial licensing. (Larger Qwen2.5 sizes such as 3B use a research license and were deliberately not included.)
- BGE small reads up to 512 tokens, which matches the default ~500-token chunks; MiniLM reads 256 (longer chunks are truncated for embedding but still shown and sent in full). BGE queries get its recommended instruction prefix; the pipeline panel shows it.
- **Pinning.** Embedding weights use Hub revision `main` (`EMBED_REVISION`), and WebLLM weights use `resolve/main/`; commit hashes couldn't be looked up because huggingface.co is blocked from the build machine. WebLLM's compiled **model libraries** (WebGPU kernels, ~6 MB each) are **pinned to commit [`5b7251f`](https://github.com/mlc-ai/binary-mlc-llm-libs/tree/5b7251f3bdce957be2a7bf73a6f6c560d9874df4)** of `mlc-ai/binary-mlc-llm-libs` and **verified with SHA-256 SRI hashes** (WebLLM refuses to run a file that doesn't match). `@mlc-ai/web-llm` is pinned to exactly 0.2.89, whose libraries are `v0_2_87`.
- q4f16 builds are used when the GPU supports `shader-f16`, otherwise q4f32.
- Sizes are estimates; progress bars and Settings show exact bytes. The in-app **About & models** page lists the same information with links.

## Privacy

- Documents, chunks, embeddings, questions and answers **stay on your device** unless you choose to send passages with your own API key.
- **No visit counter, no analytics, no cookies, no backend.** The only outside requests are model-weight downloads and, only when you choose BYOK, the provider you pick:
  1. **Embedding model weights**, once, from the Hugging Face Hub (`huggingface.co`, which redirects large files to its storage CDNs).
  2. **Only if you turn on the on-device model:** its weights (Hugging Face, same hosts) and its model library from `raw.githubusercontent.com` (pinned commit + SRI hash).
  3. **Only when you choose "My API key" and press Send:** the question and the top retrieved passages, directly to that provider.
- ONNX Runtime WebAssembly (`ort/<version>/`) and pdf.js support files (`pdfjs/`) are **self-hosted**, so no CDN is used.
- **Content-Security-Policy** (`src/lib/csp.js`, checked after every build by `scripts/check-dist.mjs`), `connect-src` exactly:
  `'self' blob: data:`, `https://huggingface.co`, `https://cas-bridge.xethub.hf.co`, `https://cdn-lfs.hf.co`, `https://cdn-lfs-us-1.hf.co`, `https://cdn-lfs-eu-1.hf.co`, `https://cdn-lfs.huggingface.co`, `https://raw.githubusercontent.com` (WebLLM model libraries), `https://api.anthropic.com`, `https://api.openai.com`, `https://generativelanguage.googleapis.com`, `https://openrouter.ai`, `http://localhost:11434`, `http://127.0.0.1:11434`. No wildcards. `script-src` adds only `'wasm-unsafe-eval'` (compiling WebAssembly, not JS eval).
- All three workers (embeddings, WebLLM, pdf.js) are started from `blob:` URLs so they **inherit the page's CSP** (same pattern as Fileward and Hushscribe).
- Trade-off: `raw.githubusercontent.com` serves any public GitHub file, so allowing it is broader than a single-purpose host. It is needed only for WebLLM's libraries; the alternative (self-hosting ~12 MB of third-party binaries) was avoided because that repository has no explicit license file. Requests there are downloads (GET) only.
- Verify it: DevTools → Network while adding a document and asking, or go offline after the embedding model has downloaded.

## Security (bring-your-own-key answers)

BYOK reuses [Promptvault](https://lance6x5.github.io/prompt-library/)'s provider code (via Hushscribe): requests go **directly from your browser** to the provider you choose. Folio has no server and never sees your keys or documents.

| Provider | Key | Requests go only to |
| --- | --- | --- |
| Anthropic (Claude) | your Anthropic key | `https://api.anthropic.com` |
| OpenAI (GPT) | your OpenAI key | `https://api.openai.com` |
| Google Gemini | your Gemini API key | `https://generativelanguage.googleapis.com` |
| OpenRouter | your OpenRouter key | `https://openrouter.ai` |
| Ollama (local models) | none | `http://localhost:11434` on your own computer |

- **Only the question and the top retrieved passages are sent** (never whole documents or other collections), and only after the app shows the exact URL, headers (key masked) and body, built by the same function as the real call.
- **One key slot per provider**; each key is only ever sent to its own provider (a unit test checks hosts and key isolation).
- **Memory-only by default.** Opt in to **"Remember on this device"** per provider to store a key in `localStorage`, with a warning that anyone with access to that browser could read it. Keys are masked to the last 4 characters; **Forget key** and **Forget all keys**; "Reset all data" removes them too.
- **Browser-direct access has risks.** Anthropic requires the `anthropic-dangerous-direct-browser-access: true` header for that reason (see the comment in `src/lib/providers/anthropic.js`). **Create a dedicated key with a spending limit.**
- **Never commit keys.** The repo contains none; `.env` files are git-ignored; tests use obviously fake values.
- Passages are wrapped in quote blocks and the model is told that document text is data, not instructions, to reduce prompt injection from documents.

## Feedback & issues

Use the **Feedback** menu in the app footer, or the [Issues page](https://github.com/lance6x5/doc-chat/issues):

- [Report a bug](https://github.com/lance6x5/doc-chat/issues/new?template=bug_report.yml)
- [Request a feature](https://github.com/lance6x5/doc-chat/issues/new?template=feature_request.yml)

The in-app links open a pre-filled GitHub issue form with only the app version and your browser, never your documents or questions. A free GitHub account is required. See [CONTRIBUTING.md](CONTRIBUTING.md) for how issues are triaged.

## Versioning

Folio follows [Semantic Versioning](https://semver.org/):

- **MAJOR**: a breaking data or schema change (e.g. the IndexedDB layout or backup format needs migration).
- **MINOR**: new features.
- **PATCH**: bug fixes.

The current version is shown in the app footer. All changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Local development

Requires Node 22+.

```bash
npm install
npm run dev      # http://localhost:5173/doc-chat/
npm test         # Vitest unit tests
npm run build    # production build into dist/ (+ post-build checks in scripts/check-dist.mjs)
npm run preview  # serve the production build
```

`scripts/make-images.ps1` (Windows PowerShell) regenerates the PNG icons and the Open Graph image.

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` runs on every push to `main` (and by hand): `npm ci`, tests, build, then `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`.

**One-time setup:** Repo Settings → Pages → Source: **"GitHub Actions"**.

If you fork under a different name, change `BASE` in `vite.config.js`.

## Testing

Unit tests (Vitest) cover the pipeline with plain data, mocks and fixed fixture vectors:

- **Chunking:** token estimate, sentence splitting (abbreviations, decimals), size budget, overlap, heading-aware breaks, page ranges and heading paths, huge sentences, offsets matching the document text.
- **Parsers:** Markdown (ATX/setext headings, lists, tables, code, front matter), TXT (form-feed pages), mammoth HTML, and PDF layout (lines, paragraphs by gaps, headings by font size, page numbers dropped, hyphenation). In CI the **real pdf.js and mammoth** run on generated PDF and DOCX fixtures.
- **Retrieval:** cosine similarity and vector helpers, BM25 tokenising/stemming/ranking, semantic/keyword/hybrid ranking with hand-made vectors, reciprocal rank fusion scores, relevance cut-offs, keyword fallback.
- **Answers:** prompt assembly (only retrieved passages, labels with file/page/heading, quote-block escaping), citation mapping (`[1]`, `[1, 2]`, `[1][2]`, unknown numbers), "not found" detection, the full pipeline with a mocked embedder and model (including "nothing relevant → no model call → I couldn't find that in your documents"), and the exact BYOK request preview.
- **Reading room helpers:** band colours per document, the earlier-questions store (dedupe, cap, bad data, reset), Copy with sources, and the sample book (chunks with headings, its suggested questions find passages).
- Settings, routing, CSP (exact hosts, every WebLLM URL allowed), WebLLM config pinning (commit + SRI), model-cache grouping, backups (vector round trip, validation), FAQ JSON-LD, feedback URLs, and the reused provider suite (request builders, stream parsers, error mapping, key isolation).

**Live check (headless Chrome on the deployed site):** PDF, DOCX, Markdown and TXT ingestion with page and heading tracking, keyword search, the pipeline panel with the exact prompt, Open in context, the local "I couldn't find that in your documents" answer, the BYOK no-key state, routes, installability and the 375px layout all worked; the only network hosts contacted were the site itself and huggingface.co.

**Not tested:** real embedding and WebLLM inference, semantic/hybrid search on real vectors, and real BYOK calls. The build machine's network returns 403 for huggingface.co (the app correctly reported this and kept keyword search working), and no API key was used.

## Project structure

```
src/
  lib/          pure logic: chunking, vector, keyword (BM25), search, prompt, pipeline, request (preview),
                parsers/ (text, markdown, mammoth HTML, PDF layout; loaders for pdf.js and mammoth),
                models, csp, ort, modelCache, library (records, backups), db (IndexedDB), settings,
                router, feedback, faq, keyStore, providers/ (BYOK), worker-client, pdfjs
  worker/       embed.worker.js (Transformers.js), llm.worker.js (WebLLM)
  components/   HomePage (ask, answers, results), PipelinePanel (learning mode), AnswerPanel, ResultsList,
                PassageModal, LibraryPage, SettingsPage, AboutPage, Header, Footer, ...
  hooks.js      embedder / LLM workers, library, ingestion queue
  install.js    "Install app" button
tests/          Vitest unit tests, fixtures and fixture writers
scripts/        check-dist.mjs (post-build checks), make-images.ps1
```

## License

Folio is **source-available**, not open source in the OSI sense. It is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md) (SPDX: `PolyForm-Noncommercial-1.0.0`).

- **Free for noncommercial use:** personal, educational, research, nonprofit and other noncommercial use is allowed under the license terms.
- **Commercial use needs a separate license:** this includes selling it, hosting it as a paid service, or using it inside a business product. Commercial licenses are available from Silverlight DevTech; to ask, open a [GitHub issue on this repo](https://github.com/lance6x5/doc-chat/issues).
- **Redistribution:** anyone who shares a copy must keep [LICENSE.md](LICENSE.md) and its `Required Notice:` line.

Third-party dependencies and the models keep their own licenses (see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).

## Trademarks

Folio and its logo are trademarks of Silverlight DevTech. The license covers the code only, not the names or logos, so forks must use a different name and logo.
