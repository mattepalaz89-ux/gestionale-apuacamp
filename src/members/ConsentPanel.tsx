// "Modulo da firmare" (redesign 2b-6b, SOC-19): pannello laterale al posto della finestra MemberDataConsentModal.
// L'anteprima è l'immagine stessa del PDF: quello che si vede è quello che si scarica, si stampa e si invia.
import { useEffect, useState, type JSX } from 'react';
import { Download, Mail, Printer } from 'lucide-react';
import { SidePanel } from '../ui/SidePanel';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';
import { ErrorState } from '../ui/ErrorState';
import { useToast } from '../ui/Toast';
import { CheckField, FormGroup } from '../events/formParts';
import { t } from '../i18n';
import type { AssociationProfile, Member } from '../types';
import {
  exportMemberSummaryConsentToPdf,
  generateMemberSummaryConsentPdfBlob,
  renderMemberSummaryConsentJpeg,
} from '../utils/formAndReceiptTemplates';
import { googleSignIn, sendGmailMessageWithAttachment } from '../services/googleWorkspace';
import { printDocumentImage } from '../utils/printImage';
import { ConsentEmailForm, type ConsentEmail } from './ConsentEmailForm';
import {
  afterConsentEmailSent,
  consentAttachmentName,
  isFormEmailSent,
  withConsentTemplate,
  withFormEmailSent,
  withFormSigned,
} from './consentForm';

export interface ConsentPanelProps {
  member: Member | null;
  profile: AssociationProfile;
  onClose(): void;
  onUpdateMember(updated: Member): void;
  onUpdateProfile?(updated: AssociationProfile): void;
  /** Solo per i test di rendering: data del documento. */
  docDate?: string;
}

type Preview = { state: 'loading' } | { state: 'ready'; url: string } | { state: 'failed' };

const today = () => new Date().toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });

export function ConsentPanel(p: ConsentPanelProps): JSX.Element {
  const { member } = p;
  return (
    <SidePanel
      open={!!member}
      title={member ? t('members.consent.title', { name: member.childName }) : ''}
      onClose={p.onClose}
    >
      {member && <ConsentPanelBody key={member.id} {...p} member={member} />}
    </SidePanel>
  );
}

function ConsentPanelBody(p: ConsentPanelProps & { member: Member }): JSX.Element {
  const { member, profile } = p;
  const toast = useToast();
  const docDate = p.docDate ?? today();
  const attachmentName = consentAttachmentName(member, profile.activeYear);
  const [preview, setPreview] = useState<Preview>({ state: 'loading' });
  const [emailOpen, setEmailOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Il modulo si ridisegna quando cambiano i dati del socio o dell'associazione.
  useEffect(() => {
    try {
      setPreview({ state: 'ready', url: renderMemberSummaryConsentJpeg({ member, profile, docDate }) });
    } catch {
      setPreview({ state: 'failed' });
    }
  }, [member, profile, docDate]);

  const download = async () => {
    setDownloading(true);
    try {
      await exportMemberSummaryConsentToPdf({ member, profile, docDate });
    } catch {
      toast.show({ message: t('members.consent.errors.downloadFailed'), tone: 'danger' });
    } finally {
      setDownloading(false);
    }
  };

  const print = () => {
    if (preview.state !== 'ready') return;
    printDocumentImage(preview.url, attachmentName.replace(/\.pdf$/, '')).catch(() =>
      toast.show({ message: t('members.consent.errors.printFailed'), tone: 'danger' }),
    );
  };

  // Come prima: se la sessione Google è scaduta si rifà l'accesso e si riprova una volta.
  const send = async (email: ConsentEmail) => {
    const pdf = await generateMemberSummaryConsentPdfBlob({ member, profile, docDate });
    const message = {
      to: email.to,
      subject: email.subject,
      bodyText: email.body,
      attachmentFileName: attachmentName,
      attachmentPdfBlob: pdf,
    };
    try {
      await sendGmailMessageWithAttachment(message);
    } catch (err) {
      if (!(err instanceof Error) || err.message !== 'AUTH_REQUIRED') throw err;
      await googleSignIn();
      await sendGmailMessageWithAttachment(message);
    }
    p.onUpdateMember(afterConsentEmailSent(member, email.to, today()));
    setEmailOpen(false);
    toast.show({ message: t('members.consent.messages.sent', { email: email.to }), tone: 'success' });
  };

  const saveTemplate = p.onUpdateProfile
    ? (subject: string, body: string) => {
        p.onUpdateProfile!(withConsentTemplate(profile, subject, body));
        toast.show({ message: t('members.consent.messages.templateSaved'), tone: 'success' });
      }
    : undefined;

  const sent = isFormEmailSent(member);

  return (
    <div className="flex flex-col gap-6">
      <FormGroup title={t('members.consent.status')}>
        <div className="flex flex-col">
          <CheckField
            label={t('members.consent.emailSent')}
            checked={sent}
            onChange={(on) => p.onUpdateMember(withFormEmailSent(member, on, today()))}
          />
          {sent && member.signedFormSentAt && (
            <p className="pl-8 text-sm text-muted-foreground">
              {t('members.consent.emailSentOn', { date: member.signedFormSentAt })}
            </p>
          )}
          <CheckField
            label={t('members.consent.signed')}
            checked={Boolean(member.formSignedAndArchived)}
            onChange={(on) => p.onUpdateMember(withFormSigned(member, on))}
          />
        </div>
      </FormGroup>

      {emailOpen ? (
        <ConsentEmailForm
          member={member}
          profile={profile}
          docDate={docDate}
          attachmentName={attachmentName}
          onSend={send}
          onCancel={() => setEmailOpen(false)}
          onSaveTemplate={saveTemplate}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button icon={Mail} onClick={() => setEmailOpen(true)}>
            {t('members.consent.actions.send')}
          </Button>
          <Button variant="secondary" icon={Download} loading={downloading} onClick={() => void download()}>
            {downloading ? t('members.consent.actions.downloading') : t('members.consent.actions.download')}
          </Button>
          <Button variant="secondary" icon={Printer} disabled={preview.state !== 'ready'} onClick={print}>
            {t('members.consent.actions.print')}
          </Button>
        </div>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="consent-preview-title">
        <h3 id="consent-preview-title" className="text-base font-semibold text-foreground">
          {t('members.consent.preview')}
        </h3>
        {preview.state === 'loading' && <Skeleton lines={6} />}
        {preview.state === 'failed' && (
          <ErrorState
            title={t('members.consent.previewFailed')}
            description={t('members.consent.previewFailedHint')}
          />
        )}
        {preview.state === 'ready' && (
          <img
            src={preview.url}
            alt={t('members.consent.previewAlt', { name: member.childName })}
            className="w-full rounded-card border border-border"
          />
        )}
      </section>
    </div>
  );
}
