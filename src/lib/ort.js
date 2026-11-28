/**
 * ONNX Runtime WASM files to load (self-hosted under <base>/ort/<version>/).
 * Mirrors Transformers.js' own choice: the "asyncify" build (which also
 * powers WebGPU), except Safari < 26 without WebGPU, which needs the plain
 * build. (From Hushscribe.)
 */
export function ortFiles(userAgent = '', vendor = '', hasWebGpu = false) {
  const isSafari = vendor.includes('Apple') && !/CriOS|FxiOS|EdgiOS|OPiOS|mercury|brave/i.test(userAgent) && !userAgent.includes('Chrome') && !userAgent.includes('Android');
  const m = userAgent.match(/Version\/(\d+)/);
  const below26 = isSafari && (m ? parseInt(m[1], 10) < 26 : false);
  const suffix = below26 && !hasWebGpu ? '' : '.asyncify';
  return { mjs: `ort-wasm-simd-threaded${suffix}.mjs`, wasm: `ort-wasm-simd-threaded${suffix}.wasm` };
}
