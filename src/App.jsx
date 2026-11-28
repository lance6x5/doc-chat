import { useCallback, useEffect, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import HomePage from './components/HomePage.jsx';
import LibraryPage from './components/LibraryPage.jsx';
import SettingsPage from './components/SettingsPage.jsx';
import AboutPage from './components/AboutPage.jsx';
import { useHash, useToast, useEmbedder, useLlm, useLibrary, useIngest, useWebGpu } from './hooks.js';
import { parseHash, href } from './lib/router.js';
import { loadSettings, saveSettings, migrateSettings } from './lib/settings.js';
import { createKeyStore } from './lib/keyStore.js';

export default function App() {
  const hash = useHash();
  const route = parseHash(hash);
  const [settings, setSettings] = useState(loadSettings);
  const keyStoreRef = useRef(null);
  if (!keyStoreRef.current) keyStoreRef.current = createKeyStore();
  const [, setKeyVersion] = useState(0);
  const [toast, notify] = useToast();
  const titleRef = useRef(null);
  const firstRender = useRef(true);

  const updateSettings = useCallback((patch) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const gpu = useWebGpu();
  const embedder = useEmbedder(settings);
  const llm = useLlm(gpu);
  const library = useLibrary();
  const ingest = useIngest({ embedder, settings, onChange: library.refresh, notify });

  // Move focus to the new page's heading on navigation (not on first load).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (route.anchor) {
      document.getElementById(route.anchor)?.scrollIntoView();
      return;
    }
    window.scrollTo(0, 0);
    requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
  }, [route.name, route.anchor]);

  // Warn before closing the tab while documents are still being processed.
  useEffect(() => {
    if (!ingest.busy) return undefined;
    const onBefore = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBefore);
    return () => window.removeEventListener('beforeunload', onBefore);
  }, [ingest.busy]);

  const ctx = { titleRef, notify, settings, onSettingsChange: updateSettings, embedder, llm, gpu, library, ingest, keyStore: keyStoreRef.current };
  let page;
  switch (route.name) {
    case 'home':
      page = <HomePage {...ctx} />;
      break;
    case 'library':
      page = <LibraryPage {...ctx} />;
      break;
    case 'settings':
      page = (
        <SettingsPage
          {...ctx}
          onKeyChange={() => setKeyVersion((v) => v + 1)}
          onReset={() => {
            setSettings(migrateSettings(null));
            setKeyVersion((v) => v + 1);
            library.refresh();
          }}
        />
      );
      break;
    case 'about':
      page = <AboutPage {...ctx} />;
      break;
    default:
      page = (
        <section>
          <h1 id="page-title" ref={titleRef} tabIndex={-1}>
            Page not found
          </h1>
          <p>
            <a href={href('home')}>Go to Folio</a>
          </p>
        </section>
      );
  }

  return (
    <>
      <button type="button" className="skip-link" onClick={() => document.getElementById('main')?.focus()}>
        Skip to content
      </button>
      <Header route={route} />
      <main id="main" tabIndex={-1}>
        {page}
      </main>
      <Footer />
      <div className="toast" role="status" aria-live="polite">
        {toast}
      </div>
    </>
  );
}
