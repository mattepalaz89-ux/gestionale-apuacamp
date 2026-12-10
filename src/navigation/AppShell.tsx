import type { JSX, ReactNode } from 'react';
import { SidePanel } from '../ui/SidePanel';
import { t } from '../i18n';
import { SectionNav, type BadgeCounts } from './SectionNav';
import { BottomBar } from './BottomBar';
import { FunctionSearch } from './FunctionSearch';
import { PageHeader } from './PageHeader';
import { SETTINGS_ENTRY_ID, type AppIntent, type SectionId } from './sections';
import type { SearchResult } from './search';
import { DESKTOP_QUERY, useMediaQuery } from './useMediaQuery';

export interface AppShellProps {
  activeSectionId: SectionId;
  onNavigate: (id: SectionId) => void;
  badges: BadgeCounts;
  associationName: string;
  /** Anno, salvataggio, file sul PC, Annulla/Ripeti: resi una volta sola (intestazione o menu). */
  headerControls: ReactNode;
  accountBox: ReactNode;
  onQuickIncome: () => void;
  onRunIntent: (intent: AppIntent) => void;
  onOpenGuide: () => void;
  onOpenLegalPage: (page: 'privacy' | 'termini') => void;
  /** Menu del telefono: aperto/chiuso deciso da fuori (la ricerca "Cambia anno" lo apre). */
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  children: ReactNode;
}

/**
 * Struttura dell'app (spec §7): da 1024 px barra laterale fissa e intestazione con i controlli;
 * sotto i 1024 px intestazione con solo titolo e "?", barra in basso e menu a pannello.
 */
export function AppShell(p: AppShellProps): JSX.Element {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);

  const go = (id: SectionId) => {
    p.onMenuOpenChange(false);
    p.onNavigate(id);
  };

  const onSearchSelect = (result: SearchResult) => {
    go(result.sectionId);
    if (result.intent) p.onRunIntent(result.intent);
  };

  const legalLinks = (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
      <div className="flex flex-wrap gap-3">
        {(['privacy', 'termini'] as const).map((page) => (
          <a
            key={page}
            href={`/${page}`}
            onClick={(e) => {
              e.preventDefault();
              p.onMenuOpenChange(false);
              p.onOpenLegalPage(page);
            }}
            className="underline-offset-2 hover:text-foreground hover:underline"
          >
            {page === 'privacy' ? t('nav.footer.privacy') : t('nav.footer.terms')}
          </a>
        ))}
      </div>
      <p className="text-xs">{t('nav.footer.credit')}</p>
    </div>
  );

  return (
    <>
      {isDesktop && (
        // Nome e ricerca restano in cima, account e link in fondo: scorre solo l'elenco delle sezioni.
        <aside className="no-print flex w-72 shrink-0 flex-col border-r border-border bg-surface">
          <div className="flex flex-col gap-3 border-b border-border p-4">
            <p className="truncate px-3 text-base font-semibold text-foreground" title={p.associationName}>
              {p.associationName}
            </p>
            <FunctionSearch shortcut onSelect={onSearchSelect} onOpenSettings={() => go(SETTINGS_ENTRY_ID)} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <SectionNav activeSectionId={p.activeSectionId} badges={p.badges} onNavigate={go} />
          </div>
          <div className="flex flex-col gap-3 border-t border-border p-4">
            {p.accountBox}
            {legalLinks}
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="mx-auto w-full max-w-7xl px-3 pt-3 sm:px-6 sm:pt-6">
          <PageHeader sectionId={p.activeSectionId} onOpenGuide={p.onOpenGuide}>
            {isDesktop ? p.headerControls : null}
          </PageHeader>
        </div>
        <main className="mx-auto w-full max-w-7xl flex-1 p-3 pb-16 sm:p-6 sm:pb-16 lg:pb-6">{p.children}</main>
      </div>

      {!isDesktop && (
        <>
          <BottomBar
            activeSectionId={p.activeSectionId}
            badges={p.badges}
            onNavigate={go}
            onQuickIncome={() => {
              p.onMenuOpenChange(false);
              p.onQuickIncome();
            }}
            onOpenMenu={() => p.onMenuOpenChange(true)}
            menuOpen={p.menuOpen}
          />
          <SidePanel open={p.menuOpen} title={t('nav.menuTitle')} onClose={() => p.onMenuOpenChange(false)}>
            <div className="flex flex-col gap-4">
              <FunctionSearch onSelect={onSearchSelect} onOpenSettings={() => go(SETTINGS_ENTRY_ID)} />
              {p.headerControls}
              <SectionNav activeSectionId={p.activeSectionId} badges={p.badges} onNavigate={go} />
              {p.accountBox}
              {legalLinks}
            </div>
          </SidePanel>
        </>
      )}
    </>
  );
}
