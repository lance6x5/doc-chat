import { EMBED_MODELS, LLM_MODELS, EMBED_REVISION, WEBLLM_LIB_COMMIT, modelCardUrl, sizeLabel, webllmWeightsUrl } from '../lib/models.js';
import { MODEL_HOSTS, WEBLLM_LIB_HOSTS, PROVIDER_HOSTS } from '../lib/csp.js';
import { href } from '../lib/router.js';

export default function AboutPage({ titleRef }) {
  return (
    <section aria-labelledby="page-title" className="about">
      <h1 id="page-title" ref={titleRef} tabIndex={-1}>
        About Folio
      </h1>
      <p className="lead">
        Folio lets you search and ask questions about your own documents with a retrieval-augmented generation (RAG) pipeline that runs in your
        browser. It is also a hands-on way to learn how RAG works: turn on <a href={href('home')}>Show the pipeline</a> on the Ask page.
      </p>

      <div className="panel">
        <h2>Privacy: what stays on your device</h2>
        <ul>
          <li>Your files are read, split and embedded inside this browser tab and stored in this browser (IndexedDB). They are never uploaded.</li>
          <li>Search (semantic, keyword and hybrid) always runs locally.</li>
          <li>There is no Folio server, no account, no cookies, no analytics and no visit counter.</li>
          <li>
            A strict Content Security Policy only lets the app connect to the hosts listed below, and the background workers (embeddings, the on-device
            model, PDF reading) run under the same policy.
          </li>
        </ul>
        <h3>Every network request the app can make</h3>
        <ul>
          <li>The app itself from lance6x5.github.io (then cached for offline use), including its self-hosted ONNX Runtime and pdf.js files.</li>
          <li>
            <strong>Embedding model weights</strong>, once, from Hugging Face: {MODEL_HOSTS.map((h) => h.replace('https://', '')).join(', ')} (the Hub
            redirects large files to its storage CDNs).
          </li>
          <li>
            <strong>Only if you turn on the on-device model:</strong> its weights from Hugging Face (same hosts) and its compiled WebGPU library from{' '}
            {WEBLLM_LIB_HOSTS.map((h) => h.replace('https://', '')).join(', ')}, pinned to commit <code>{WEBLLM_LIB_COMMIT.slice(0, 12)}</code> and
            checked against a SHA-256 hash before it runs.
          </li>
          <li>
            <strong>Only if you choose your own API key and press Send:</strong> your question and the top retrieved passages, to the one provider you
            picked ({PROVIDER_HOSTS.map((h) => h.replace(/^https?:\/\//, '')).join(', ')}). You see the exact request first.
          </li>
          <li>Links you click (GitHub feedback, model cards) open in a new tab.</li>
        </ul>
      </div>

      <div className="panel">
        <h2>Models</h2>
        <p className="small muted">Weights download once from the Hugging Face Hub and are cached in your browser. Remove them any time in Settings.</p>
        <div className="table-wrap">
          <table className="simple-table">
            <caption>Embedding models (Transformers.js, revision “{EMBED_REVISION}”)</caption>
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">Download</th>
                <th scope="col">License</th>
              </tr>
            </thead>
            <tbody>
              {EMBED_MODELS.map((m) => (
                <tr key={m.id}>
                  <td>
                    <a href={modelCardUrl(m.repo)} target="_blank" rel="noopener noreferrer">
                      {m.repo}
                    </a>
                    <br />
                    <span className="small muted">
                      {m.label}: ONNX conversion of {m.source}; {m.dims} dimensions, reads up to {m.maxTokens} tokens
                    </span>
                  </td>
                  <td>
                    {sizeLabel(m.sizeMB.wasm)} (8-bit, WASM)
                    <br />
                    {sizeLabel(m.sizeMB.webgpu)} (32-bit, WebGPU)
                  </td>
                  <td>
                    <a href={m.licenseUrl} target="_blank" rel="noopener noreferrer">
                      {m.license}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-wrap">
          <table className="simple-table">
            <caption>On-device chat models (WebLLM, WebGPU only, optional)</caption>
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">Download</th>
                <th scope="col">License</th>
              </tr>
            </thead>
            <tbody>
              {LLM_MODELS.map((m) => (
                <tr key={m.id}>
                  <td>
                    <a href={m.licenseUrl} target="_blank" rel="noopener noreferrer">
                      {m.baseRepo}
                    </a>
                    <br />
                    <span className="small muted">
                      MLC 4-bit builds: <a href={webllmWeightsUrl(m.variants.f16.modelId).replace(/resolve\/main\/$/, '')}>{m.variants.f16.modelId}</a> or{' '}
                      {m.variants.f32.modelId}
                    </span>
                  </td>
                  <td>{sizeLabel(m.downloadMB)} (approx.)</td>
                  <td>
                    <a href={m.licenseUrl} target="_blank" rel="noopener noreferrer">
                      {m.license}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small">All bundled models are under permissive licenses (MIT or Apache-2.0) that allow commercial use.</p>
      </div>

      <div className="panel">
        <h2>How the answer rules work</h2>
        <ul>
          <li>Only passages that pass the relevance cut-off (or contain a question word, in keyword and hybrid modes) are given to a model.</li>
          <li>If nothing passes, Folio answers “I couldn't find that in your documents.” itself, without calling any model.</li>
          <li>The model is told to use only the numbered sources, cite them like [1], and reply with exactly that sentence when the sources lack the answer.</li>
          <li>Citations become links to the passage. Answers with no citations, or with citations to sources that don't exist, get a warning.</li>
          <li>Small on-device models make more mistakes than large hosted ones: always check the cited passages.</li>
        </ul>
      </div>

      <div className="panel">
        <h2>Open source inside</h2>
        <p className="small">
          Transformers.js and ONNX Runtime Web (Apache-2.0 / MIT), WebLLM (Apache-2.0), pdf.js (Apache-2.0), mammoth (BSD-2-Clause), React (MIT).
          Folio itself is source-available under the PolyForm Noncommercial License 1.0.0:{' '}
          <a href="https://github.com/lance6x5/doc-chat">github.com/lance6x5/doc-chat</a>.
        </p>
      </div>
    </section>
  );
}
