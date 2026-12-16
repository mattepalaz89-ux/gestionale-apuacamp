// Pagina Attività › Gadget e ordini (redesign 2b-12): riepilogo, catalogo, ordini con ricerca e filtro, nuovo ordine
// nel pannello laterale, importazione da Excel. Prende il posto di GadgetsView.
import { useEffect, useRef, useState, type ChangeEvent, type JSX } from 'react';
import { FileSpreadsheet, PackagePlus, Plus, Upload } from 'lucide-react';
import type { AssociationProfile, GadgetItem, GadgetOrder, Member } from '../types';
import { Button } from '../ui/Button';
import { MoreMenu } from '../ui/MoreMenu';
import { SidePanel } from '../ui/SidePanel';
import { useToast } from '../ui/Toast';
import { formatCurrency, t, tPlural } from '../i18n';
import { downloadEmptyExcelTemplate, readUploadedSpreadsheetRows } from '../utils/csvExcelImporter';
import { todayIso } from '../utils/dates';
import { newId } from '../utils/ids';
import { GadgetItemPanel } from './GadgetItemPanel';
import { GadgetCatalog } from './GadgetCatalog';
import { GadgetOrderForm } from './GadgetOrderForm';
import { GadgetOrdersList } from './GadgetOrdersList';
import {
  emptyOrderForm,
  filterOrders,
  markEmailSent,
  orderEmailLink,
  orderFromForm,
  ordersFromRows,
  orderTotals,
  toggleOrder,
  type OrderFilter,
} from './gadgetsPage';

/** Ultima richiesta dalla ricerca già eseguita: se la pagina si rimonta, non si riapre. */
let lastNewOrderRequest = 0;

export interface GadgetsSectionProps {
  gadgets: GadgetItem[];
  gadgetOrders: GadgetOrder[];
  members: Member[];
  profile: AssociationProfile;
  onAddGadgetItem(item: Omit<GadgetItem, 'id'>): void;
  onUpdateGadgetItem(item: GadgetItem): void;
  /** Elimina subito; il messaggio con «Annulla» lo mostra l'app. */
  onDeleteGadgetItem(id: string): void;
  onAddGadgetOrder(order: Omit<GadgetOrder, 'id'>, registerInCashFlow: boolean): void;
  /** Cambia un ordine partendo da com'è adesso (due persone sullo stesso account). */
  onChangeGadgetOrder(id: string, update: (order: GadgetOrder) => GadgetOrder): void;
  /** Elimina subito; il messaggio con «Annulla» (che ricollega movimenti e ricevute) lo mostra l'app. */
  onDeleteGadgetOrder(id: string): void;
  onImportGadgetOrders(orders: GadgetOrder[]): void;
  onOpenReceiptModalForGadget?(order: GadgetOrder, member?: Member): void;
  newOrderRequest?: number | null;
  /** Solo per le prove. */
  now?: Date;
}

