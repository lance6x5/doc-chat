/**
 * Tiny fixed corpus with hand-made "embeddings" for retrieval tests. Each
 * dimension stands for a topic, so expected similarities are obvious.
 */
export const DIMS = ['wifi', 'reset', 'battery', 'warranty', 'setup', 'volcano'];

/** Build a unit-length Float32Array from topic weights. */
export function vec(weights) {
  const v = new Float32Array(DIMS.length);
  DIMS.forEach((d, i) => (v[i] = weights[d] || 0));
  const n = Math.hypot(...v);
  return n ? v.map((x) => x / n) : v;
}

const chunk = (id, docId, index, text, weights, extra = {}) => ({
  id,
  docId,
  collectionId: 'c1',
  index,
  text,
  heading: extra.heading || '',
  page: extra.page ?? null,
  pageEnd: extra.page ?? null,
  vector: weights ? vec(weights) : null,
  model: weights ? (extra.model || 'test') : null,
});

export const CHUNKS = [
  chunk('wifi-reset', 'router', 0, 'To reset the Wi-Fi router, hold the reset button for 10 seconds until the light blinks.', { wifi: 1, reset: 0.6 }, { heading: 'Router › Reset', page: 4 }),
  chunk('wifi-setup', 'router', 1, 'During setup, connect to the network named HOME-1234 and open the app.', { wifi: 0.8, setup: 0.6 }, { heading: 'Router › Setup', page: 2 }),
  chunk('battery', 'phone', 0, 'Charge the battery to 80 percent to extend its life.', { battery: 1 }, { page: 9 }),
  chunk('warranty', 'phone', 1, 'Warranty claims for model SKU-4471 must be filed within two years of purchase.', { warranty: 1, battery: 0.1 }, { page: 12 }),
  chunk('no-vector', 'notes', 0, 'Wi-Fi password is written on the fridge.', null),
  chunk('other-model', 'notes', 1, 'Reset the wifi from the admin page.', { wifi: 1, reset: 1 }, { model: 'other' }),
];

export const DOC_NAMES = { router: 'Router manual.pdf', phone: 'Phone guide.docx', notes: 'notes.md' };
