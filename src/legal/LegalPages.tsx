// Pagine Privacy e Termini (redesign D-8, MEN-10): pannello dal menu e pagina intera per /privacy e /termini.
import { useRef, type JSX, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import { SidePanel } from '../ui/SidePanel';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { t } from '../i18n';

export type LegalPageType = 'privacy' | 'termini';

const PAGES: LegalPageType[] = ['privacy', 'termini'];
const SEGMENT_CLASS = 'inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium';

const SCOPES = [
  { scope: 'https://www.googleapis.com/auth/drive.file', key: 'legal.privacy.scopeDrive' },
  { scope: 'https://www.googleapis.com/auth/spreadsheets', key: 'legal.privacy.scopeSheets' },
  { scope: 'https://www.googleapis.com/auth/forms.body · forms.responses.readonly', key: 'legal.privacy.scopeForms' },
  { scope: 'https://www.googleapis.com/auth/gmail.send', key: 'legal.privacy.scopeGmail' },
] as const;

const pageTitle = (page: LegalPageType) => (page === 'privacy' ? t('legal.privacyTitle') : t('legal.termsTitle'));

function LegalTabs({ page, onSwitchPage }: { page: LegalPageType; onSwitchPage: (page: LegalPageType) => void }) {
  const refs = useRef<Partial<Record<LegalPageType, HTMLButtonElement | null>>>({});
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next = page === 'privacy' ? 'termini' : 'privacy';
    const target = e.key === 'Home' ? 'privacy' : e.key === 'End' ? 'termini' : next;
    onSwitchPage(target);
    refs.current[target]?.focus();
  };
  return (
    <div role="tablist" aria-label={t('legal.tabsLabel')} className="no-print flex gap-1 border-b border-border pb-2">
      {PAGES.map((p) => (
        <button
          key={p}
          ref={(el) => {
            refs.current[p] = el;
          }}
          type="button"
          role="tab"
          id={`tab-legal-${p}`}
          aria-selected={page === p}
          aria-controls="panel-legal"
          tabIndex={page === p ? 0 : -1}
          onClick={() => onSwitchPage(p)}
          onKeyDown={onKey}
          className={`${SEGMENT_CLASS} ${page === p ? 'bg-primary text-on-primary' : 'text-foreground'}`}
        >
          {p === 'privacy' ? t('legal.privacyTab') : t('legal.termsTab')}
        </button>
      ))}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-base font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** Il testo della pagina, uguale nel pannello e nella pagina intera. */
export function LegalContent({ page }: { page: LegalPageType }): JSX.Element {
  return (
    <div
      id="panel-legal"
      role="tabpanel"
      aria-labelledby={`tab-legal-${page}`}
      className="flex flex-col gap-6 text-base"
    >
      {page === 'privacy' ? (
        <>
          <div className="flex items-start gap-3 rounded-card border border-border bg-success-soft p-4">
            <span className="mt-1">
              <Icon icon={Lock} tone="success" />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="text-base font-semibold">{t('legal.privacy.principleTitle')}</h3>
              <p>{t('legal.privacy.principle')}</p>
            </div>
          </div>
          <Section title={t('legal.privacy.whereTitle')}>
            <ul className="flex list-disc flex-col gap-2 pl-6">
              <li>{t('legal.privacy.whereDrive')}</li>
              <li>{t('legal.privacy.whereLocal')}</li>
              <li>{t('legal.privacy.whereLogout')}</li>
            </ul>
          </Section>
          <Section title={t('legal.privacy.scopesTitle')}>
            <p className="text-muted-foreground">{t('legal.privacy.scopesIntro')}</p>
            <dl className="flex flex-col gap-2">
              {SCOPES.map(({ scope, key }) => (
                <div key={scope} className="rounded-card border border-border bg-surface-muted p-3">
                  <dt className="break-all font-mono text-sm font-semibold">{scope}</dt>
                  <dd className="mt-1 text-sm">{t(key)}</dd>
                </div>
              ))}
            </dl>
          </Section>
          <Section title={t('legal.privacy.healthTitle')}>
            <p>{t('legal.privacy.health')}</p>
          </Section>
        </>
      ) : (
        <>
          <Section title={t('legal.terms.licenseTitle')}>
            <p>{t('legal.terms.license')}</p>
            <p>{t('legal.terms.use')}</p>
          </Section>
          <Section title={t('legal.terms.dutyTitle')}>
            <ul className="flex list-disc flex-col gap-2 pl-6">
              <li>{t('legal.terms.dutyOwner')}</li>
              <li>{t('legal.terms.dutyAdvice')}</li>
              <li>{t('legal.terms.dutyAsIs')}</li>
            </ul>
          </Section>
        </>
      )}
    </div>
  );
}

export interface LegalProps {
  page: LegalPageType;
  onSwitchPage: (page: LegalPageType) => void;
  onClose: () => void;
}

/** Dal menu: pannello laterale con le due pagine come schede. */
export function LegalPanel({ page, onSwitchPage, onClose }: LegalProps): JSX.Element {
  return (
    <SidePanel open size="wide" title={pageTitle(page)} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <LegalTabs page={page} onSwitchPage={onSwitchPage} />
        <LegalContent page={page} />
      </div>
    </SidePanel>
  );
}

/** Indirizzi /privacy e /termini aperti direttamente: pagina intera, anche senza accesso. */
export function LegalPagesView({ page, onSwitchPage, onClose }: LegalProps): JSX.Element {
  return (
    <div className="min-h-dvh bg-canvas px-4 py-8 text-foreground">
      <main className="mx-auto flex max-w-3xl flex-col gap-4 rounded-card border border-border bg-surface p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm text-muted-foreground">
              {t('legal.brand')} · {t('legal.credit')}
            </p>
            <h1 className="text-2xl font-semibold">{pageTitle(page)}</h1>
          </div>
          <Button variant="secondary" icon={ArrowLeft} className="no-print shrink-0" onClick={onClose}>
            {t('legal.back')}
          </Button>
        </div>
        <LegalTabs page={page} onSwitchPage={onSwitchPage} />
        <LegalContent page={page} />
      </main>
    </div>
  );
}
