// Elenchi di Assemblee e cariche (redesign 2b-10): cariche (ASS-02), assemblee con stato e verbale (ASS-03, ASS-04),
// documenti della cartella su Drive (ASS-05).
import type { JSX } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  Landmark,
  Pencil,
  Trash2,
  Upload,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import type { AssemblyMeeting, AssociationRole } from '../types';
import type { DriveFileItem } from '../services/googleWorkspace';
import { Button } from '../ui/Button';
import { CONTROL_CLASS } from '../ui/Field';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import { MoreMenu } from '../ui/MoreMenu';
import { StatusBadge, type StatusTone } from '../ui/StatusBadge';
import { t, tPlural } from '../i18n';
import { formatIsoToDisplay } from '../utils/dates';
import { ASSEMBLY_STATUSES, roleStatus, type RoleStatusKind } from './governancePage';

const ROLE_STATUS: Record<RoleStatusKind, { tone: StatusTone; icon: LucideIcon }> = {
  missing: { tone: 'danger', icon: AlertTriangle },
  expired: { tone: 'danger', icon: AlertTriangle },
  expiring: { tone: 'warning', icon: Clock },
  ok: { tone: 'success', icon: CheckCircle2 },
};

const ASSEMBLY_TONE: Record<AssemblyMeeting['status'], StatusTone> = {
  da_convocare: 'warning',
  convocata: 'info',
  svolta_approvata: 'success',
};

function roleStatusLabel(kind: RoleStatusKind, days: number | null): string {
  if (kind === 'expiring')
    return days === 0 ? t('governance.roleStatus.expiringToday') : tPlural('governance.roleStatus.expiring', days ?? 0);
  return t(`governance.roleStatus.${kind}`);
}

function SectionBox({ id, title, hint, children }: { id: string; title: string; hint: string; children: JSX.Element }) {
  return (
    <section data-testid={id} aria-labelledby={`${id}-title`} className="rounded-card border border-border bg-surface">
      <div className="flex flex-col gap-1 border-b border-border p-4">
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      {children}
    </section>
  );
}

