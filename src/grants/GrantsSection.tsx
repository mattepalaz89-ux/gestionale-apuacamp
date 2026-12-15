// Pagina Associazione › Bandi (redesign 2b-11): riepilogo, filtro per stato, elenco e scheda del bando nel pannello
// laterale con documenti e Drive. Prende il posto di GrantsView.
import { useEffect, useRef, useState, type JSX } from 'react';
import { FolderOpen, Plus } from 'lucide-react';
import type { GrantDocument, GrantItem, GrantStatus } from '../types';
import {
  DRIVE_CATEGORY_FOLDERS,
  DRIVE_ROOT_FOLDER_NAME,
  getOrCreateDriveCategoryFolder,
  uploadFileToDrive,
} from '../services/googleWorkspace';
import { formatCurrency, t, tPlural } from '../i18n';
import { Button } from '../ui/Button';
import { MoreMenu } from '../ui/MoreMenu';
import { SidePanel } from '../ui/SidePanel';
import { useToast } from '../ui/Toast';
import { todayIso } from '../utils/dates';
import { newId } from '../utils/ids';
import { GrantDetail, GrantFormPanel, type GrantNotice } from './GrantForms';
import { GrantsList } from './GrantsList';
import {
  addGrantDocument,
  emptyGrantForm,
  filterGrants,
  grantFormFor,
  grantFromForm,
  grantSummaryFileName,
  grantSummaryText,
  grantTotals,
  grantUploadName,
  newGrantDocument,
  removeGrantDocument,
  restoreGrantDocument,
  type GrantDocForm,
} from './grantsPage';

/** Ultima richiesta dalla ricerca già eseguita: se la pagina si rimonta, non si riapre. */
let lastNewRequest = 0;

export const GRANTS_FOLDER = `${DRIVE_ROOT_FOLDER_NAME} / ${DRIVE_CATEGORY_FOLDERS.bandi_progetti.folderName}`;

export interface GrantsSectionProps {
  grants: GrantItem[];
  googleUserEmail: string | null;
  onAddGrant(grant: Omit<GrantItem, 'id'>): void;
  onUpdateGrant(grant: GrantItem): void;
  onDeleteGrant(id: string): void;
  /** «Annulla» dopo l'eliminazione: rimette il bando al suo posto, con i documenti. */
  onRestoreGrant(grant: GrantItem, index: number): void;
  newGrantRequest?: number | null;
  /** Solo per le prove. */
  now?: Date;
}

type Panel = { kind: 'detail'; id: string } | { kind: 'form'; id: string | null };
/** Avviso nella scheda aperta; per «Togli» ricorda il documento e il suo posto per «Annulla». */
type Notice = GrantNotice & { grantId: string; doc?: GrantDocument; index?: number };

const errorText = (err: unknown) => (err instanceof Error && err.message) || t('grants.toast.driveError');

