import { href } from '../lib/router.js';

const NAV = [
  ['home', 'Ask'],
  ['library', 'Library'],
  ['settings', 'Settings'],
  ['about', 'About & models'],
];

export default function Header({ route }) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <a className="brand" href={href('home')} aria-label="Folio home">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Folio" width="128" height="37" />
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
