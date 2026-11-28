/**
 * The exact bring-your-own-key request, for the preview panel. Built with the
 * same provider.buildRequest() used by the real call, with the key masked.
 * (Adapted from Hushscribe / Promptvault.)
 */

/** Mask secrets in a header map for display: show only the last 4 characters. */
export function maskHeaders(headers = {}) {
  const secret = /^(x-api-key|authorization|x-goog-api-key)$/i;
  const out = {};
  for (const [k, v] of Object.entries(headers)) {
    if (!secret.test(k)) {
      out[k] = v;
      continue;
    }
    const s = String(v);
    const bearer = s.startsWith('Bearer ') ? 'Bearer ' : '';
    const raw = s.slice(bearer.length);
    out[k] = raw ? `${bearer}••••${raw.slice(-4)}` : s;
  }
  return out;
}

export function previewRequest(provider, { key, model, maxTokens, system, prompt }) {
  const { url, init } = provider.buildRequest({ key: key || '', model, maxTokens, system, prompt });
  let body = init.body;
  try {
    body = JSON.stringify(JSON.parse(init.body), null, 2);
  } catch {
    /* keep raw */
  }
  return { method: init.method, url, headers: maskHeaders(init.headers), body };
}

/** Text form of a preview (also used by the learning panel). */
export function previewText(p) {
  return `${p.method} ${p.url}\n${Object.entries(p.headers)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')}\n\n${p.body}`;
}
