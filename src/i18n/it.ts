/**
 * Testi dell'interfaccia in italiano (redesign).
 * Regole: tono "tu"; pulsanti verbo + oggetto; niente frasi composte concatenando pezzi
 * (usa i segnaposto {nome}); nessun dato di un'associazione o di un ente specifico.
 * I plurali sono oggetti { one, other } e si leggono con tPlural.
 */
export const it = {
  common: {
    actions: {
      save: 'Salva',
      cancel: 'Annulla',
      close: 'Chiudi',
      delete: 'Elimina',
      confirm: 'Conferma',
      retry: 'Riprova',
      more: 'Altro',
      undo: 'Annulla',
    },
    states: {
      loading: 'Caricamento…',
      errorTitle: 'Qualcosa non ha funzionato',
    },
    fields: {
      required: 'obbligatorio',
    },
    items: { one: '{count} elemento', other: '{count} elementi' },
  },
} as const;

export type Messages = typeof it;
