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
  nav: {
    mainLabel: 'Navigazione principale',
    bottomLabel: 'Navigazione rapida',
    menuTitle: 'Menu',
    categories: {
      persone: 'Persone',
      attivita: 'Attività',
      soldi: 'Soldi',
      associazione: 'Associazione',
      impostazioni: 'Impostazioni',
    },
    sections: {
      oggi: 'Oggi',
      andamento: 'Andamento',
      soci: 'Soci',
      tessere: 'Tessere e rinnovi',
      staff: 'Staff e compensi',
      eventi: 'Eventi e iscrizioni',
      gadget: 'Gadget e ordini',
      cassa: 'Cassa',
      ricevute: 'Ricevute',
      scadenze: 'Scadenze',
      assemblee: 'Assemblee e cariche',
      bandi: 'Bandi',
      'dati-associazione': 'Dati associazione',
      'ricevute-email': 'Ricevute ed email',
      'drive-backup': 'Drive e backup',
      'anno-archivio': 'Anno e archivio',
      'importa-esporta': 'Importa ed esporta',
      azzera: 'Azzera gestionale',
    },
    actions: {
      cassa: {
        'registra-incasso': 'Registra incasso',
        'registra-spesa': 'Registra spesa',
        duplicati: 'Controlla duplicati',
      },
      soci: {
        'nuovo-socio': 'Aggiungi socio',
        'modulo-google': 'Modulo Google soci',
      },
      tessere: {
        rinnova: 'Rinnova tessera',
        'tessera-digitale': 'Tessera digitale',
      },
      eventi: {
        'nuovo-evento': 'Crea evento',
        iscrizioni: 'Iscritti e bisogni speciali',
      },
      gadget: {
        'nuovo-ordine': 'Registra ordine gadget',
      },
      ricevute: {
        registro: 'Registro ricevute',
        annulla: 'Annulla ricevuta',
        'esporta-registro': 'Esporta registro ricevute',
      },
      staff: {
        compenso: 'Registra compenso',
        'nuovo-collaboratore': 'Aggiungi collaboratore',
        soglie: 'Soglie compensi',
      },
      scadenze: {
        'nuova-scadenza': 'Aggiungi scadenza',
      },
      assemblee: {
        assemblea: 'Pianifica assemblea',
        carica: 'Aggiungi carica',
      },
      bandi: {
        'nuovo-bando': 'Aggiungi bando',
      },
      'dati-associazione': {
        'procedura-guidata': 'Configurazione guidata',
        dati: "Dati dell'associazione",
      },
      'ricevute-email': {
        'timbro-firma': 'Timbro e firma',
        email: 'Modelli email',
        testi: 'Testi delle ricevute',
      },
      'drive-backup': {
        connetti: 'Connetti Google',
        ricarica: 'Ricarica da Drive',
        'scarica-backup': 'Scarica backup',
        ripristina: 'Ripristina backup',
        'file-locale': 'File sul computer',
      },
      'anno-archivio': {
        'cambia-anno': 'Cambia anno',
        'chiudi-anno': "Chiudi l'anno",
        anonimizza: 'Anonimizza dati sanitari',
      },
      'importa-esporta': {
        'esporta-contabilita': 'Esporta contabilità',
        importa: 'Importa dati',
        'modelli-excel': 'Modelli Excel',
        'fogli-google': 'Fogli Google',
      },
      azzera: {
        azzera: 'Azzera gestionale',
      },
    },
    search: {
      label: 'Cerca una funzione',
      placeholder: 'Cerca una funzione…',
      empty: 'Nessuna funzione trovata per «{query}»',
      openSettings: 'Vai alle Impostazioni',
      pageResult: 'Pagina',
    },
    bottom: {
      oggi: 'Oggi',
      eventi: 'Eventi',
      andamento: 'Andamento',
      quickIncome: 'Incasso',
      menu: 'Menu',
    },
    guide: {
      button: 'Guida della pagina',
      full: 'Guida completa',
    },
    header: {
      yearLabel: 'Anno sportivo {year}',
      yearTitle: "Cambia l'anno sportivo attivo o apri l'archivio degli anni passati",
      yearMenuTitle: 'Anno sportivo attivo',
      yearArchive: 'Anno e archivio',
      driveLoading: 'Lettura Drive…',
      driveSaving: 'Salvataggio Drive…',
      driveError: 'Errore Sync Drive',
      driveSavedAt: 'Drive Live ({time})',
      driveLive: 'Drive Live',
      driveTitle: 'Salvataggio automatico in diretta su Google Drive: apri Drive e backup',
      driveConnectTitle: 'Connetti Google Drive per attivare il salvataggio automatico in diretta',
      driveReload: "Ricarica l'ultima versione da Google Drive",
      localFile: 'File PC',
      localFileTitle: 'Apri o collega un file .json sul tuo PC (anche in una cartella OneDrive o Dropbox)',
      localFileLinkedTitle: 'File sul PC collegato: {name}. Clicca per aprire un altro file .json',
      localFileSavedTitle: 'File sul PC collegato: {name} (salvato alle {time}). Clicca per aprire un altro file .json',
      localFileSave: 'Salva subito nel file sul PC',
      undo: 'Annulla',
      undoLabel: 'Annulla operazione',
      undoTitle: 'Annulla ultima operazione: {label} (Ctrl+Z)',
      undoNone: 'Nessuna operazione recente da annullare',
      redoLabel: 'Ripeti operazione',
      redoTitle: 'Ripeti operazione annullata (Ctrl+Y)',
    },
    footer: {
      privacy: 'Privacy',
      terms: 'Termini e licenza',
      credit: 'Creato da Matteo Palazzi',
    },
    account: {
      title: 'Account Google',
      notConnected: 'Drive e Gmail non connessi',
      connect: 'Connetti Google (Drive + Mail)',
      connectHint: 'Un solo accesso attiva il salvataggio automatico su Drive e l’invio delle ricevute con Gmail.',
      logout: 'Disconnetti account Google',
      permissions: 'Permessi Gmail e Drive',
      permissionsTitle: 'Riapri la schermata dei permessi Google per Drive e Gmail',
      sync: 'Sincronizza Drive',
      syncTitle: 'Sincronizza ora con Google Drive',
      driveActive: 'Drive attivo',
      driveSavedAt: 'Drive salvato alle {time}',
    },
  },
} as const;

export type Messages = typeof it;