export function RolesList({
  roles,
  now,
  onEdit,
  onDelete,
}: {
  roles: AssociationRole[];
  now: Date;
  onEdit(role: AssociationRole): void;
  onDelete(role: AssociationRole): void;
}): JSX.Element {
  return (
    <SectionBox id="governance-roles" title={t('governance.roles.title')} hint={t('governance.roles.hint')}>
      {roles.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon={UserCheck}
            title={t('governance.roles.empty')}
            description={t('governance.roles.emptyHint')}
          />
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {roles.map((role) => {
            const st = roleStatus(role, now);
            const status = ROLE_STATUS[st.kind];
            const contacts = [role.phone, role.email].filter(Boolean).join(' · ');
            return (
              <li key={role.id} data-testid={`role-row-${role.id}`} className="flex items-start gap-3 p-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{role.roleTitle}</h3>
                    <StatusBadge tone={status.tone} icon={status.icon}>
                      {roleStatusLabel(st.kind, st.days)}
                    </StatusBadge>
                  </div>
                  <p className="break-words">
                    {role.personName}
                    {contacts && <span className="text-muted-foreground"> · {contacts}</span>}
                  </p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {[
                      role.expiryDate
                        ? t('governance.roles.dates', {
                            from: formatIsoToDisplay(role.appointmentDate),
                            to: formatIsoToDisplay(role.expiryDate),
                          })
                        : t('governance.roles.noExpiry', { from: formatIsoToDisplay(role.appointmentDate) }),
                      t(`governance.categories.${role.category}`),
                    ].join(' · ')}
                  </p>
                  {role.notes && <p className="text-sm text-muted-foreground break-words">{role.notes}</p>}
                </div>
                <MoreMenu
                  iconOnly
                  label={t('governance.roles.more', { title: role.roleTitle })}
                  items={[
                    {
                      id: 'edit',
                      domId: `btn-role-edit-${role.id}`,
                      label: t('governance.roles.edit'),
                      icon: Pencil,
                      onSelect: () => onEdit(role),
                    },
                    {
                      id: 'delete',
                      domId: `btn-role-delete-${role.id}`,
                      label: t('governance.roles.delete'),
                      icon: Trash2,
                      tone: 'danger',
                      onSelect: () => onDelete(role),
                    },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}
    </SectionBox>
  );
}

export function AssembliesList({
  assemblies,
  busy,
  onStatus,
  onSaveMinutes,
  onUploadMinutes,
}: {
  assemblies: AssemblyMeeting[];
  busy: boolean;
  onStatus(asm: AssemblyMeeting, status: AssemblyMeeting['status']): void;
  onSaveMinutes(asm: AssemblyMeeting): void;
  onUploadMinutes(asm: AssemblyMeeting): void;
}): JSX.Element {
  return (
    <SectionBox
      id="governance-assemblies"
      title={t('governance.assemblies.title')}
      hint={t('governance.assemblies.hint')}
    >
      {assemblies.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon={Landmark}
            title={t('governance.assemblies.empty')}
            description={t('governance.assemblies.emptyHint')}
          />
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {assemblies.map((asm) => (
            <li key={asm.id} data-testid={`assembly-row-${asm.id}`} className="flex flex-col gap-3 p-4">
              <div className="flex items-start gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="neutral">
                      {t('governance.assemblies.year', { year: asm.fiscalYear })}
                    </StatusBadge>
                    <StatusBadge tone={ASSEMBLY_TONE[asm.status]}>{t(`governance.statuses.${asm.status}`)}</StatusBadge>
                  </div>
                  <h3 className="font-semibold break-words">{asm.title}</h3>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {[
                      t(`governance.types.${asm.type}`),
                      t('governance.assemblies.dates', {
                        date: formatIsoToDisplay(asm.scheduledDate),
                        deadline: formatIsoToDisplay(asm.approvalDeadline),
                      }),
                    ].join(' · ')}
                  </p>
                  {asm.minutesSummary && <p className="text-sm break-words">{asm.minutesSummary}</p>}
                  {asm.driveFileUrl && (
                    <a
                      href={asm.driveFileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-primary underline"
                    >
                      <Icon icon={HardDrive} />
                      {t('governance.assemblies.minutesLink', { name: asm.driveFileName || asm.title })}
                    </a>
                  )}
                </div>
                <MoreMenu
                  iconOnly
                  label={t('governance.assemblies.more', { title: asm.title })}
                  items={[
                    {
                      id: 'upload',
                      domId: `btn-asm-upload-${asm.id}`,
                      label: t('governance.assemblies.uploadMinutes'),
                      icon: Upload,
                      disabled: busy,
                      onSelect: () => onUploadMinutes(asm),
                    },
                  ]}
                />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <label htmlFor={`select-asm-status-${asm.id}`} className="text-sm font-medium">
                    {t('governance.assemblies.status')}
                  </label>
                  <select
                    id={`select-asm-status-${asm.id}`}
                    className={CONTROL_CLASS}
                    value={asm.status}
                    onChange={(e) => onStatus(asm, e.target.value as AssemblyMeeting['status'])}
                  >
                    {ASSEMBLY_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {t(`governance.statuses.${s}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  id={`btn-asm-minutes-${asm.id}`}
                  variant="secondary"
                  icon={HardDrive}
                  disabled={busy}
                  onClick={() => onSaveMinutes(asm)}
                >
                  {t('governance.assemblies.saveMinutes')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionBox>
  );
}

export function DriveDocsList({
  files,
  folder,
  busy,
  onDelete,
}: {
  files: DriveFileItem[];
  folder: string;
  busy: boolean;
  onDelete(file: DriveFileItem): void;
}): JSX.Element {
  return (
    <SectionBox
      id="governance-docs"
      title={`${t('governance.docs.title')} (${files.length})`}
      hint={t('governance.docs.hint', { folder })}
    >
      {files.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon={FolderOpen}
            title={t('governance.docs.empty')}
            description={t('governance.docs.emptyHint')}
          />
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {files.map((f) => (
            <li key={f.id} data-testid={`drive-doc-${f.id}`} className="flex flex-wrap items-center gap-3 p-4">
              <Icon icon={FileText} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium break-words">{f.name}</span>
                {f.modifiedTime && (
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {formatIsoToDisplay(f.modifiedTime.slice(0, 10))}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {f.webViewLink && (
                  <a
                    href={f.webViewLink}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={t('governance.docs.openLabel', { name: f.name })}
                    className="inline-flex min-h-11 items-center gap-2 rounded-control border border-border px-3 text-sm font-medium"
                  >
                    <Icon icon={ExternalLink} />
                    {t('governance.docs.open')}
                  </a>
                )}
                <Button
                  variant="ghost"
                  icon={Trash2}
                  disabled={busy}
                  aria-label={t('governance.docs.deleteLabel', { name: f.name })}
                  onClick={() => onDelete(f)}
                >
                  {t('governance.docs.delete')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionBox>
  );
}