export function GrantsSection(props: GrantsSectionProps): JSX.Element {
  const { grants, googleUserEmail } = props;
  const toast = useToast();
  const now = props.now ?? new Date();
  const today = todayIso(now);
  const [status, setStatus] = useState<'ALL' | GrantStatus>('ALL');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  // I caricamenti su Drive finiscono dopo: il documento si aggiunge al bando com'è in quel momento.
  const grantsRef = useRef(grants);
  grantsRef.current = grants;
  const latest = (id: string) => grantsRef.current.find((g) => g.id === id);

  const totals = grantTotals(grants);
  const visible = filterGrants(grants, status);
  const current = panel?.id ? (grants.find((g) => g.id === panel.id) ?? null) : null;

  useEffect(() => {
    const seq = props.newGrantRequest;
    if (!seq || seq <= lastNewRequest) return;
    lastNewRequest = seq;
    setPanel({ kind: 'form', id: null });
  }, [props.newGrantRequest]);

  // L'avviso vale solo per la scheda in cui è nato.
  useEffect(() => {
    setNotice((n) => (n && panel?.kind === 'detail' && panel.id === n.grantId ? n : null));
  }, [panel]);

  // Il bando aperto è stato eliminato (anche da un altro dispositivo): la scheda si chiude.
  useEffect(() => {
    if (panel?.id && !current) setPanel(null);
  }, [panel, current]);

  const deleteGrant = (g: GrantItem) => {
    const index = grants.findIndex((x) => x.id === g.id);
    setPanel(null);
    props.onDeleteGrant(g.id);
    toast.show({
      message: t('grants.toast.deleted', { title: g.title }),
      tone: 'success',
      undo: () => props.onRestoreGrant(g, index),
    });
  };

  const addDocument = (g: GrantItem, form: GrantDocForm) => {
    const doc = newGrantDocument(form, today, () => newId('gdoc'));
    props.onUpdateGrant(addGrantDocument(latest(g.id) ?? g, doc));
    toast.show({ message: t('grants.docs.added', { name: doc.name }), tone: 'success' });
  };

  const uploadDocument = async (g: GrantItem, file: File, form: GrantDocForm) => {
    // Senza Google il file resta solo come voce della scheda (come prima).
    if (!googleUserEmail) {
      const doc = newGrantDocument(
        { ...form, name: file.name, notes: form.notes.trim() || t('grants.docs.localNote') },
        today,
        () => newId('gdoc'),
      );
      props.onUpdateGrant(addGrantDocument(latest(g.id) ?? g, doc));
      toast.show({ message: t('grants.docs.added', { name: doc.name }), tone: 'success' });
      return;
    }
    setBusy(true);
    try {
      const uploaded = await uploadFileToDrive({
        name: grantUploadName(g, file.name),
        content: file,
        mimeType: file.type || 'application/octet-stream',
        category: 'bandi_progetti',
      });
      const doc = newGrantDocument(
        { ...form, name: file.name, notes: form.notes.trim() || t('grants.docs.driveNote') },
        today,
        () => newId('gdoc'),
        { id: uploaded.id, url: uploaded.webViewLink },
      );
      const target = latest(g.id);
      if (target) props.onUpdateGrant(addGrantDocument(target, doc));
      // Il link «Apri su Drive» compare sulla riga del documento.
      toast.show({ message: t('grants.docs.uploaded', { name: file.name }), tone: 'success' });
    } catch (err) {
      toast.show({ message: errorText(err), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  // Il pannello è una finestra modale: «Annulla» sta nella scheda, non nel messaggio in basso.
  const removeDocument = (g: GrantItem, doc: GrantDocument) => {
    const base = latest(g.id) ?? g;
    const index = (base.documents || []).findIndex((d) => d.id === doc.id);
    props.onUpdateGrant(removeGrantDocument(base, doc.id));
    setNotice({ kind: 'removed', name: doc.name, grantId: g.id, doc, index });
  };

  const undoRemove = () => {
    const n = notice;
    setNotice(null);
    if (!n?.doc || n.index === undefined) return;
    const cur = latest(n.grantId);
    if (cur) props.onUpdateGrant(restoreGrantDocument(cur, n.doc, n.index));
  };

  const saveSummary = async (g: GrantItem) => {
    if (!googleUserEmail) {
      toast.show({ message: t('grants.toast.needGoogle'), tone: 'danger' });
      return;
    }
    setBusy(true);
    try {
      const { categoryFolder } = await getOrCreateDriveCategoryFolder('bandi_progetti');
      const uploaded = await uploadFileToDrive({
        name: grantSummaryFileName(g),
        content: grantSummaryText(g),
        mimeType: 'text/plain',
        folderId: categoryFolder.id,
      });
      setNotice({ kind: 'summary', url: uploaded.webViewLink || categoryFolder.webViewLink, grantId: g.id });
    } catch (err) {
      toast.show({ message: errorText(err), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const openFolder = async () => {
    if (!googleUserEmail) {
      toast.show({ message: t('grants.toast.needGoogle'), tone: 'danger' });
      return;
    }
    // La finestra si apre subito: dopo l'attesa il browser la bloccherebbe.
    const win = window.open('', '_blank');
    try {
      const { categoryFolder } = await getOrCreateDriveCategoryFolder('bandi_progetti');
      if (win && categoryFolder.webViewLink) win.location.href = categoryFolder.webViewLink;
      else win?.close();
    } catch (err) {
      win?.close();
      toast.show({ message: errorText(err), tone: 'danger' });
    }
  };

  const panelTitle = !panel
    ? ''
    : panel.kind === 'detail'
      ? (current?.title ?? '')
      : current
        ? t('grants.form.editTitle', { title: current.title })
        : t('grants.form.newTitle');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground tabular-nums" data-testid="grants-summary">
          {[
            tPlural('grants.summary.count', totals.count),
            tPlural('grants.summary.active', totals.active),
            t('grants.summary.requested', { amount: formatCurrency(totals.requested) }),
            t('grants.summary.approved', { amount: formatCurrency(totals.approved) }),
            tPlural('grants.summary.documents', totals.documents),
          ].join(' · ')}
        </p>
        <div data-testid="grants-header" className="flex flex-wrap items-center gap-2">
          <Button id="btn-grants-new" icon={Plus} onClick={() => setPanel({ kind: 'form', id: null })}>
            {t('grants.header.new')}
          </Button>
          <MoreMenu
            items={[
              {
                id: 'folder',
                domId: 'btn-grants-open-folder',
                label: t('grants.more.folder'),
                icon: FolderOpen,
                disabled: !googleUserEmail,
                onSelect: () => void openFolder(),
              },
            ]}
          />
        </div>
      </div>

      <GrantsList
        grants={visible}
        allCount={grants.length}
        status={status}
        onStatus={setStatus}
        now={now}
        onOpen={(g) => setPanel({ kind: 'detail', id: g.id })}
      />

      <SidePanel open={panel !== null} title={panelTitle} onClose={() => setPanel(null)}>
        {panel?.kind === 'detail' && current && (
          <GrantDetail
            key={current.id}
            grant={current}
            now={now}
            busy={busy}
            folder={GRANTS_FOLDER}
            notice={notice && notice.grantId === current.id ? notice : null}
            h={{
              onEdit: () => setPanel({ kind: 'form', id: current.id }),
              onSaveSummary: () => void saveSummary(current),
              onDelete: () => deleteGrant(current),
              onAddDocument: (form) => addDocument(current, form),
              onUploadDocument: (file, form) => void uploadDocument(current, file, form),
              onRemoveDocument: (doc) => removeDocument(current, doc),
              onUndoRemove: undoRemove,
            }}
          />
        )}
        {panel?.kind === 'form' && (
          <GrantFormPanel
            key={panel.id ?? 'new'}
            initial={current ? grantFormFor(current) : emptyGrantForm(now)}
            onSubmit={(form) => {
              if (current) {
                props.onUpdateGrant(grantFromForm(form, latest(current.id) ?? current));
                setPanel({ kind: 'detail', id: current.id });
              } else {
                props.onAddGrant(grantFromForm(form));
                setPanel(null);
              }
              toast.show({
                message: t(current ? 'grants.toast.saved' : 'grants.toast.added', { title: form.title.trim() }),
                tone: 'success',
              });
            }}
            onCancel={() => (current ? setPanel({ kind: 'detail', id: current.id }) : setPanel(null))}
          />
        )}
      </SidePanel>
    </div>
  );
}
