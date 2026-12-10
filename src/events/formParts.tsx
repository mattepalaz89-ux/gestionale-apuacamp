// Pezzi comuni dei moduli di Eventi (redesign 2b-1e): gruppo con titolo, casella con etichetta, focus sul primo errore.
import { useEffect, type JSX, type ReactNode, type RefObject } from 'react';

export function FormGroup({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  );
}

export function CheckField(p: { label: string; checked: boolean; onChange(checked: boolean): void }): JSX.Element {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base text-foreground">
      <input
        type="checkbox"
        className="size-5 shrink-0 accent-primary"
        checked={p.checked}
        onChange={(e) => p.onChange(e.target.checked)}
      />
      <span>{p.label}</span>
    </label>
  );
}

/** Dopo un tentativo di salvataggio con errori porta il focus sul primo campo da correggere. */
export function useFocusFirstError(form: RefObject<HTMLFormElement | null>, attempt: number): void {
  useEffect(() => {
    if (attempt === 0) return;
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [form, attempt]);
}
