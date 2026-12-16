// Impostazioni › Dati associazione (redesign 2b-13a, IMP-16, IMP-17, IMP-19, WIZ-01): dati dell'associazione,
// configurazione guidata, anno in corso e collegamenti a tessera digitale, ricevute e Moduli Google.
// Prende il posto della parte «association» di BackupView. Timbro e firma stanno in Ricevute ed email (IMP-18).
import { useEffect, useRef, useState, type FormEvent, type JSX } from 'react';
import { CalendarDays, CreditCard, FileText, Save, Sliders, Stamp } from 'lucide-react';
import type { AssociationProfile } from '../types';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { useToast } from '../ui/Toast';
import { useFocusFirstError } from '../events/formParts';
import { t } from '../i18n';
import {
  applyAssociationChanges,
  associationChanges,
  associationFormFor,
  rebaseAssociationForm,
  validateAssociationForm,
  type AssociationErrors,
  type AssociationForm,
} from './associationPage';

type TextKey = Exclude<keyof AssociationForm, 'hasAdultMembers' | 'showApuacampAttributionInDocs'>;
type FlagKey = 'hasAdultMembers' | 'showApuacampAttributionInDocs';

const CARD_CLASS = 'flex flex-col gap-4 rounded-card border border-border bg-surface p-4';

export interface AssociationSectionProps {
  profile: AssociationProfile;
  /** Applica la modifica al profilo più recente (due persone sullo stesso account). */
  onChangeProfile(label: string, update: (profile: AssociationProfile) => AssociationProfile): void;
  onOpenWizard(): void;
  onOpenYearPicker(): void;
  onOpenDigitalCard(): void;
  onOpenReceipts(): void;
  onOpenGoogleForms(): void;
}

