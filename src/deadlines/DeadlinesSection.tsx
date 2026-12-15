// Pagina Associazione › Scadenze (redesign 2b-8): tutte le scadenze in un'unica lista (spec §6.1),
// con «Nuova scadenza», filtri, azioni sulla riga e linea del tempo. Prende il posto di CriticalDeadlinesWidget.
import { useEffect, useMemo, useState, type JSX } from 'react';
import { Bell, CalendarRange, Eye, Plus } from 'lucide-react';
import type { AssemblyMeeting, AssociationProfile, AssociationRole, CriticalDeadlineItem, GrantItem } from '../types';
import { t, tPlural } from '../i18n';
import { Button } from '../ui/Button';
import { CONTROL_CLASS } from '../ui/Field';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { SidePanel } from '../ui/SidePanel';
import { useToast } from '../ui/Toast';
import { buildCriticalYearDeadlines } from '../utils/criticalDeadlines';
import { formatIsoToDisplay, todayIso } from '../utils/dates';
import { newId } from '../utils/ids';
import { DEADLINES_PAGE_SIZE, DeadlinesList, type DeadlineRowHandlers } from './DeadlinesList';
import { DeadlineFormPanel, DeadlinesTimeline, PostponeDeadlineForm, ResolveDeadlineForm } from './DeadlineForms';
import {
  DEADLINE_CATEGORY_IDS,
  deadlineCounts,
  deadlineFormFor,
  deleteCustomDeadline,
  filterDeadlines,
  hiddenDeadlinesCount,
  hideProposedDeadline,
  postponeDeadline,
  referenceDateFor,
  resolveDeadline,
  restoreCustomDeadline,
  restoreHiddenDeadlines,
  saveDeadlineForm,
  toggleDeadlineDone,
  unhideProposedDeadline,
  type DeadlineFilters,
  type DeadlineForm,
  type DeadlineTarget,
  type SimulationPreset,
} from './deadlinesPage';

/** Ultima richiesta «Nuova scadenza» eseguita: se la pagina si rimonta, non si riapre. */
let lastDeadlinesRequest = 0;

type ProfileUpdater = (p: AssociationProfile) => AssociationProfile;

export interface DeadlinesSectionProps {
  profile: AssociationProfile;
  assemblies: AssemblyMeeting[];
  grants: GrantItem[];
  roles: AssociationRole[];
  /** Modifica il profilo partendo da quello più recente (serve all'«Annulla»). */
  onChangeProfile(label: string, update: ProfileUpdater): void;
  onUpdateAssembly?(assembly: AssemblyMeeting): void;
  onAddGrant?(grant: Omit<GrantItem, 'id'>): void;
  onOpenTab(tab: CriticalDeadlineItem['actionTab']): void;
  onOpenAlerts(): void;
  /** Dalla ricerca delle funzioni e dalla guida: apre «Nuova scadenza». */
  newDeadlineRequest?: number | null;
  /** Solo per le prove. */
  now?: Date;
}

type Panel =
  | { kind: 'form'; target: DeadlineTarget; form: DeadlineForm }
  | { kind: 'resolve'; item: CriticalDeadlineItem }
  | { kind: 'postpone'; item: CriticalDeadlineItem }
  | { kind: 'timeline' };

