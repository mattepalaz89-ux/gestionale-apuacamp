// Galleria dei componenti comuni, usata SOLO dai test e2e (e2e/ui-components.spec.ts).
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Archive, Download, Trash2 } from 'lucide-react';
import '../../src/index.css';
import { Button } from '../../src/ui/Button';
import { SidePanel } from '../../src/ui/SidePanel';
import { ConfirmDialog } from '../../src/ui/ConfirmDialog';
import { MoreMenu } from '../../src/ui/MoreMenu';
import { ToastProvider, useToast } from '../../src/ui/Toast';
import { FunctionSearch } from '../../src/navigation/FunctionSearch';
import { PageHeader } from '../../src/navigation/PageHeader';
import { GuidePanel } from '../../src/navigation/GuidePanel';

function ToastDemo() {
  const toast = useToast();
  const [undone, setUndone] = useState('nessuno');
  return (
    <section data-testid="toast" className="flex flex-col items-start gap-2">
      <div className="flex gap-2">
        <Button
          variant="secondary"
          onClick={() => toast.show({ message: 'Incasso registrato', undo: () => setUndone('incasso'), durationMs: 1500 })}
        >
          Registra incasso
        </Button>
        <Button
          variant="secondary"
          onClick={() => toast.show({ message: 'Spesa registrata', undo: () => setUndone('spesa'), durationMs: 1500 })}
        >
          Registra spesa
        </Button>
      </div>
      <p>annullati: {undone}</p>
    </section>
  );
}

function SearchDemo() {
  const [picked, setPicked] = useState('nessuna');
  return (
    <section data-testid="search" className="flex flex-col gap-2">
      <FunctionSearch
        shortcut
        onSelect={(r) => setPicked(r.actionId ? `${r.sectionId}/${r.actionId}` : r.sectionId)}
        onOpenSettings={() => setPicked('impostazioni')}
      />
      <p>scelta: {picked}</p>
    </section>
  );
}

function HeaderDemo() {
  const [guideOpen, setGuideOpen] = useState(false);
  const [manual, setManual] = useState(0);
  return (
    <section data-testid="header" className="flex flex-col gap-2">
      <PageHeader sectionId="cassa" onOpenGuide={() => setGuideOpen(true)}>
        <Button variant="secondary">Anno 2026</Button>
      </PageHeader>
      <GuidePanel
        open={guideOpen}
        sectionId="cassa"
        onRunIntent={() => {}}
        onClose={() => setGuideOpen(false)}
        onOpenFullManual={() => setManual((n) => n + 1)}
      />
      <p>manuale: {manual}</p>
    </section>
  );
}

function Gallery() {
  const [panelOpen, setPanelOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelled, setCancelled] = useState(0);
  const [confirmed, setConfirmed] = useState(0);
  const [choice, setChoice] = useState('nessuna');

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 p-6">
      <h1 className="text-2xl font-semibold">Galleria componenti</h1>

      <section data-testid="buttons" className="flex flex-wrap gap-2">
        <Button>Salva movimento</Button>
        <Button variant="secondary">Annulla modifica</Button>
        <Button variant="ghost">Mostra dettagli</Button>
        <Button variant="danger">Elimina socio</Button>
      </section>

      <section data-testid="panel">
        <Button variant="secondary" onClick={() => setPanelOpen(true)}>
          Apri pannello
        </Button>
        <SidePanel open={panelOpen} title="Guida della pagina" onClose={() => setPanelOpen(false)}>
          <p>Qui c'è la guida della pagina.</p>
        </SidePanel>
      </section>

      <section data-testid="confirm" className="flex flex-col items-start gap-2">
        <Button variant="danger" onClick={() => setConfirmOpen(true)}>
          Elimina movimento
        </Button>
        <p>annullato: {cancelled}</p>
        <p>confermato: {confirmed}</p>
        <ConfirmDialog
          open={confirmOpen}
          title="Eliminare il movimento?"
          description="Il movimento sparisce da Cassa e da Andamento."
          confirmLabel="Elimina movimento"
          tone="danger"
          onCancel={() => {
            setConfirmOpen(false);
            setCancelled((n) => n + 1);
          }}
          onConfirm={() => {
            setConfirmOpen(false);
            setConfirmed((n) => n + 1);
          }}
        />
      </section>

      <section data-testid="more" className="flex flex-col items-start gap-2">
        <MoreMenu
          items={[
            { id: 'esporta', label: 'Esporta', icon: Download, onSelect: () => setChoice('esporta') },
            { id: 'archivia', label: 'Archivia', icon: Archive, onSelect: () => setChoice('archivia'), disabled: true },
            { id: 'elimina', label: 'Elimina', icon: Trash2, onSelect: () => setChoice('elimina'), tone: 'danger' },
          ]}
        />
        <p>scelta: {choice}</p>
      </section>

      <ToastDemo />

      <SearchDemo />

      <HeaderDemo />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <Gallery />
    </ToastProvider>
  </StrictMode>,
);
