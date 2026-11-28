import FeedbackMenu from './FeedbackMenu.jsx';
import StudioCredit from './StudioCredit.jsx';
import { APP_VERSION } from '../lib/feedback.js';

export default function Footer() {
  return (
    <footer className="app-footer">
      <FeedbackMenu version={APP_VERSION} />
      <p className="small">
        Your documents stay on this device. No uploads, no accounts, no analytics and no visit counter. The only outside requests are model
        downloads (the embedding model, and the on-device chat model if you turn it on) and, only when you choose your own API key, the provider
        you pick.
      </p>
      <p className="app-version small">Folio v{APP_VERSION}</p>
      <StudioCredit />
    </footer>
  );
}
