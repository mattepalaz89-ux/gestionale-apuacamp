import { useRef, useState, type ChangeEvent, type JSX } from 'react';
import {
  CalendarDays,
  Download,
  ExternalLink,
  FileText,
  HardDrive,
  Info,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { formatCurrency, t } from '../i18n';
import type { AssociationProfile, EventItem } from '../types';
import { eventCategoryLabel, formatEventDate } from './format';

export interface EventStatusMessage {
  text: string;
  linkUrl?: string;
  linkLabel?: string;
}

export interface EventHeaderProps {
  events: EventItem[];
  bookingCounts: Readonly<Record<string, number>>;
  currentEvent: EventItem | null;
  profile: AssociationProfile;
  /** Un'operazione Google è in corso: i comandi Google sono disattivati. */
  busy: boolean;
  status: EventStatusMessage | null;
  onDismissStatus: () => void;
  onSelectEvent: (id: string) => void;
  onAddBooking: () => void;
  onNewEvent: () => void;
  onEditEvent: () => void;
  /** Apre la conferma di eliminazione (in EventsView). */
  onDeleteEvent: () => void;
  onDownloadTemplate: () => void;
  onImportFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onSaveSheetToDrive: () => void;
  onOpenFormBuilder: () => void;
  onSyncFormResponses: () => void;
}

/** Testata della pagina Eventi: scelta dell'evento, dati, azione principale e menu "Altro". */
export function EventHeader(props: EventHeaderProps): JSX.Element {
  const { events, currentEvent, status, onDismissStatus } = props;

  const statusBanner = status && (
    <div
      role="status"
      className="flex items-start justify-between gap-3 rounded-card bg-info-soft px-4 py-3 text-sm text-foreground"
    >
      <span className="flex items-start gap-2">
        <span className="mt-1 text-info">
          <Icon icon={Info} />
        </span>
        <span>
          {status.text}{' '}
          {status.linkUrl && (
            <a
              href={status.linkUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary underline"
            >
              {status.linkLabel || t('events.header.openInGoogle')}
              <Icon icon={ExternalLink} />
            </a>
          )}
        </span>
      </span>
      <IconButton icon={X} label={t('events.header.dismissStatus')} variant="ghost" size="sm" onClick={onDismissStatus} />
    </div>
  );

  if (events.length === 0 || !currentEvent) {
    return (
      <div data-testid="events-header" className="flex flex-col gap-4">
        {statusBanner}
        <section className="rounded-card border border-border bg-surface">
          <EmptyState
            icon={CalendarDays}
            title={t('events.empty.title')}
            description={t('events.empty.description')}
            action={
              <Button icon={Plus} onClick={props.onNewEvent}>
                {t('events.empty.action')}
              </Button>
            }
          />
        </section>
      </div>
    );
  }

  return (
    <div data-testid="events-header" className="flex flex-col gap-4">
      <EventChooser {...props} currentEvent={currentEvent} />
      {statusBanner}
      <EventSummary {...props} currentEvent={currentEvent} />
    </div>
  );
}

function EventChooser({
  events,
  bookingCounts,
  currentEvent,
  onSelectEvent,
}: EventHeaderProps & { currentEvent: EventItem }): JSX.Element {
  return (
    <div
      role="group"
      aria-label={t('events.header.chooseEvent')}
      className="flex gap-2 overflow-x-auto rounded-card border border-border bg-surface p-2"
    >
      {events.map((ev) => {
        const selected = ev.id === currentEvent.id;
        return (
          <button
            key={ev.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelectEvent(ev.id)}
            className={
              'flex min-h-11 shrink-0 items-center gap-2 rounded-control border px-3 text-sm font-medium ' +
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ' +
              (selected
                ? 'border-primary bg-primary-soft text-primary'
                : 'border-transparent text-foreground hover:bg-surface-muted')
            }
          >
            <span className="max-w-64 truncate" title={ev.name}>
              {ev.name}
            </span>
            <span className="rounded-control bg-surface-muted px-2 text-xs text-muted-foreground tabular-nums">
              {bookingCounts[ev.id] ?? 0}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function EventSummary(props: EventHeaderProps & { currentEvent: EventItem }): JSX.Element {
  const { currentEvent: ev, profile, busy } = props;
  const [conditionsOpen, setConditionsOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hasConditions = Boolean(ev.conditions || ev.notes);

  const moreItems: MoreMenuItem[] = [
    { id: 'edit', label: t('events.more.edit'), icon: Pencil, onSelect: props.onEditEvent },
    { id: 'template', label: t('events.more.template'), icon: Download, onSelect: props.onDownloadTemplate },
    { id: 'import', label: t('events.more.import'), icon: Upload, onSelect: () => fileInputRef.current?.click() },
    { id: 'drive', label: t('events.more.drive'), icon: HardDrive, onSelect: props.onSaveSheetToDrive, disabled: busy },
    { id: 'form', label: t('events.more.form'), icon: FileText, onSelect: props.onOpenFormBuilder, disabled: busy },
    { id: 'sync', label: t('events.more.sync'), icon: RefreshCw, onSelect: props.onSyncFormResponses, disabled: busy },
    ...(ev.googleFormUrl
      ? [
          {
            id: 'open-form',
            label: t('events.more.openForm'),
            icon: ExternalLink,
            onSelect: () => window.open(ev.googleFormUrl, '_blank', 'noopener'),
          },
        ]
      : []),
    { id: 'delete', label: t('events.more.delete'), icon: Trash2, tone: 'danger', onSelect: props.onDeleteEvent },
  ];

  return (
    <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="text-xl font-semibold break-words text-foreground">{ev.name}</h2>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="rounded-control bg-surface-muted px-2 py-1 text-xs font-medium text-foreground">
              {eventCategoryLabel(ev.category, profile)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Icon icon={CalendarDays} />
              {formatEventDate(ev.date)}
            </span>
            {ev.ageGroups && (
              <span className="inline-flex items-center gap-1">
                <Icon icon={Users} />
                {ev.ageGroups}
              </span>
            )}
            {ev.location && (
              <span className="inline-flex items-center gap-1">
                <Icon icon={MapPin} />
                {ev.location}
              </span>
            )}
          </p>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-foreground tabular-nums">
            <span>
              {t('events.header.prices', {
                member: formatCurrency(ev.memberPrice),
                nonMember: formatCurrency(ev.nonMemberPrice),
              })}
            </span>
            {ev.depositDefault !== undefined && (
              <span>{t('events.header.deposit', { amount: formatCurrency(ev.depositDefault) })}</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button id="btn-events-add-participant" icon={UserPlus} onClick={props.onAddBooking}>
            {t('events.header.addBooking')}
          </Button>
          <Button variant="secondary" icon={Plus} onClick={props.onNewEvent}>
            {t('events.header.newEvent')}
          </Button>
          <MoreMenu items={moreItems} />
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={props.onImportFile}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />
        </div>
      </div>

      {hasConditions && (
        <div className="flex flex-col gap-2">
          <div>
            <Button
              variant="ghost"
              size="sm"
              icon={Info}
              aria-expanded={conditionsOpen}
              onClick={() => setConditionsOpen((o) => !o)}
            >
              {t('events.header.conditionsToggle')}
            </Button>
          </div>
          {conditionsOpen && (
            <div className="flex flex-col gap-2 rounded-control bg-surface-muted p-4 text-sm text-foreground">
              {ev.conditions && (
                <p>
                  <span className="font-medium">{t('events.header.conditions')}:</span> {ev.conditions}
                </p>
              )}
              {ev.notes && (
                <p className="text-muted-foreground">
                  <span className="font-medium text-foreground">{t('events.header.notes')}:</span> {ev.notes}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
