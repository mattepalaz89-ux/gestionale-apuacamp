// Sezione che si apre e si chiude (pacchetto E-1): un titolo-pulsante e il contenuto sotto, nascosto
// finché non serve. Il contenuto resta nella pagina (con `hidden`), così la ricerca nel browser lo trova.
import { useId, useState, type JSX, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Icon } from './Icon';

export interface DisclosureProps {
  title: ReactNode;
  /** Una riga sotto il titolo, sempre visibile (es. «12 punti su Drive»). */
  hint?: ReactNode;
  defaultOpen?: boolean;
  /** Per aprirla da fuori (es. dopo «Prepara le cartelle»); senza, la sezione decide da sola. */
  open?: boolean;
  onOpenChange?(open: boolean): void;
  id?: string;
  children: ReactNode;
}

export function Disclosure({
  title,
  hint,
  defaultOpen = false,
  open,
  onOpenChange,
  id,
  children,
}: DisclosureProps): JSX.Element {
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const isOpen = open ?? ownOpen;
  const contentId = useId();
  const toggle = () => {
    const next = !isOpen;
    if (open === undefined) setOwnOpen(next);
    onOpenChange?.(next);
  };
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <button
        id={id}
        type="button"
        aria-expanded={isOpen}
        aria-controls={contentId}
        onClick={toggle}
        className="flex min-h-11 w-full items-center gap-2 rounded-control text-left font-semibold hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Icon icon={isOpen ? ChevronDown : ChevronRight} />
        <span className="flex min-w-0 flex-col gap-1">
          <span className="break-words">{title}</span>
          {hint && <span className="text-sm font-normal text-muted-foreground">{hint}</span>}
        </span>
      </button>
      <div id={contentId} hidden={!isOpen} className="flex flex-col gap-3">
        {children}
      </div>
    </div>
  );
}
