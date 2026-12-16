// Impostazioni › Anno e archivio (redesign 2b-13c, IMP-04…09): anno in corso e sua chiusura, anni archiviati,
// dati sanitari negli archivi. Prende il posto della parte «year» di BackupView. L'anno si cambia dal menu
// dell'anno (IMP-05); alleggerire e anonimizzare sono subito, con «Annulla».
import { useEffect, useState, type JSX } from 'react';
import { Archive, CalendarDays, Database, FileSpreadsheet, HardDrive, ShieldCheck } from 'lucide-react';
import type { ArchivedFiscalYear, AssociationProfile } from '../types';
import type { AppState } from '../utils/storage';
import { formatEuro } from '../utils/finance';
import { exportAccountingToExcel, exportArchivedYearToExcel } from '../utils/export';
import { loadArchivedYearFileFromDrive, saveArchivedYearFileToDrive } from '../services/googleWorkspace';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { SidePanel } from '../ui/SidePanel';
import { StatusBadge } from '../ui/StatusBadge';
import { useToast } from '../ui/Toast';
import { t } from '../i18n';
import { CloseYearPanel } from './CloseYearPanel';
import { RETENTION_OPTIONS, archiveRows, lightenArchive, yearClosingSummary, type ArchiveRow } from './yearArchivePage';

const CARD_CLASS = 'flex flex-col gap-4 rounded-card border border-border bg-surface p-4';

const openInNewTab = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

export interface YearArchiveSectionProps {
  state: AppState;
  googleUserEmail: string | null;
  /** Copia automatica, poi archiviazione (App: handleArchiveFiscalYear). null se l'utente si è fermato. */
  onArchiveFiscalYear(target: number): Promise<ArchivedFiscalYear | null>;
  onUpdateArchivedYear(updated: ArchivedFiscalYear): void;
  /** Anonimizza e dice quante schede ha toccato, con il modo di tornare indietro. */
  onAnonymize(minAgeYears: number): { count: number; undo?: () => void };
  onChangeProfile(label: string, update: (profile: AssociationProfile) => AssociationProfile): void;
  onOpenYearPicker(): void;
  /** Richiesta della ricerca o della guida di aprire «Chiudi l'anno». */
  closeYearRequest: number | null;
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-control bg-surface-muted p-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold">{value}</dd>
      {detail && <dd className="text-sm text-muted-foreground">{detail}</dd>}
    </div>
  );
}

