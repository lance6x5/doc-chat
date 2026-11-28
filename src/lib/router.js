/**
 * Hash routes (refresh-safe on GitHub Pages):
 *   #/            ask (home: search + answers + pipeline, landing + FAQ)
 *   #/library     collections and documents (add, delete, re-index)
 *   #/settings    models, answers (BYOK keys), your data
 *   #/about       how it works, models and privacy
 */
const SIMPLE = new Set(['library', 'settings', 'about']);

export function parseHash(hash = '') {
  const path = String(hash).replace(/^#/, '').replace(/^\/+/, '').replace(/\/+$/, '');
  const [head = ''] = path.split('/');
  if (head === '') return { name: 'home' };
  if (SIMPLE.has(head) && !path.includes('/')) return { name: head };
  // In-page anchors on the home page (e.g. #faq) are not routes.
  if (!path.includes('/') && /^[a-z-]+$/.test(head)) return { name: 'home', anchor: head };
  return { name: 'notfound' };
}

export function href(name) {
  if (!name || name === 'home') return '#/';
  return `#/${name}`;
}

export function navigate(name) {
  window.location.hash = href(name);
}
