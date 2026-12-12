// Esito di importazioni e operazioni Google in Soci (redesign 2b-5a, scelta 5): come il messaggio della Cassa.
import type { JSX } from 'react';
import { Check, X, XCircle } from 'lucide-react';
import { IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { t } from '../i18n';

export interface MembersStatusMessage {
  type: 'ok' | 'err';
  text: string;
}

export function MembersStatus(props: { status: MembersStatusMessage | null; onDismiss(): void }): JSX.Element | null {
  const { status } = props;
  if (!status) return null;
  const err = status.type === 'err';
  return (
    <div
      role={err ? 'alert' : 'status'}
      className={
        'flex items-start justify-between gap-3 rounded-card border border-border px-4 py-3 ' +
        (err ? 'bg-danger-soft' : 'bg-success-soft')
      }
    >
      <p className="flex items-start gap-2 text-foreground">
        <span className={err ? 'mt-1 text-danger' : 'mt-1 text-success'}>
          <Icon icon={err ? XCircle : Check} tone={err ? 'danger' : 'success'} />
        </span>
        <span>{status.text}</span>
      </p>
      <IconButton icon={X} label={t('members.notice.dismiss')} className="-my-2 shrink-0" onClick={props.onDismiss} />
    </div>
  );
}
