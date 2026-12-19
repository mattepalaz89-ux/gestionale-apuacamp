// Pagine caricate a parte (pacchetto E-1). Ogni pagina si scarica la prima volta che si apre; dopo l'avvio
// `preloadPages` le scarica tutte in sottofondo. Così, se nel frattempo esce una versione nuova del
// gestionale (i file vecchi spariscono dal server), le pagine di questa scheda si aprono lo stesso.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const loaders: Array<() => Promise<unknown>> = [];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>): LazyExoticComponent<T> {
  loaders.push(load);
  return lazy(load);
}

/** Scarica tutte le pagine, una dopo l'altra; una che non riesce non ferma le altre. */
export async function preloadPages(): Promise<void> {
  for (const load of loaders) {
    try {
      await load();
    } catch {
      // Si riproverà all'apertura della pagina (e se non riesce, PageErrorBoundary lo dice).
    }
  }
}

const CHUNK_ERROR =
  /dynamically imported module|Importing a module script failed|Unable to preload CSS|Failed to load module script|ChunkLoadError/i;

/** L'errore viene dai file della pagina che non si scaricano (di solito: è uscita una versione nuova). */
export function isChunkLoadError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const { message, name } = err as { message?: unknown; name?: unknown };
  return CHUNK_ERROR.test(`${typeof name === 'string' ? name : ''} ${typeof message === 'string' ? message : ''}`);
}
