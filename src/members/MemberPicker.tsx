// Scelta del socio scrivendo il nome (patch C-1): «Aggiungi iscritto».
// Campo con elenco di suggerimenti (combobox): frecce su/giù, Invio sceglie, Esc chiude.
import { useId, useMemo, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import type { Member } from '../types';
import { IconButton } from '../ui/Button';
import { CONTROL_CLASS } from '../ui/Field';
import { t } from '../i18n';
import { searchMembers } from './memberSearch';

export interface MemberPickerProps {
  /** Le proprietà che `Field` passa al controllo (id, descrizioni, errore). */
  control: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean };
  members: Member[];
  /** Id del socio scelto, '' se nessuno. */
  value: string;
  onChange(memberId: string): void;
  optionLabel(m: Member): string;
}

export function MemberPicker({ control, members, value, onChange, optionLabel }: MemberPickerProps): JSX.Element {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = value ? members.find((m) => m.id === value) : undefined;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const results = useMemo(() => (selected ? [] : searchMembers(members, query)), [members, query, selected]);
  const showList = open && !selected && query.trim() !== '';
  const optionId = (i: number) => `${listId}-${i}`;

  const pick = (m: Member) => {
    onChange(m.id);
    setQuery('');
    setOpen(false);
  };

  const clear = () => {
    onChange('');
    setQuery('');
    setActive(0);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (results.length === 0) return;
      e.preventDefault();
      setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + results.length) % results.length);
    } else if (e.key === 'Enter' && showList && results[active]) {
      e.preventDefault();
      pick(results[active]);
    } else if (e.key === 'Escape' && showList) {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <input
          {...control}
          ref={inputRef}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList && results[active] ? optionId(active) : undefined}
          placeholder={t('events.bookingForm.memberSearch')}
          className={CONTROL_CLASS}
          value={selected ? optionLabel(selected) : query}
          onChange={(e) => {
            if (selected) onChange('');
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        {selected && <IconButton icon={X} label={t('events.bookingForm.memberClear')} onClick={clear} />}
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-label={t('events.bookingForm.memberResults')}
        hidden={!showList}
        className="flex flex-col rounded-control border border-border bg-surface py-1"
      >
        {results.map((m, i) => (
          <li
            key={m.id}
            id={optionId(i)}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(m)}
            className={`min-h-11 cursor-pointer px-3 py-2 text-base text-foreground ${i === active ? 'bg-surface-muted' : 'hover:bg-surface-muted'}`}
          >
            {optionLabel(m)}
          </li>
        ))}
        {showList && results.length === 0 && (
          <li role="presentation" className="px-3 py-2 text-sm text-muted-foreground">
            {t('events.bookingForm.memberNoResults')}
          </li>
        )}
      </ul>
    </div>
  );
}
