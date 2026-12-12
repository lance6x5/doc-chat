import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync, readdirSync, existsSync, createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { buildCsp } from './src/lib/csp.js';
import { faqJsonLd } from './src/lib/faq.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
// base must match the GitHub repo name so assets resolve on GitHub Pages.
const BASE = '/doc-chat/';

/** CSP <meta>, production only (the dev server needs inline scripts for HMR). See src/lib/csp.js. */
function cspPlugin() {
  return {
    name: 'folio-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const marker = '<meta charset="UTF-8" />';
      if (!html.includes(marker)) throw new Error('index.html is missing <meta charset="UTF-8" />');
      return html.replace(marker, `${marker}\n    <meta http-equiv="Content-Security-Policy" content="${buildCsp()}" />`);
    },
  };
}

/** FAQPage JSON-LD generated from the same list the page shows (src/lib/faq.js). */
function faqPlugin() {
  return {
    name: 'folio-faq-jsonld',
    transformIndexHtml(html) {
      const json = JSON.stringify(faqJsonLd()).replace(/</g, '\\u003c');
      return html.replace('<!-- FAQ_JSON_LD -->', `<script type="application/ld+json">${json}</script>`);
    },
  };
}

/**
 * Self-host ONNX Runtime's WebAssembly files under <base>/ort/<version>/ so
 * nothing is loaded from a CDN (Transformers.js would otherwise use
 * cdn.jsdelivr.net). Same approach as Hushscribe.
 */
const ORT_DIR = resolve(root, 'node_modules/onnxruntime-web/dist');
const ORT_FILE = /^ort-wasm-simd-threaded(\.asyncify)?\.(mjs|wasm)$/;
const ORT_VERSION = (() => {
  try {
    return JSON.parse(readFileSync(resolve(root, 'node_modules/onnxruntime-web/package.json'), 'utf8')).version;
  } catch {
    return 'dev';
  }
})();

/** Vite also copies ONNX Runtime's default .wasm into assets/; we always point ORT at ort/<version>/, so drop it. */
function dropDuplicateOrtWasm() {
  return {
    name: 'folio-drop-duplicate-ort-wasm',
    apply: 'build',
    generateBundle(_opts, bundle) {
      for (const name of Object.keys(bundle)) if (/^assets\/ort-wasm[^/]*\.wasm$/.test(name)) delete bundle[name];
    },
  };
}

function ortAssetsPlugin() {
  return {
    name: 'folio-ort-assets',
    generateBundle() {
      if (!existsSync(ORT_DIR)) throw new Error(`onnxruntime-web not found at ${ORT_DIR}`);
      const files = readdirSync(ORT_DIR).filter((f) => ORT_FILE.test(f));
      if (files.length < 4) throw new Error(`Expected 4 ONNX Runtime files, found: ${files.join(', ')}`);
      for (const f of files) this.emitFile({ type: 'asset', fileName: `ort/${ORT_VERSION}/${f}`, source: readFileSync(join(ORT_DIR, f)) });
    },
    configureServer(server) {
      server.middlewares.use(`${BASE}ort/`, (req, res, next) => {
        const name = decodeURIComponent((req.url || '').split('?')[0]).split('/').pop();
        if (!ORT_FILE.test(name) || !existsSync(join(ORT_DIR, name))) return next();
        res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        createReadStream(join(ORT_DIR, name)).pipe(res);
      });
    },
  };
}

/**
 * Self-host pdf.js support files (CMaps for CJK text and standard fonts)
 * under <base>/pdfjs/ so nothing is fetched from a CDN. Same as Fileward.
 */
const PDFJS_DIRS = ['cmaps', 'standard_fonts'];
const PDFJS_DIR = resolve(root, 'node_modules/pdfjs-dist');
function pdfjsAssetsPlugin() {
  return {
    name: 'folio-pdfjs-assets',
    generateBundle() {
      for (const dir of PDFJS_DIRS) {
        const abs = join(PDFJS_DIR, dir);
        if (!existsSync(abs)) throw new Error(`pdfjs-dist/${dir} not found`);
        for (const f of readdirSync(abs)) {
          const p = join(abs, f);
          if (statSync(p).isFile()) this.emitFile({ type: 'asset', fileName: `pdfjs/${dir}/${f}`, source: readFileSync(p) });
        }
      }
    },
    configureServer(server) {
      server.middlewares.use(`${BASE}pdfjs/`, (req, res, next) => {
        const rel = decodeURIComponent((req.url || '').split('?')[0]).replace(/^\/+/, '');
        const p = join(PDFJS_DIR, rel);
        if (!PDFJS_DIRS.includes(rel.split('/')[0]) || rel.includes('..') || !existsSync(p)) return next();
        createReadStream(p).pipe(res);
      });
    },
  };
}

export default defineConfig({
  base: BASE,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __ORT_VERSION__: JSON.stringify(ORT_VERSION),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 8000,
  },
  worker: {
    format: 'es',
    plugins: () => [dropDuplicateOrtWasm()],
    rollupOptions: {
      output: {
        entryFileNames: 'assets/worker-[name]-[hash].js',
        chunkFileNames: 'assets/worker-chunk-[name]-[hash].js',
      },
    },
  },
  optimizeDeps: { exclude: ['@huggingface/transformers', 'onnxruntime-web', '@mlc-ai/web-llm'] },
  plugins: [
    react(),
    cspPlugin(),
    faqPlugin(),
    ortAssetsPlugin(),
    pdfjsAssetsPlugin(),
    dropDuplicateOrtWasm(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'logo.svg', 'mark.svg', 'apple-touch-icon.png', 'silverlight-mark.svg'],
      manifest: {
        id: BASE,
        name: 'Folio – Private Doc Chat',
        short_name: 'Folio',
        description: 'Search and ask questions about your own documents with a RAG pipeline that runs in your browser. No uploads.',
        theme_color: '#b0451a',
        background_color: '#f4ecdc',
        display: 'standalone',
        start_url: BASE,
        scope: BASE,
        categories: ['productivity', 'education', 'utilities'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        // App shell (including the self-hosted fonts), the embedding worker (Transformers.js) and pdf.js, so adding documents and searching work offline.
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,webmanifest,woff2}'],
        // The optional WebLLM worker (large) and the ONNX Runtime WASM are cached on first use instead.
        globIgnores: ['**/og-image.png', 'ort/**', 'pdfjs/**', 'assets/worker-llm*'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        // Cross-origin requests (model weights, AI providers) are never touched by the
        // service worker: Transformers.js and WebLLM cache model files themselves.
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/(ort|pdfjs)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'folio-runtime-files', expiration: { maxEntries: 300 } },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/assets\/worker-llm/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'folio-webllm-worker', expiration: { maxEntries: 4 } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js', 'src/**/*.test.js'],
  },
});
