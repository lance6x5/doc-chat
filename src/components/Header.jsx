import { href } from '../lib/router.js';

const NAV = [
  ['home', 'Ask'],
  ['library', 'Library'],
  ['settings', 'Settings'],
  ['about', 'About & models'],
];

/** The Folio mark: a paperback in three bands (orange, cream title band, teal). */
export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 22 34" aria-hidden="true" focusable="false">
      <rect className="bm-top" x="0" y="0" width="22" height="10" rx="1.5" />
      <rect className="bm-mid" x="0" y="9" width="22" height="16" />
      <rect className="bm-bot" x="0" y="24" width="22" height="10" rx="1.5" />
      <path className="bm-line" d="M5 15.5h12M5 19h8" />
    </svg>
  );
}

export default function Header({ route }) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <a className="brand" href={href('home')} aria-label="Folio home">
          <BrandMark />
          <span className="brand-name" aria-hidden="true">
            Folio
          </span>
        </a>
        <nav aria-label="Main">
          <ul className="nav">
            {NAV.map(([name, label]) => (
              <li key={name}>
                <a href={href(name)} aria-current={route.name === name ? 'page' : undefined}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
