/**
 * Starts Folio's Web Workers and talks to them.
 *
 * Privacy: a worker loaded from a normal URL gets its CSP from the HTTP
 * response (GitHub Pages sends none), not from the page's <meta> CSP. So every
 * worker is started from a tiny blob: module that imports the real script.
 * Workers created from blob: URLs inherit the page's policy, which means the
 * page's connect-src list also applies inside the worker (same pattern as
 * Fileward and Hushscribe).
 */

/** Start a module worker that inherits this page's Content-Security-Policy. */
export function createGuardedWorker(scriptUrl, name) {
  const abs = new URL(scriptUrl, location.href).href;
  const shim = new Blob([`import ${JSON.stringify(abs)};\n`], { type: 'text/javascript' });
  const blobUrl = URL.createObjectURL(shim);
  try {
    return new Worker(blobUrl, { type: 'module', name });
  } finally {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
  }
}

/**
 * Request/response wrapper. Requests carry an id; the worker answers with
 * { id, type: 'result' | 'error', ... }. Messages without a pending id
 * (status, download progress) go to onEvent.
 */
export class WorkerRpc {
  constructor(scriptUrl, name, onEvent, initMessage) {
    this.scriptUrl = scriptUrl;
    this.name = name;
    this.onEvent = onEvent;
    this.initMessage = initMessage;
    this.worker = null;
    this.nextId = 1;
    this.pending = new Map();
  }

  ensure() {
    if (this.worker) return this.worker;
    const w = createGuardedWorker(this.scriptUrl, this.name);
    w.onmessage = (e) => {
      const msg = e.data || {};
      const p = msg.id != null ? this.pending.get(msg.id) : null;
      if (p && (msg.type === 'result' || msg.type === 'error')) {
        this.pending.delete(msg.id);
        if (msg.type === 'result') p.resolve(msg);
        else {
          const err = new Error(msg.message || 'Something went wrong.');
          err.kind = msg.kind;
          p.reject(err);
        }
        return;
      }
      if (p && msg.type === 'progress') p.onProgress?.(msg);
      this.onEvent?.(msg);
    };
    w.onerror = (e) => {
      e.preventDefault?.();
      const err = new Error('The engine could not start. Reload the page and try again.');
      for (const p of this.pending.values()) p.reject(err);
      this.pending.clear();
      this.onEvent?.({ type: 'error', message: err.message });
      this.terminate();
    };
    if (this.initMessage) w.postMessage(this.initMessage());
    this.worker = w;
    return w;
  }

  request(msg, { transfer = [], onProgress } = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onProgress });
      this.ensure().postMessage({ ...msg, id }, transfer);
    });
  }

  post(msg) {
    this.ensure().postMessage(msg);
  }

  terminate() {
    this.worker?.terminate();
    this.worker = null;
    const err = new Error('Stopped.');
    err.kind = 'aborted';
    for (const p of this.pending.values()) p.reject(err);
    this.pending.clear();
  }
}