export function AssociationSection(props: AssociationSectionProps): JSX.Element {
  const { profile } = props;
  const toast = useToast();
  // base = i dati com'erano quando la pagina li ha mostrati: si salva solo ciò che differisce da qui.
  const [{ base, form }, setState] = useState(() => {
    const initial = associationFormFor(profile);
    return { base: initial, form: initial };
  });
  const setForm = (update: (f: AssociationForm) => AssociationForm) =>
    setState((s) => ({ ...s, form: update(s.form) }));
  const [errors, setErrors] = useState<AssociationErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);

  // Il profilo è cambiato (salvataggio qui o modifica da un altro dispositivo): i campi non toccati si aggiornano.
  useEffect(() => {
    const next = associationFormFor(profile);
    setState((s) => ({ base: next, form: rebaseAssociationForm(s.base, s.form, next) }));
  }, [profile]);

  const set = <K extends keyof AssociationForm>(key: K, value: AssociationForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const err = (k: keyof AssociationForm) => {
    const key = errors[k];
    return key && t(key);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateAssociationForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    const changes = associationChanges(base, form);
    if (Object.keys(changes).length === 0) {
      toast.show({ message: t('settings.association.unchanged'), tone: 'info' });
      return;
    }
    props.onChangeProfile('Dati associazione', (p) => applyAssociationChanges(p, changes));
    toast.show({ message: t('settings.association.saved'), tone: 'success' });
  };

  const input = (
    key: TextKey,
    id: string,
    label: string,
    opts: { type?: string; required?: boolean; hint?: string; autoComplete?: string } = {},
  ) => (
    <Field id={id} label={label} hint={opts.hint} required={opts.required} error={err(key)}>
      {(c) => (
        <input
          {...c}
          type={opts.type ?? 'text'}
          autoComplete={opts.autoComplete ?? 'off'}
          className={CONTROL_CLASS}
          value={form[key]}
          onChange={(e) => set(key, key === 'iban' ? e.target.value.toUpperCase() : e.target.value)}
        />
      )}
    </Field>
  );

  const check = (key: FlagKey, id: string, label: string, hint: string) => (
    <label className="flex min-h-11 items-start gap-3">
      <input
        id={id}
        type="checkbox"
        className="mt-1 size-4 shrink-0 accent-primary"
        aria-describedby={`${id}-hint`}
        checked={form[key]}
        onChange={(e) => set(key, e.target.checked)}
      />
      <span className="flex flex-col gap-1">
        <span className="text-sm font-medium">{label}</span>
        <span id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </span>
      </span>
    </label>
  );

  return (
    <div className="flex flex-col gap-6">
      <p className="text-base text-muted-foreground">{t('settings.association.intro')}</p>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className={CARD_CLASS} aria-labelledby="association-wizard-title">
          <h2 id="association-wizard-title" className="text-lg font-semibold">
            {t('settings.association.wizard')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('settings.association.wizardHint')}</p>
          <div>
            <Button id="btn-association-wizard" variant="secondary" icon={Sliders} onClick={props.onOpenWizard}>
              {t('settings.association.wizard')}
            </Button>
          </div>
        </section>
        <section className={CARD_CLASS} aria-labelledby="association-year-title">
          <h2 id="association-year-title" className="text-lg font-semibold">
            {t('settings.association.yearTitle')}
          </h2>
          <p className="text-sm text-muted-foreground tabular-nums" data-testid="association-year">
            {t('settings.association.year', { year: profile.activeYear })}
          </p>
          <div>
            <Button id="btn-association-year" variant="secondary" icon={CalendarDays} onClick={props.onOpenYearPicker}>
              {t('settings.association.changeYear')}
            </Button>
          </div>
        </section>
      </div>

      <form
        ref={formRef}
        onSubmit={submit}
        noValidate
        className={CARD_CLASS}
        aria-labelledby="association-form-title"
        data-testid="association-form"
      >
        <h2 id="association-form-title" className="text-lg font-semibold">
          {t('settings.association.formTitle')}
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {input('name', 'input-association-name', t('settings.association.name'), { required: true })}
          {input('fiscalCode', 'input-association-fiscal-code', t('settings.association.fiscalCode'), {
            required: true,
          })}
          {input('affiliation', 'input-association-affiliation', t('settings.association.affiliation'), {
            hint: t('settings.association.affiliationHint'),
          })}
          {input('president', 'input-association-president', t('settings.association.president'))}
          {input('address', 'input-association-address', t('settings.association.address'))}
          {input('iban', 'input-association-iban', t('settings.association.iban'))}
          {input('email', 'input-association-email', t('settings.association.email'), {
            type: 'email',
            autoComplete: 'email',
          })}
          {input('phone', 'input-association-phone', t('settings.association.phone'), {
            type: 'tel',
            autoComplete: 'tel',
          })}
        </div>
        <div className="flex flex-col gap-2">
          {check(
            'hasAdultMembers',
            'check-association-adults',
            t('settings.association.adults'),
            t('settings.association.adultsHint'),
          )}
          {check(
            'showApuacampAttributionInDocs',
            'check-association-attribution',
            t('settings.association.attribution'),
            t('settings.association.attributionHint'),
          )}
        </div>
        <div className="flex justify-end">
          <Button id="btn-association-save" type="submit" icon={Save}>
            {t('settings.association.save')}
          </Button>
        </div>
      </form>

      <section className={CARD_CLASS} aria-labelledby="association-links-title">
        <h2 id="association-links-title" className="text-lg font-semibold">
          {t('settings.association.linksTitle')}
        </h2>
        <div className="flex flex-wrap gap-2">
          <Button id="btn-association-card" variant="secondary" icon={CreditCard} onClick={props.onOpenDigitalCard}>
            {t('settings.association.card')}
          </Button>
          <Button id="btn-association-receipts" variant="secondary" icon={Stamp} onClick={props.onOpenReceipts}>
            {t('settings.association.receipts')}
          </Button>
          <Button id="btn-association-forms" variant="secondary" icon={FileText} onClick={props.onOpenGoogleForms}>
            {t('settings.association.forms')}
          </Button>
        </div>
      </section>
    </div>
  );
}
