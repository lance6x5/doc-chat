import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initInstallButton } from './install.js';
import App from './App.jsx';
import './styles.css';

// Must run before rendering: the browser can fire beforeinstallprompt right after load.
initInstallButton({ appName: 'Folio', selector: '.header-inner' });

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