export function YearArchiveSection(props: YearArchiveSectionProps): JSX.Element {
  const { state, googleUserEmail } = props;
  const toast = useToast();
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const year = state.profile.activeYear;
  const summary = yearClosingSummary(state, year + 1);
  const rows = archiveRows(state.archivedYears);
  const retention = state.profile.archiveHealthDataRetentionYears ?? 0;

  useEffect(() => {
    if (props.closeYearRequest !== null) setClosing(true);
  }, [props.closeYearRequest]);

  const closeYear = async (target: number) => {
    setClosing(false);
    setBusy(true);
    try {
      const archived = await props.onArchiveFiscalYear(target);
      if (!archived) return;
      if (!googleUserEmail) {
        toast.show({ message: t('settings.year.close.done', { year: archived.year, target }), tone: 'success' });
        return;
      }
      try {
        const uploaded = await saveArchivedYearFileToDrive(archived, state.profile.name);
        props.onUpdateArchivedYear({
          ...archived,
          driveFileId: uploaded.fileId,
          driveWebViewLink: uploaded.webViewLink,
        });
        toast.show({
          message: t('settings.year.close.done', { year: archived.year, target }),
          tone: 'success',
          action: uploaded.webViewLink
            ? { label: t('settings.drive.openOnDrive'), onSelect: () => openInNewTab(uploaded.webViewLink!) }
            : undefined,
        });
      } catch {
        toast.show({
          message: t('settings.year.close.doneDriveFailed', { year: archived.year, target }),
          tone: 'info',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const exportYear = () =>
    exportAccountingToExcel({
      transactions: state.transactions,
      initialFund: state.initialFund,
      initialFundBank: state.initialFundBank,
      initialFundCash: state.initialFundCash,
      initialFundPaypal: state.profile.initialFundPaypal || 0,
      paymentAccounts: state.profile.paymentAccounts,
      paypalExpenseSourceAccount: state.profile.paypalExpenseSourceAccount,
      customPaymentAccounts: state.profile.customPaymentAccounts,
      fiscalYear: year,
      associationName: state.profile.name,
    });

  const exportArchive = async (row: ArchiveRow) => {
    const arch = row.archive;
    if (!arch.isLightSummaryOnly || !arch.driveFileId) {
      await exportArchivedYearToExcel(arch, state.profile.name);
      return;
    }
    setBusy(true);
    try {
      await exportArchivedYearToExcel(await loadArchivedYearFileFromDrive(arch.driveFileId), state.profile.name);
    } catch {
      toast.show({ message: t('settings.year.exportError', { year: arch.year }), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const saveToDrive = async (arch: ArchivedFiscalYear) => {
    setBusy(true);
    try {
      const uploaded = await saveArchivedYearFileToDrive(arch, state.profile.name);
      props.onUpdateArchivedYear({ ...arch, driveFileId: uploaded.fileId, driveWebViewLink: uploaded.webViewLink });
      toast.show({
        message: t('settings.year.savedToDrive', { year: arch.year }),
        tone: 'success',
        action: uploaded.webViewLink
          ? { label: t('settings.drive.openOnDrive'), onSelect: () => openInNewTab(uploaded.webViewLink!) }
          : undefined,
      });
    } catch {
      toast.show({ message: t('settings.year.saveError', { year: arch.year }), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const lighten = (arch: ArchivedFiscalYear) => {
    props.onUpdateArchivedYear(lightenArchive(arch));
    toast.show({
      message: t('settings.year.lightened', { year: arch.year }),
      tone: 'success',
      undo: () => props.onUpdateArchivedYear(arch),
    });
  };

  const reloadDetails = async (arch: ArchivedFiscalYear) => {
    if (!arch.driveFileId) return;
    setBusy(true);
    try {
      const full = await loadArchivedYearFileFromDrive(arch.driveFileId);
      props.onUpdateArchivedYear({
        ...full,
        id: arch.id,
        driveFileId: arch.driveFileId,
        driveWebViewLink: arch.driveWebViewLink,
        isLightSummaryOnly: false,
      });
      toast.show({ message: t('settings.year.reloaded', { year: arch.year }), tone: 'success' });
    } catch {
      toast.show({ message: t('settings.year.reloadError', { year: arch.year }), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const anonymize = () => {
    const { count, undo } = props.onAnonymize(retention);
    toast.show(
      count > 0
        ? { message: t('settings.year.anonymized', { count }), tone: 'success', undo }
        : { message: t('settings.year.nothingToAnonymize'), tone: 'info' },
    );
  };

  const menuItems = (row: ArchiveRow): MoreMenuItem[] => {
    const arch = row.archive;
    const items: MoreMenuItem[] = [];
    if (!googleUserEmail) return items;
    if (!arch.isLightSummaryOnly) {
      items.push({
        id: 'save',
        domId: `btn-archive-save-${row.year}`,
        label: t(arch.driveFileId ? 'settings.year.updateOnDrive' : 'settings.year.saveToDrive'),
        icon: HardDrive,
        onSelect: () => void saveToDrive(arch),
        disabled: busy,
      });
    }
    if (arch.driveFileId) {
      items.push(
        arch.isLightSummaryOnly
          ? {
              id: 'reload',
              domId: `btn-archive-reload-${row.year}`,
              label: t('settings.year.reloadDetails'),
              icon: Database,
              onSelect: () => void reloadDetails(arch),
              disabled: busy,
            }
          : {
              id: 'lighten',
              domId: `btn-archive-lighten-${row.year}`,
              label: t('settings.year.lighten'),
              icon: Database,
              onSelect: () => lighten(arch),
              disabled: busy,
            },
      );
    }
    return items;
  };

  const retentionLabel = (n: number) =>
    n === 0
      ? t('settings.year.retentionKeep')
      : n === 1
        ? t('settings.year.retentionOneYear')
        : t('settings.year.retentionYears', { count: n });

  return (
    <div className="flex flex-col gap-6" data-testid="year-archive-section">
      <section className={CARD_CLASS} aria-labelledby="year-current-title" data-testid="year-current">
        <h2 id="year-current-title" className="text-lg font-semibold">
          {t('settings.year.currentTitle', { year })}
        </h2>
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label={t('settings.year.transactions')} value={String(summary.transactions)} />
          <Stat
            label={t('settings.year.balance')}
            value={formatEuro(summary.total)}
            detail={t('settings.year.balanceDetail', {
              bank: formatEuro(summary.bank),
              cash: formatEuro(summary.cash),
            })}
          />
          <Stat
            label={t('settings.year.members')}
            value={String(summary.membersRetained)}
            detail={t('settings.year.membersDetail')}
          />
          <Stat
            label={t('settings.year.cards')}
            value={String(summary.cardsExpiring)}
            detail={t('settings.year.cardsDetail', { valid: summary.tessera365Valid })}
          />
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button id="btn-year-close-open" icon={Archive} loading={busy} onClick={() => setClosing(true)}>
            {t('settings.year.closeOpen', { year })}
          </Button>
          <Button id="btn-year-change" variant="secondary" icon={CalendarDays} onClick={props.onOpenYearPicker}>
            {t('settings.year.change')}
          </Button>
          <Button id="btn-year-export" variant="ghost" icon={FileSpreadsheet} onClick={() => void exportYear()}>
            {t('settings.year.export')}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">{t('settings.year.difference')}</p>
      </section>

      <section className={CARD_CLASS} aria-labelledby="year-archives-title" data-testid="year-archives">
        <h2 id="year-archives-title" className="text-lg font-semibold">
          {t('settings.year.archivesTitle', { count: rows.length })}
        </h2>
        <div className="flex flex-col gap-2">
          <div className="sm:max-w-md">
            <Field
              id="select-archive-retention"
              label={t('settings.year.retention')}
              hint={t('settings.year.retentionHint')}
            >
              {(control) => (
                <select
                  {...control}
                  className={CONTROL_CLASS}
                  value={retention}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    props.onChangeProfile('Conservazione dati sanitari negli archivi', (p) => ({
                      ...p,
                      archiveHealthDataRetentionYears: val > 0 ? val : undefined,
                    }));
                    toast.show({ message: t('settings.year.retentionSaved'), tone: 'success' });
                  }}
                >
                  {RETENTION_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {retentionLabel(n)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          {rows.length > 0 && (
            <div>
              <Button id="btn-archive-anonymize" variant="secondary" icon={ShieldCheck} onClick={anonymize}>
                {t('settings.year.anonymize')}
              </Button>
            </div>
          )}
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon={Archive}
            title={t('settings.year.emptyTitle')}
            description={t('settings.year.emptyText', { year })}
          />
        ) : (
          <ul className="flex flex-col divide-y divide-border" data-testid="archive-list">
            {rows.map((row) => {
              const items = menuItems(row);
              return (
                <li
                  key={row.id}
                  className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
                  data-testid={`archive-row-${row.year}`}
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold">{t('settings.year.archiveYear', { year: row.year })}</h3>
                      {row.onDrive && <StatusBadge tone="info">{t('settings.year.onDrive')}</StatusBadge>}
                      {row.light && <StatusBadge tone="neutral">{t('settings.year.light')}</StatusBadge>}
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {t('settings.year.archivedAt', { date: row.archivedAt })}
                    </span>
                    <span className="text-sm">
                      {t('settings.year.money', {
                        final: formatEuro(row.finalBalance),
                        income: formatEuro(row.income),
                        expense: formatEuro(row.expense),
                      })}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {row.transactions === null
                        ? t('settings.year.countsLight', { members: row.members, events: row.events })
                        : t('settings.year.counts', {
                            transactions: row.transactions,
                            members: row.members,
                            events: row.events,
                          })}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      icon={FileSpreadsheet}
                      disabled={busy}
                      aria-label={t('settings.year.exportYearLabel', { year: row.year })}
                      onClick={() => void exportArchive(row)}
                    >
                      {t('settings.year.exportYear')}
                    </Button>
                    {items.length > 0 && (
                      <MoreMenu label={t('settings.year.moreLabel', { year: row.year })} items={items} iconOnly />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <SidePanel open={closing} title={t('settings.year.close.title', { year })} onClose={() => setClosing(false)}>
        {closing && (
          <CloseYearPanel
            state={state}
            googleUserEmail={googleUserEmail}
            onConfirm={(target) => void closeYear(target)}
            onCancel={() => setClosing(false)}
          />
        )}
      </SidePanel>
    </div>
  );
}
