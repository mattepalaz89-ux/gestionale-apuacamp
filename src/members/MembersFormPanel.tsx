// Pannello "Modulo Google soci" (redesign 2b-5a, scelta 3): i comandi Google del vecchio cassetto (SOC-04, 07, 08).
import type { JSX } from 'react';
import { ExternalLink, FileText, RefreshCw } from 'lucide-react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { SidePanel } from '../ui/SidePanel';
import { t } from '../i18n';

export interface MembersFormPanelProps {
  open: boolean;
  /** Link del modulo da compilare, se esiste. */
  formUrl?: string;
  formId: string;
  /** Un'operazione Google è in corso. */
  busy: boolean;
  onFormIdChange(value: string): void;
  onSync(): void;
  onCustomize(): void;
  onClose(): void;
}

export function MembersFormPanel(props: MembersFormPanelProps): JSX.Element {
  return (
    <SidePanel open={props.open} title={t('members.form.title')} onClose={props.onClose}>
      <div className="flex flex-col gap-6">
        {props.formUrl && (
          <a
            href={props.formUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-control font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('members.form.open')}
            <Icon icon={ExternalLink} />
          </a>
        )}
        <div className="flex flex-col gap-3">
          <Field id="input-members-google-form-id" label={t('members.form.idLabel')} hint={t('members.form.idHint')}>
            {(c) => (
              <input
                {...c}
                type="text"
                autoComplete="off"
                className={CONTROL_CLASS}
                value={props.formId}
                onChange={(e) => props.onFormIdChange(e.target.value)}
              />
            )}
          </Field>
          <Button icon={RefreshCw} disabled={props.busy} onClick={props.onSync}>
            {props.busy ? t('members.form.syncing') : t('members.form.sync')}
          </Button>
          <p className="text-sm text-muted-foreground">{t('members.form.syncHint')}</p>
        </div>
        <Button variant="secondary" icon={FileText} disabled={props.busy} onClick={props.onCustomize}>
          {t('members.form.customize')}
        </Button>
      </div>
    </SidePanel>
  );
}