export function DeadlinesSection(props: DeadlinesSectionProps): JSX.Element {
  const { profile, onChangeProfile } = props;
  const toast = useToast();
  const now = props.now ?? new Date();
  const today = todayIso(now);
  const [category, setCategory] = useState<DeadlineFilters['category']>('ALL');
  const [preset, setPreset] = useState<SimulationPreset>('real');
  const [limit, setLimit] = useState(DEADLINES_PAGE_SIZE);
  const [panel, setPanel] = useState<Panel | null>(null);
  const showResolved = !profile.hideResolvedDeadlines;

  const openNew = () =>
    setPanel({ kind: 'form', target: { kind: 'new' }, form: deadlineFormFor({ kind: 'new' }, profile, today) });

  useEffect(() => {
    const seq = props.newDeadlineRequest;
    if (!seq || seq <= lastDeadlinesRequest) return;
    lastDeadlinesRequest = seq;
    openNew();
  }, [props.newDeadlineRequest]);

  const reference = referenceDateFor(preset, profile.activeYear, now);
  const referenceKey = todayIso(reference);
  const { deadlines, summary } = useMemo(
    () =>
      buildCriticalYearDeadlines({
        activeYear: profile.activeYear,
        referenceDate: reference,
        assemblies: props.assemblies,
        grants: props.grants,
        roles: props.roles,
        completedDeadlineIds: profile.completedDeadlineIds || [],
        customDeadlines: profile.customDeadlines || [],
        deadlineOverrides: profile.deadlineOverrides || {},
      }),
    [profile, props.assemblies, props.grants, props.roles, referenceKey],
  );
  const rows = useMemo(
    () => filterDeadlines(deadlines, { category, showResolved }),
    [deadlines, category, showResolved],
  );
  const counts = deadlineCounts(deadlines);
  const hidden = hiddenDeadlinesCount(profile);

  const handlers: DeadlineRowHandlers = {
    onToggle: (d) => onChangeProfile('Scadenza fatta / riaperta', (p) => toggleDeadlineDone(p, d.id)),
    onResolve: (d) => setPanel({ kind: 'resolve', item: d }),
    onPostpone: (d) => setPanel({ kind: 'postpone', item: d }),
    onEdit: (d) => {
      const target: DeadlineTarget = d.isCustom ? { kind: 'custom', id: d.id } : { kind: 'proposed', item: d };
      setPanel({ kind: 'form', target, form: deadlineFormFor(target, profile, today) });
    },
    onDelete: (d) => {
      const list = profile.customDeadlines || [];
      const index = list.findIndex((c) => c.id === d.id);
      if (index < 0) return;
      const saved = list[index];
      const wasDone = (profile.completedDeadlineIds || []).includes(d.id);
      onChangeProfile('Eliminazione scadenza', (p) => deleteCustomDeadline(p, d.id));
      toast.show({
        message: t('deadlines.toast.deleted', { title: d.title }),
        tone: 'success',
        undo: () => onChangeProfile('Ripristino scadenza', (p) => restoreCustomDeadline(p, saved, index, wasDone)),
      });
    },
    onHide: (d) => {
      onChangeProfile('Scadenza nascosta', (p) => hideProposedDeadline(p, d.id, today));
      toast.show({
        message: t('deadlines.toast.hidden', { title: d.title }),
        tone: 'success',
        undo: () => onChangeProfile('Scadenza di nuovo visibile', (p) => unhideProposedDeadline(p, d.id)),
      });
    },
    onOpenTab: props.onOpenTab,
  };

  const menu: MoreMenuItem[] = [
    {
      id: 'timeline',
      domId: 'btn-toggle-date-simulator',
      label: t('deadlines.more.timeline'),
      icon: CalendarRange,
      onSelect: () => setPanel({ kind: 'timeline' }),
    },
  ];
  if (hidden > 0) {
    menu.push({
      id: 'restore',
      domId: 'btn-restore-hidden-deadlines',
      label: t('deadlines.more.restoreHidden', { count: hidden }),
      icon: Eye,
      onSelect: () => {
        onChangeProfile('Ripristino scadenze nascoste', restoreHiddenDeadlines);
        toast.show({ message: t('deadlines.toast.restored'), tone: 'success' });
      },
    });
  }
  menu.push({ id: 'alerts', label: t('deadlines.more.alerts'), icon: Bell, onSelect: props.onOpenAlerts });

  const saveForm = (target: DeadlineTarget, form: DeadlineForm) => {
    const id = newId('custom-dl');
    const result = saveDeadlineForm(profile, props.assemblies, target, form, today, () => id);
    onChangeProfile(
      'Salvataggio scadenza',
      (p) => saveDeadlineForm(p, props.assemblies, target, form, today, () => id).profile,
    );
    if (result.assembly) props.onUpdateAssembly?.(result.assembly);
    if (result.grant) props.onAddGrant?.(result.grant);
    setPanel(null);
    toast.show({ message: t(result.grant ? 'deadlines.toast.grant' : 'deadlines.toast.saved'), tone: 'success' });
  };

  const panelTitle = !panel
    ? ''
    : panel.kind === 'form'
      ? t(panel.target.kind === 'new' ? 'deadlines.form.newTitle' : 'deadlines.form.editTitle')
      : panel.kind === 'resolve'
        ? t('deadlines.resolve.title')
        : panel.kind === 'postpone'
          ? t('deadlines.postpone.title')
          : t('deadlines.timeline.title');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground tabular-nums" data-testid="deadlines-summary">
          {[
            tPlural('deadlines.summary.overdue', counts.overdue),
            tPlural('deadlines.summary.urgent', counts.urgent),
            tPlural('deadlines.summary.done', counts.done),
          ].join(' · ')}
        </p>
        <div data-testid="deadlines-header" className="flex flex-wrap items-center gap-2">
          <Button id="btn-open-add-custom-deadline" icon={Plus} onClick={openNew}>
            {t('deadlines.header.newDeadline')}
          </Button>
          <MoreMenu items={menu} />
        </div>
      </div>

      {preset !== 'real' && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-warning-soft p-4 text-sm"
        >
          <p className="min-w-0 flex-1">{t('deadlines.simulated', { date: formatIsoToDisplay(referenceKey) })}</p>
          <Button variant="secondary" onClick={() => setPreset('real')}>
            {t('deadlines.backToToday')}
          </Button>
        </div>
      )}

      <section data-testid="deadlines-list" className="rounded-card border border-border bg-surface">
        <div
          role="group"
          aria-label={t('deadlines.filters.label')}
          className="flex flex-wrap items-end gap-4 border-b border-border p-4"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor="select-deadlines-category" className="text-sm font-medium">
              {t('deadlines.filters.category')}
            </label>
            <select
              id="select-deadlines-category"
              className={CONTROL_CLASS}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as DeadlineFilters['category']);
                setLimit(DEADLINES_PAGE_SIZE);
              }}
            >
              <option value="ALL">{t('deadlines.categories.ALL')}</option>
              {DEADLINE_CATEGORY_IDS.map((id) => (
                <option key={id} value={id}>
                  {t(`deadlines.categories.${id}`)}
                </option>
              ))}
            </select>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input
              id="btn-toggle-hide-resolved-deadlines"
              type="checkbox"
              className="size-4 accent-primary"
              checked={showResolved}
              onChange={(e) => {
                const hide = !e.target.checked;
                onChangeProfile('Filtro scadenze fatte', (p) => ({ ...p, hideResolvedDeadlines: hide }));
              }}
            />
            {t('deadlines.filters.showResolved')}
          </label>
        </div>
        <DeadlinesList rows={rows} limit={limit} onShowAll={() => setLimit(rows.length)} handlers={handlers} />
      </section>

      <SidePanel open={panel !== null} title={panelTitle} onClose={() => setPanel(null)}>
        {panel?.kind === 'form' && (
          <DeadlineFormPanel
            key={JSON.stringify(panel.target.kind === 'proposed' ? panel.target.item.id : panel.target)}
            initial={panel.form}
            isNew={panel.target.kind === 'new'}
            isProposed={panel.target.kind === 'proposed'}
            onSubmit={(form) => saveForm(panel.target, form)}
            onCancel={() => setPanel(null)}
          />
        )}
        {panel?.kind === 'resolve' && (
          <ResolveDeadlineForm
            key={panel.item.id}
            onSubmit={(note) => {
              const id = panel.item.id;
              onChangeProfile('Scadenza risolta', (p) => resolveDeadline(p, id, note, today));
              setPanel(null);
              toast.show({ message: t('deadlines.toast.resolved'), tone: 'success' });
            }}
            onCancel={() => setPanel(null)}
          />
        )}
        {panel?.kind === 'postpone' && (
          <PostponeDeadlineForm
            key={panel.item.id}
            item={panel.item}
            today={today}
            onSubmit={(date, note) => {
              const id = panel.item.id;
              onChangeProfile('Scadenza rimandata', (p) => postponeDeadline(p, id, date, note, today));
              setPanel(null);
              toast.show({
                message: t('deadlines.toast.postponed', { date: formatIsoToDisplay(date) }),
                tone: 'success',
              });
            }}
            onCancel={() => setPanel(null)}
          />
        )}
        {panel?.kind === 'timeline' && (
          <DeadlinesTimeline
            year={summary.solarYear}
            percent={summary.yearElapsedPercent}
            items={deadlines}
            preset={preset}
            onPreset={setPreset}
          />
        )}
      </SidePanel>
    </div>
  );
}
