// Post-build checks: CSP, FAQ JSON-LD, self-hosted ONNX Runtime and pdf.js, workers, PWA files, no analytics.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildCsp } from '../src/lib/csp.js';
import { FAQ } from '../src/lib/faq.js';

const dist = new URL('../dist/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const fail = (m) => {
  console.error(`check-dist: ${m}`);
  process.exit(1);
};
const html = readFileSync(join(dist, 'index.html'), 'utf8');
if (!html.includes(`content="${buildCsp()}"`)) fail('CSP meta tag missing or different from src/lib/csp.js');
const ld = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
if (!ld) fail('FAQPage JSON-LD missing');
const data = JSON.parse(ld[1]);
if (data['@type'] !== 'FAQPage' || data.mainEntity.length !== FAQ.length) fail('FAQPage JSON-LD does not match src/lib/faq.js');
if (/abacus|googletagmanager|google-analytics|plausible/i.test(html)) fail('analytics found in index.html');
for (const f of ['manifest.webmanifest', 'sw.js', 'robots.txt', 'sitemap.xml', 'og-image.png', 'logo.svg', 'silverlight-mark.svg', 'icon-512.png', 'icon-maskable-512.png']) {
  if (!existsSync(join(dist, f))) fail(`missing ${f}`);
}
const ortRoot = join(dist, 'ort');
const versions = existsSync(ortRoot) ? readdirSync(ortRoot) : [];
if (versions.length !== 1) fail(`expected one ONNX Runtime version folder, found ${versions.join(', ') || 'none'}`);
const ort = readdirSync(join(ortRoot, versions[0]));
for (const f of ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  if (!ort.includes(f)) fail(`missing ort/${versions[0]}/${f}`);
}
for (const dir of ['cmaps', 'standard_fonts']) {
  if (!existsSync(join(dist, 'pdfjs', dir)) || readdirSync(join(dist, 'pdfjs', dir)).length < 5) fail(`missing pdfjs/${dir}`);
}
const assets = readdirSync(join(dist, 'assets'));
if (!assets.some((f) => /^worker-embed\.worker/.test(f))) fail('embedding worker bundle missing');
if (!assets.some((f) => /^worker-llm\.worker/.test(f))) fail('WebLLM worker bundle missing');
if (!assets.some((f) => /^pdf\.worker\.min.*\.mjs$/.test(f))) fail('pdf.js worker missing');
const js = assets.filter((f) => /\.m?js$/.test(f));
const all = js.map((f) => [f, readFileSync(join(dist, 'assets', f), 'utf8')]);
if (all.some(([, s]) => /abacus\.jasoncameron|googletagmanager|google-analytics/.test(s))) fail('analytics or visit counter found in a bundle');
if (all.some(([, s]) => /cdn\.jsdelivr\.net\/npm\/@huggingface/.test(s) && !/wasmPaths/.test(s))) console.warn('check-dist: note: a bundle mentions the jsDelivr CDN (ONNX Runtime default; overridden at runtime by wasmPaths)');
// Report (not fail) any dynamic code evaluation; the CSP blocks it ('unsafe-eval' is not allowed), so it must be on unused paths.
for (const [f, s] of all) {
  const n = (s.match(/new Function\(|\beval\(/g) || []).length;
  if (n) console.log(`check-dist: info: ${f} contains ${n} eval/new Function reference(s) (blocked by CSP if ever reached)`);
}
console.log(`check-dist: OK (ONNX Runtime ${versions[0]}, ${assets.length} assets)`);
