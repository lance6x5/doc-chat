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
