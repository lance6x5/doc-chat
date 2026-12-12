# Third-party notices

Folio bundles or downloads the following third-party software and models. Each keeps its own license.

## Bundled libraries

| Package | License | Source |
| --- | --- | --- |
| @huggingface/transformers (Transformers.js) | Apache-2.0 | https://github.com/huggingface/transformers.js |
| onnxruntime-web (self-hosted WASM under `ort/`) | MIT | https://github.com/microsoft/onnxruntime |
| @mlc-ai/web-llm (incl. TVM runtime and web-tokenizers) | Apache-2.0 | https://github.com/mlc-ai/web-llm |
| pdfjs-dist 6 (pdf.js; CMaps and standard fonts self-hosted under `pdfjs/`) | Apache-2.0 | https://github.com/mozilla/pdf.js |
| mammoth | BSD-2-Clause | https://github.com/mwilliamson/mammoth.js |
| React, React DOM | MIT | https://github.com/facebook/react |
| Workbox (via vite-plugin-pwa) | MIT | https://github.com/GoogleChrome/workbox |

## Fonts (self-hosted in `src/fonts/`, latin subset, from the @fontsource 5.3.1 packages)

Both families are licensed under the SIL Open Font License 1.1 (https://openfontlicense.org).

| File | Family | SHA-256 |
| --- | --- | --- |
| fraunces-latin-400-normal.woff2 | Fraunces (Undercase Type) | `e558f39453a9c611908be04294b50dea5f21ae6c49b41c6e47f4115e91f90209` |
| fraunces-latin-400-italic.woff2 | Fraunces | `475b154af19c6b4ef371db22078b5044a078ce2467e11ef22a7b87f77837caf3` |
| fraunces-latin-600-normal.woff2 | Fraunces | `3a1de7711d147bad4422825045f87597fd77cca72e7c96d3b0a81735d00dda82` |
| commissioner-latin-400-normal.woff2 | Commissioner (Kostas Bartsokas) | `c20800a516ea924950a66b72590c9f87e94a2b49db0a7dfaef81bbc7b8960536` |
| commissioner-latin-500-normal.woff2 | Commissioner | `75bd29d5bb39914fe9f31c389a068028dbbd26b688c70b37d883f8d4d1a612d1` |
| commissioner-latin-600-normal.woff2 | Commissioner | `72487f9e5ddaf0ec4a24f136e1542d15027bbaf5882fd1b416d59f2e7806725b` |

## Code reused from sibling projects (same owner, same license)

- Bring-your-own-key provider modules, key store and model picker from Promptvault (`prompt-library`), via Hushscribe (`private-transcriber`).
- CSP-inheriting worker start, self-hosted ONNX Runtime and model-cache handling from Hushscribe; self-hosted pdf.js loader from Fileward (`private-file-toolkit`).

## Models (downloaded at runtime by the user's browser, not redistributed)

| Model | License |
| --- | --- |
| BAAI/bge-small-en-v1.5 (ONNX: Xenova/bge-small-en-v1.5) | MIT |
| sentence-transformers/all-MiniLM-L6-v2 (ONNX: Xenova/all-MiniLM-L6-v2) | Apache-2.0 |
| Qwen/Qwen2.5-0.5B-Instruct and Qwen2.5-1.5B-Instruct (MLC builds by mlc-ai) | Apache-2.0 |
| WebLLM compiled model libraries (github.com/mlc-ai/binary-mlc-llm-libs, pinned commit) | built from MLC LLM (Apache-2.0); the libraries repository itself has no license file |
