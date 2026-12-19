// Pacchetto E-2: pagina Soldi › Buoni regalo — elenco, nuovo buono (incasso + ricevuta), scheda con usi e immagine.
import { useEffect, useMemo, useState, type JSX } from 'react';
import { Image, Plus } from 'lucide-react';
import type { AssociationProfile, GiftVoucher, GiftVoucherUse, Member } from '../types';
import { formatCurrency, t } from '../i18n';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { MoreMenu } from '../ui/MoreMenu';
import { SidePanel } from '../ui/SidePanel';
import { useToast } from '../ui/Toast';
import { todayIso } from '../utils/dates';
import { filterVouchers, voucherRemaining, type RemovedVoucherUse, type VoucherFilters } from './giftVouchers';
import { newVoucherForm, type VoucherFormValues, type VoucherUseFormValues } from './voucherForms';
import { GiftVoucherList, VouchersSummary } from './GiftVoucherList';
import { CancelVoucherForm, LinkVoucherForm, NewGiftVoucherForm, UseVoucherForm } from './GiftVoucherForms';
import { GiftVoucherPanelBody, giftVoucherActions } from './GiftVoucherPanel';
import { GiftVoucherDesigner } from './GiftVoucherDesigner';
import { exportVoucherPdf, exportVoucherPng } from './voucherImage';
import { readAmount } from '../events/reportForms';

/** Ultime richieste eseguite (dalla ricerca o dalla guida): se la pagina si rimonta, non si riaprono. */
let lastNewRequest = 0;
let lastDesignerRequest = 0;
let lastQueryRequest = 0;

const NO_FILTERS: VoucherFilters = { status: 'all', query: '' };
const STATUSES: VoucherFilters['status'][] = ['all', 'attivo', 'in_sospeso', 'usato', 'scaduto', 'annullato'];

export interface GiftVoucherCreated {
  voucher: GiftVoucher;
  transactionId: string;
}

export interface GiftVouchersSectionProps {
  vouchers: GiftVoucher[];
  members: Member[];
  profile: AssociationProfile;
  /** Buono + entrata in Cassa; poi l'App apre la ricevuta per chi paga. null se non salvato. */
  onCreate(values: VoucherFormValues): GiftVoucherCreated | null;
  /** «Annulla» dopo la registrazione: toglie buono ed entrata. */
  onRemoveCreated(voucherId: string, transactionId: string): void;
  /** Uso a mano: id dell'uso registrato, null se il buono non lo permette più. */
  onAddUse(voucherId: string, use: Omit<GiftVoucherUse, 'id'>): string | null;
  onReleaseUses(useIds: string[]): RemovedVoucherUse[];
  onRestoreUses(removed: RemovedVoucherUse[]): void;
  /** Salva solo i campi indicati; restituisce quelli di prima (per «Annulla»), null se non salvato. */
  onUpdateVoucher(id: string, patch: Partial<GiftVoucher>): Partial<GiftVoucher> | null;
  onChangeProfile(label: string, update: (profile: AssociationProfile) => AssociationProfile): void;
  newVoucherRequest?: number | null;
  designerRequest?: number | null;
  /** «Vedi i buoni regalo» dalla scheda del socio: cerca il nome. */
  queryRequest?: { query: string; seq: number } | null;
}

