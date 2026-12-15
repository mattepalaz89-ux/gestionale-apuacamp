// Stampa di un documento già disegnato come immagine A4 (es. il modulo da firmare, redesign 2b-6b).
// Si stampa solo il documento, non la schermata dell'app: l'immagine va in una pagina a parte
// dentro un riquadro invisibile (#print-frame), riusato a ogni stampa.

const FRAME_ID = 'print-frame';

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
}

export function printDocumentHtml(dataUrl: string, title: string): string {
  return (
    '<!doctype html><html lang="it"><head><meta charset="utf-8"><title>' +
    escapeHtml(title) +
    '</title><style>@page{size:A4;margin:0}html,body{margin:0;padding:0}img{display:block;width:100%;height:auto}</style>' +
    '</head><body><img alt="' +
    escapeHtml(title) +
    '" src="' +
    dataUrl +
    '"></body></html>'
  );
}

/** Apre la stampa del browser con la sola immagine del documento. Rifiuta se il browser non lo permette. */
export function printDocumentImage(dataUrl: string, title: string): Promise<void> {
  return printHtmlDocument(printDocumentHtml(dataUrl, title), title);
}

/**
 * Apre la stampa del browser con una pagina HTML già pronta (es. la quietanza dello staff, redesign 2b-9).
 * Aspetta le immagini della pagina prima di stampare. Rifiuta se il browser non lo permette.
 */
export function printHtmlDocument(html: string, title: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let frame = document.getElementById(FRAME_ID) as HTMLIFrameElement | null;
    if (!frame) {
      frame = document.createElement('iframe');
      frame.id = FRAME_ID;
      frame.setAttribute('aria-hidden', 'true');
      frame.tabIndex = -1;
      // Fuori dallo schermo ma non nascosto: alcuni browser non stampano i riquadri nascosti.
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
      document.body.appendChild(frame);
    }
    frame.title = title;
    const target = frame;
    target.onload = () => {
      const win = target.contentWindow;
      if (!win) return reject(new Error('PRINT_UNAVAILABLE'));
      const go = () => {
        try {
          win.focus();
          win.print();
          resolve();
        } catch (err) {
          reject(err);
        }
      };
      const pending = Array.from(win.document.images).filter((img) => !img.complete);
      if (pending.length === 0) return go();
      let left = pending.length;
      for (const img of pending) {
        img.onload = () => {
          left -= 1;
          if (left === 0) go();
        };
        img.onerror = () => reject(new Error('PRINT_IMAGE_FAILED'));
      }
    };
    target.srcdoc = html;
  });
}
