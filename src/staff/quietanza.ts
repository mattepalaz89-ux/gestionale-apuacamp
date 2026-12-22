// Quietanza del compenso (STA-09, redesign 2b-9): lo stesso documento di prima, come pagina HTML a sé,
// che il pannello mostra in anteprima e che si stampa da sola (senza la schermata dell'app).
import type { AssociationProfile, CashTransaction, StaffThresholdsConfig } from '../types';
import { formatIsoToDisplay } from '../utils/dates';
import { formatEuro } from '../utils/finance';
import { staffPaymentKindOf } from '../utils/staff';

function esc(text: string | number | null | undefined): string {
  return String(text ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );
}

/** Le immagini di firma e timbro sono dati salvati dall'app: si accettano solo come data URL di immagine. */
const safeImage = (url: string | undefined): string | null =>
  url && /^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(url) ? url : null;

export function quietanzaHtml(p: AssociationProfile, tx: CashTransaction, th: StaffThresholdsConfig): string {
  const signature = safeImage(p.signatureImageDataUrl);
  const stamp = safeImage(p.stampImageDataUrl);
  const title = `Quietanza ${formatIsoToDisplay(tx.date)}`;
  // Pacchetto E-3: la clausola del D.Lgs. 36/2021 vale solo per il lavoro sportivo.
  const kind = staffPaymentKindOf(tx);
  const heading =
    kind === 'partita_iva'
      ? 'Quietanza di pagamento fattura'
      : kind === 'rimborso_spese'
        ? 'Quietanza di rimborso spese'
        : 'Quietanza di pagamento compenso sportivo';
  const body =
    kind === 'partita_iva'
      ? `Si attesta l'avvenuto pagamento della somma di <strong>${esc(formatEuro(tx.expense))}</strong> per la prestazione professionale fatturata.`
      : kind === 'rimborso_spese'
        ? `Si attesta l'avvenuto rimborso della somma di <strong>${esc(formatEuro(tx.expense))}</strong> per spese documentate sostenute per conto dell'associazione.`
        : `Si attesta l'avvenuta corresponsione della somma di <strong>${esc(formatEuro(tx.expense))}</strong> a favore del collaboratore sportivo per le prestazioni e le attività svolte in attuazione degli scopi istituzionali dell'associazione.`;
  return [
    '<!doctype html><html lang="it"><head><meta charset="utf-8">',
    `<title>${esc(title)}</title>`,
    '<style>@page{size:A4;margin:20mm}body{font-family:system-ui,sans-serif;color:#111;font-size:12pt;line-height:1.5;margin:0;padding:16px}',
    'h1{font-size:15pt;margin:0 0 4px}h2{font-size:13pt;margin:24px 0 8px}.muted{color:#555;font-size:10pt}',
    '.box{border:1px solid #ccc;border-radius:6px;padding:12px;margin:16px 0}.signs{display:flex;justify-content:space-between;gap:24px;margin-top:40px}',
    'img{max-height:70px;max-width:180px;display:block;margin-top:6px}</style></head><body>',
    `<h1>${esc(p.name)}</h1>`,
    `<p class="muted">C.F. ${esc(p.fiscalCode)}${p.address ? ` | ${esc(p.address)}` : ''}</p>`,
    p.affiliation ? `<p class="muted">${esc(p.affiliation)}</p>` : '',
    `<h2>${heading}</h2>`,
    `<p>Data: ${esc(formatIsoToDisplay(tx.date))}</p>`,
    `<p>${body}</p>`,
    `<div class="box"><div class="muted">Causale registrata</div><div>${esc(tx.description)}</div><div class="muted">Canale di accredito: ${esc(tx.method)}</div></div>`,
    kind !== 'compenso_sportivo'
      ? ''
      : `<p class="muted"><strong>Clausola normativa D.Lgs. 36/2021:</strong> I compensi da lavoro sportivo nell'area del dilettantismo non costituiscono base imponibile ai fini fiscali (IRPEF) fino all'importo complessivo annuo di ${esc(formatEuro(th.irpefExemption))} e sono esenti da contributi previdenziali (INPS Gestione Separata) fino a ${esc(formatEuro(th.inpsExemption))} annui complessivi percepiti da tutti gli enti.</p>`,
    '<div class="signs"><div>Firma del Presidente:<br>',
    `<strong>${esc(p.president)}</strong>`,
    signature ? `<img src="${signature}" alt="Firma del presidente">` : '',
    stamp ? `<img src="${stamp}" alt="Timbro dell'associazione">` : '',
    kind === 'compenso_sportivo'
      ? '</div><div>Firma per quietanza e autocertificazione soglie:<br><em>Firma del collaboratore</em></div></div>'
      : '</div><div>Firma per quietanza:<br><em>Firma del collaboratore</em></div></div>',
    '</body></html>',
  ].join('');
}
