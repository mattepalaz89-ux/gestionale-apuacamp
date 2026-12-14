// Patch D-1 (C-2): importazione automatica delle risposte dei Moduli Google degli eventi aperti.
// Parte quando il database è caricato da Drive con la sessione Google attiva, poi ogni 10 minuti e
// quando si apre la pagina Eventi; mai più di una volta ogni 2 minuti, mai due letture insieme.
import { useEffect, useRef } from 'react';
import type { EventItem } from '../types';
import { formImportTargets, runFormImport, type FormResponseRow } from './formImport';

export const FORM_IMPORT_INTERVAL_MS = 10 * 60 * 1000;
export const FORM_IMPORT_MIN_GAP_MS = 2 * 60 * 1000;
/** Attesa dopo il caricamento da Drive: l'app finisce di applicare i dati appena letti prima di aggiungere iscritti. */
export const FORM_IMPORT_START_DELAY_MS = 5000;

export interface FormAutoImportOptions {
  enabled: boolean;
  events: EventItem[];
  sectionId: string;
  fetchRows(formId: string): Promise<FormResponseRow[]>;
  /** Applica le risposte di un evento e dice quanti iscritti sono stati aggiunti. */
  apply(eventId: string, rows: FormResponseRow[]): number;
  onDone(results: { eventId: string; added: number }[]): void;
}

export function useFormAutoImport(opts: FormAutoImportOptions): void {
  const latest = useRef(opts);
  latest.current = opts;
  const running = useRef(false);
  const lastRun = useRef(0);

  const run = useRef(async () => {
    const o = latest.current;
    if (!o.enabled || running.current) return;
    if (Date.now() - lastRun.current < FORM_IMPORT_MIN_GAP_MS) return;
    const targets = formImportTargets(o.events, new Date());
    if (targets.length === 0) return;
    running.current = true;
    lastRun.current = Date.now();
    try {
      const results = await runFormImport(
        targets,
        (id) => latest.current.fetchRows(id),
        (id, rows) => (latest.current.enabled ? latest.current.apply(id, rows) : 0),
      );
      if (results.length > 0) latest.current.onDone(results);
    } finally {
      running.current = false;
    }
  });

  useEffect(() => {
    if (!opts.enabled) return;
    const first = window.setTimeout(() => void run.current(), FORM_IMPORT_START_DELAY_MS);
    const timer = window.setInterval(() => void run.current(), FORM_IMPORT_INTERVAL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [opts.enabled]);

  useEffect(() => {
    if (!opts.enabled || opts.sectionId !== 'eventi') return;
    const timer = window.setTimeout(() => void run.current(), 500);
    return () => window.clearTimeout(timer);
  }, [opts.enabled, opts.sectionId]);
}