export function GadgetsSection(props: GadgetsSectionProps): JSX.Element {
  const { gadgets, gadgetOrders, members, profile } = props;
  const toast = useToast();
  const now = props.now ?? new Date();
  const today = todayIso(now);
  const [filter, setFilter] = useState<OrderFilter>('ALL');
  const [query, setQuery] = useState('');
  const [orderOpen, setOrderOpen] = useState(false);
  // 'new' = nuovo articolo, un articolo = modifica, null = chiuso (pacchetto D-1).
  const [catalogTarget, setCatalogTarget] = useState<GadgetItem | 'new' | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const totals = orderTotals(gadgetOrders);
  const visible = filterOrders(gadgetOrders, filter, query);
  const counts = {
    ALL: totals.count,
    EMAIL_PENDING: totals.emailPending,
    UNPAID: totals.unpaid,
    UNDELIVERED: totals.toDeliver,
  };

  useEffect(() => {
    const seq = props.newOrderRequest;
    if (!seq || seq <= lastNewOrderRequest) return;
    lastNewOrderRequest = seq;
    setOrderOpen(true);
  }, [props.newOrderRequest]);

  const memberOf = (o: GadgetOrder) =>
    (o.memberId && members.find((m) => m.id === o.memberId)) ||
    members.find((m) => m.childName.trim().toLowerCase() === o.childName.trim().toLowerCase());

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rows = await readUploadedSpreadsheetRows(file);
      const orders = ordersFromRows(rows, gadgets, profile.activeYear, () => newId('go-imp'), today);
      if (orders.length === 0) {
        toast.show({ message: t('gadgets.toast.importEmpty'), tone: 'danger' });
        return;
      }
      props.onImportGadgetOrders(orders);
      toast.show({ message: tPlural('gadgets.toast.imported', orders.length), tone: 'success' });
    } catch (err) {
      console.error(err);
      toast.show({ message: t('gadgets.toast.importError'), tone: 'danger' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground tabular-nums" data-testid="gadgets-summary">
          {[
            tPlural('gadgets.summary.orders', totals.count),
            tPlural('gadgets.summary.toDeliver', totals.toDeliver),
            `${t('gadgets.summary.collected', { amount: formatCurrency(totals.collected) })}, ${t(
              'gadgets.summary.pending',
              { amount: formatCurrency(totals.pending) },
            )}`,
            tPlural('gadgets.summary.emails', totals.emailPending),
          ].join(' · ')}
        </p>
        <div data-testid="gadgets-header" className="flex flex-wrap items-center gap-2">
          <Button id="btn-gadgets-new-order" icon={Plus} onClick={() => setOrderOpen(true)}>
            {t('gadgets.header.newOrder')}
          </Button>
          <MoreMenu
            items={[
              {
                id: 'item',
                domId: 'btn-gadgets-new-item',
                label: t('gadgets.more.newItem'),
                icon: PackagePlus,
                onSelect: () => setCatalogTarget('new'),
              },
              {
                id: 'template',
                domId: 'btn-gadgets-template',
                label: t('gadgets.more.template'),
                icon: FileSpreadsheet,
                onSelect: () => void downloadEmptyExcelTemplate('gadget', profile.name, profile.activeYear),
              },
              {
                id: 'import',
                domId: 'btn-gadgets-import',
                label: t('gadgets.more.import'),
                icon: Upload,
                onSelect: () => fileRef.current?.click(),
              },
            ]}
          />
        </div>
      </div>

      <GadgetCatalog items={gadgets} onEdit={(g) => setCatalogTarget(g)} />

      <GadgetOrdersList
        orders={visible}
        allCount={totals.count}
        counts={counts}
        filter={filter}
        onFilter={setFilter}
        query={query}
        onQuery={setQuery}
        emailLink={(o) => orderEmailLink(o, profile)}
        h={{
          onToggle: (o, key) =>
            props.onChangeGadgetOrder(o.id, (cur) => toggleOrder(cur, key, new Date().toISOString())),
          onReceipt: props.onOpenReceiptModalForGadget
            ? (o) => props.onOpenReceiptModalForGadget?.(o, memberOf(o))
            : undefined,
          onEmail: (o) => props.onChangeGadgetOrder(o.id, (cur) => markEmailSent(cur, new Date().toISOString())),
          onDelete: (o) => props.onDeleteGadgetOrder(o.id),
        }}
      />

      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        data-testid="gadgets-file-input"
        onChange={(e) => void onFile(e)}
      />

      <SidePanel open={orderOpen} title={t('gadgets.order.title')} onClose={() => setOrderOpen(false)}>
        {orderOpen && (
          <GadgetOrderForm
            initial={emptyOrderForm(gadgets, today)}
            gadgets={gadgets}
            members={members}
            onCancel={() => setOrderOpen(false)}
            onSubmit={(form) => {
              const { order, registerInCash } = orderFromForm(form, gadgets, today);
              props.onAddGadgetOrder(order, registerInCash);
              setOrderOpen(false);
              const cash = registerInCash && order.totalPrice > 0;
              toast.show({
                message: t(cash ? 'gadgets.toast.addedCash' : 'gadgets.toast.added', { child: order.childName }),
                tone: 'success',
              });
            }}
          />
        )}
      </SidePanel>

      <GadgetItemPanel
        target={catalogTarget}
        onAdd={(item) => {
          props.onAddGadgetItem(item);
          setCatalogTarget(null);
          toast.show({ message: t('gadgets.item.added', { name: item.name }), tone: 'success' });
        }}
        onUpdate={(item) => {
          props.onUpdateGadgetItem(item);
          setCatalogTarget(null);
          toast.show({ message: t('gadgets.item.saved', { name: item.name }), tone: 'success' });
        }}
        onDelete={(item) => {
          setCatalogTarget(null);
          props.onDeleteGadgetItem(item.id);
        }}
        onClose={() => setCatalogTarget(null)}
      />
    </div>
  );
}
