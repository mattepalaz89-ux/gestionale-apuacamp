import { useEffect, useId, useMemo, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { Search } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { Button } from '../ui/Button';
import { t } from '../i18n';
import { searchFunctions, type SearchResult } from './search';
import { getSection } from './sections';

export interface FunctionSearchProps {
  onSelect: (result: SearchResult) => void;
  /** "Vai alle Impostazioni" quando la ricerca non trova nulla. */
  onOpenSettings: () => void;
  /** Ctrl+K / Cmd+K in qualsiasi punto porta il focus alla casella. */
  shortcut?: boolean;
  autoFocus?: boolean;
}

/** Casella "Cerca una funzione" in cima al menu (spec §7.3), schema combobox WAI-ARIA. */
export function FunctionSearch({ onSelect, onOpenSettings, shortcut = false, autoFocus = false }: FunctionSearchProps): JSX.Element {
  const id = useId();
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-option-${i}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const results = useMemo(() => searchFunctions(query), [query]);
  const hasQuery = query.trim() !== '';
  const showList = open && results.length > 0;
  const showEmpty = open && hasQuery && results.length === 0;

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcut]);

  useEffect(() => {
    if (active >= 0) document.getElementById(`${id}-option-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [id, active]);

  const reset = () => {
    setQuery('');
    setActive(-1);
    setOpen(false);
  };

  const choose = (result: SearchResult) => {
    reset();
    onSelect(result);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = results.length;
    switch (e.key) {
      case 'ArrowDown':
        if (n === 0) return;
        e.preventDefault();
        setOpen(true);
        setActive((i) => (i + 1) % n);
        return;
      case 'ArrowUp':
        if (n === 0) return;
        e.preventDefault();
        setOpen(true);
        setActive((i) => (i <= 0 ? n - 1 : i - 1));
        return;
      case 'Enter':
        if (n === 0) return;
        e.preventDefault();
        choose(results[active >= 0 && active < n ? active : 0]);
        return;
      case 'Escape':
        if (!hasQuery && !open) return;
        e.preventDefault();
        e.stopPropagation();
        reset();
        return;
    }
  };

  return (
    <div className="relative">
      <div className="relative">
        <Icon icon={Search} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-label={t('nav.search.label')}
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          placeholder={t('nav.search.placeholder')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className="w-full min-h-11 rounded-md border border-border bg-surface pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        />
      </div>

      <ul
        id={listId}
        role="listbox"
        aria-label={t('nav.search.label')}
        hidden={!showList}
        className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-md border border-border bg-surface p-1 shadow-lg"
      >
        {results.map((r, i) => {
          const selected = i === active;
          return (
            <li
              key={`${r.sectionId}/${r.actionId ?? ''}`}
              id={optionId(i)}
              role="option"
              aria-selected={selected}
              // Il clic non deve togliere il focus alla casella prima della scelta.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(r)}
              onMouseMove={() => setActive(i)}
              className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-sm ${selected ? 'bg-primary-soft text-primary' : 'text-foreground'}`}
            >
              <Icon icon={getSection(r.sectionId).icon} size="md" />
              <span className="flex-1 truncate">{r.title}</span>
              <span className="text-xs text-muted-foreground">
                {r.kind === 'action' ? r.sectionTitle : t('nav.search.pageResult')}
              </span>
            </li>
          );
        })}
      </ul>

      <div aria-live="polite" className={showEmpty ? 'mt-2 flex flex-col items-start gap-2' : 'sr-only'}>
        {showEmpty && (
          <>
            <p className="text-sm text-muted-foreground">{t('nav.search.empty', { query: query.trim() })}</p>
            <Button
              variant="secondary"
              // Come per le voci: il clic non chiude il messaggio prima di arrivare.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                reset();
                onOpenSettings();
              }}
            >
              {t('nav.search.openSettings')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
