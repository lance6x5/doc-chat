/**
 * Lazy pdf.js loader for text extraction (same approach as Fileward).
 * pdf.js runs in our CSP-guarded worker (started from a blob: module so the
 * page's Content-Security-Policy applies inside it), and its CMaps and
 * standard fonts are self-hosted under <base>/pdfjs/ (see vite.config.js).
 * Nothing is fetched from a CDN and the PDF never leaves the browser.
 */
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createGuardedWorker } from './worker-client.js';

const BASE = import.meta.env.BASE_URL;
let libPromise;

export function loadPdfjs() {
  libPromise ??= import('pdfjs-dist').then((lib) => {
    lib.GlobalWorkerOptions.workerPort = createGuardedWorker(workerUrl, 'pdfjs');
    return lib;
  });
  return libPromise;
}

/**
 * Open a PDF from bytes (a copy is passed because pdf.js detaches the buffer).
 * Returns { doc, close }: pdf.js 6 removed PDFDocumentProxy.destroy(), so the loading task is destroyed instead.
 */
export async function openPdf(bytes) {
  const lib = await loadPdfjs();
  const task = lib.getDocument({
    data: bytes.slice(),
    isEvalSupported: false,
    enableXfa: false,
    cMapUrl: `${BASE}pdfjs/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${BASE}pdfjs/standard_fonts/`,
  });
  try {
    const doc = await task.promise;
    return { doc, close: () => task.destroy() };
  } catch (err) {
    if (err?.name === 'PasswordException') {
      throw new Error('This PDF is password-protected. Remove the password in your PDF reader, then try again.');
    }
    throw new Error('This PDF could not be read. It may be damaged or not a PDF.');
  }
}