export function GiftVouchersSection(props: GiftVouchersSectionProps): JSX.Element {
  const { vouchers, members, profile } = props;
  const toast = useToast();
  const today = todayIso();
  const [filters, setFilters] = useState<VoucherFilters>(NO_FILTERS);
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [isDesignerOpen, setIsDesignerOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [subPanel, setSubPanel] = useState<'use' | 'link' | 'cancel' | null>(null);

  useEffect(() => {
    const seq = props.newVoucherRequest;
    if (!seq || seq <= lastNewRequest) return;
    lastNewRequest = seq;
    setIsNewOpen(true);
  }, [props.newVoucherRequest]);

  useEffect(() => {
    const seq = props.designerRequest;
    if (!seq || seq <= lastDesignerRequest) return;
    lastDesignerRequest = seq;
    setIsDesignerOpen(true);
  }, [props.designerRequest]);

  useEffect(() => {
    const req = props.queryRequest;
    if (!req || req.seq <= lastQueryRequest) return;
    lastQueryRequest = req.seq;
    setFilters({ status: 'all', query: req.query });
  }, [props.queryRequest]);

  const sorted = useMemo(
    () =>
      [...vouchers].sort((a, b) =>
        a.issueDate === b.issueDate ? b.progressive - a.progressive : a.issueDate < b.issueDate ? 1 : -1,
      ),
    [vouchers],
  );
  const rows = useMemo(() => filterVouchers(sorted, filters, today), [sorted, filters, today]);
  const open = openId ? (vouchers.find((v) => v.id === openId) ?? null) : null;

  const closeVoucher = () => {
    setOpenId(null);
    setSubPanel(null);
  };

  const handleCreate = (values: VoucherFormValues) => {
    const created = props.onCreate(values);
    if (!created) return;
    setIsNewOpen(false);
    toast.show({
      message: t('vouchers.form.created', {
        code: created.voucher.code,
        amount: formatCurrency(created.voucher.amount),
      }),
      tone: 'success',
      undo: () => props.onRemoveCreated(created.voucher.id, created.transactionId),
    });
  };

  const handleUse = (values: VoucherUseFormValues) => {
    if (!open) return;
    const amount = Math.round(readAmount(values.amount) * 100) / 100;
    const useId = props.onAddUse(open.id, { date: values.date, amount, description: values.description.trim() });
    if (!useId) {
      toast.show({ message: t('vouchers.useForm.refused'), tone: 'danger' });
      return;
    }
    setSubPanel(null);
    toast.show({
      message: t('vouchers.useForm.done', { amount: formatCurrency(amount), code: open.code }),
      tone: 'success',
      undo: () => props.onReleaseUses([useId]),
    });
  };

  const handleRemoveUse = (use: GiftVoucherUse) => {
    if (!open) return;
    const removed = props.onReleaseUses([use.id]);
    if (removed.length === 0) return;
    toast.show({
      message: t('vouchers.useForm.removed', { amount: formatCurrency(use.amount), code: open.code }),
      tone: 'success',
      undo: () => props.onRestoreUses(removed),
    });
  };

  const handleLink = (memberId: string) => {
    if (!open) return;
    const member = members.find((m) => m.id === memberId);
    if (!member) return;
    const before = props.onUpdateVoucher(open.id, {
      beneficiaryMemberId: member.id,
      beneficiaryName: member.childName,
    });
    if (!before) return;
    setSubPanel(null);
    toast.show({
      message: t('vouchers.linkForm.done', { code: open.code, name: member.childName }),
      tone: 'success',
      undo: () => props.onUpdateVoucher(open.id, before),
    });
  };

  const handleCancel = (reason: string) => {
    if (!open) return;
    const before = props.onUpdateVoucher(open.id, { status: 'annullato', cancelReason: reason, cancelledAt: today });
    if (!before) return;
    setSubPanel(null);
    toast.show({
      message: t('vouchers.cancelForm.done', { code: open.code }),
      tone: 'success',
      undo: () => props.onUpdateVoucher(open.id, before),
    });
  };

  const actions = open
    ? giftVoucherActions(open, today, {
        onUse: () => setSubPanel('use'),
        onLink: () => setSubPanel('link'),
        onCancel: () => setSubPanel('cancel'),
        onDownloadPng: () => void exportVoucherPng(open, profile),
        onDownloadPdf: () => void exportVoucherPdf(open, profile),
      })
    : [];

  const subTitle =
    subPanel === 'use'
      ? t('vouchers.useForm.title')
      : subPanel === 'link'
        ? t('vouchers.linkForm.title')
        : t('vouchers.cancelForm.title', { code: open?.code ?? '' });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <VouchersSummary vouchers={vouchers} today={today} />
        <div data-testid="vouchers-header" className="flex flex-wrap items-center gap-2">
          <Button id="btn-vouchers-new" icon={Plus} onClick={() => setIsNewOpen(true)}>
            {t('vouchers.header.new')}
          </Button>
          <MoreMenu
            items={[
              {
                id: 'design',
                domId: 'btn-vouchers-design',
                label: t('vouchers.header.design'),
                icon: Image,
                onSelect: () => setIsDesignerOpen(true),
              },
            ]}
          />
        </div>
      </div>

      <section data-testid="vouchers-registry" className="rounded-card border border-border bg-surface">
        {vouchers.length > 0 && (
          <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-2">
            <Field id="select-vouchers-status" label={t('vouchers.filters.status')}>
              {(c) => (
                <select
                  {...c}
                  className={CONTROL_CLASS}
                  value={filters.status}
                  onChange={(e) => setFilters({ ...filters, status: e.target.value as VoucherFilters['status'] })}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t(`vouchers.status.${s}`)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field id="input-vouchers-search" label={t('vouchers.filters.search')}>
              {(c) => (
                <input
                  {...c}
                  type="search"
                  className={CONTROL_CLASS}
                  placeholder={t('vouchers.filters.searchPlaceholder')}
                  value={filters.query}
                  onChange={(e) => setFilters({ ...filters, query: e.target.value })}
                />
              )}
            </Field>
          </div>
        )}
        <GiftVoucherList
          rows={rows}
          total={vouchers.length}
          today={today}
          onOpen={(v) => {
            setOpenId(v.id);
            setSubPanel(null);
          }}
          onClearFilters={() => setFilters(NO_FILTERS)}
          onNew={() => setIsNewOpen(true)}
        />
      </section>

      <SidePanel open={isNewOpen} title={t('vouchers.form.title')} onClose={() => setIsNewOpen(false)}>
        {isNewOpen && (
          <NewGiftVoucherForm
            members={members}
            initial={newVoucherForm(today)}
            onSubmit={handleCreate}
            onCancel={() => setIsNewOpen(false)}
          />
        )}
      </SidePanel>

      {/* Scheda e moduli del buono nello stesso pannello: il messaggio con «Annulla» resta premibile. */}
      <SidePanel
        open={open !== null}
        title={subPanel ? subTitle : t('vouchers.panel.title', { code: open?.code ?? '' })}
        onClose={subPanel ? () => setSubPanel(null) : closeVoucher}
      >
        {open && subPanel === null && (
          <div className="flex flex-col gap-6">
            <GiftVoucherPanelBody voucher={open} today={today} onRemoveUse={handleRemoveUse} />
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              {actions.map((a) => (
                <Button key={a.id} id={a.domId} variant={a.variant} icon={a.icon} onClick={a.onSelect}>
                  {a.label}
                </Button>
              ))}
            </div>
          </div>
        )}
        {open && subPanel === 'use' && (
          <UseVoucherForm
            key={`use-${open.id}`}
            remaining={voucherRemaining(open)}
            today={today}
            onSubmit={handleUse}
            onCancel={() => setSubPanel(null)}
          />
        )}
        {open && subPanel === 'link' && (
          <LinkVoucherForm
            key={`link-${open.id}`}
            members={members}
            onSubmit={handleLink}
            onCancel={() => setSubPanel(null)}
          />
        )}
        {open && subPanel === 'cancel' && (
          <CancelVoucherForm key={`cancel-${open.id}`} onSubmit={handleCancel} onCancel={() => setSubPanel(null)} />
        )}
      </SidePanel>

      <SidePanel open={isDesignerOpen} title={t('vouchers.designer.title')} onClose={() => setIsDesignerOpen(false)}>
        {isDesignerOpen && (
          <GiftVoucherDesigner
            profile={profile}
            sample={open ?? sorted[0] ?? null}
            onChangeProfile={props.onChangeProfile}
            onClose={() => setIsDesignerOpen(false)}
          />
        )}
      </SidePanel>
    </div>
  );
}
