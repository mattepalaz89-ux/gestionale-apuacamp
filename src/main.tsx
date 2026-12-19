import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ToastProvider } from './ui/Toast';
import { PageErrorBoundary } from './system/PageErrorBoundary';
import './index.css';

// Pacchetto E-1: se qualcosa fuori dalle pagine non si apre (es. la finestra delle ricevute), un messaggio
// con «Ricarica la pagina» al posto dello schermo bianco.
createRoot(document.getElementById('root')!).render(
  <PageErrorBoundary fullPage onReload={() => window.location.reload()}>
    <ToastProvider>
      <App />
    </ToastProvider>
  </PageErrorBoundary>,
);
