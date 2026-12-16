// Anteprima dal vivo della ricevuta (pacchetto D-6, RCF-16) e miniature dei tre modelli di layout (RCF-11).
// IMITA IL PDF STAMPATO: colori, caratteri e misure sono quelli del documento, non dell'interfaccia; per questo
// il file non è nell'elenco del controllo di stile (src/ui/convertedFiles.ts). Spostato così com'era da
// ReceiptConfigView.tsx; la logica (dati di esempio, campi, titolo) è in receiptSettingsPage.ts.
import type { JSX } from 'react';
import type { AssociationProfile, ImageOverlayConfig, ReceiptLayoutTemplateId, ReceiptTemplateConfig } from '../types';
import { formatEuro } from '../utils/finance';
import { resolveDynamicTextPlaceholders, type ReceiptPlaceholderContext } from '../utils/formAndReceiptTemplates';
import type { PreviewDocType, PreviewField } from './receiptSettingsPage';

export interface ReceiptPreviewProps {
  config: ReceiptTemplateConfig;
  profile: AssociationProfile;
  activeLayoutTemplate: ReceiptLayoutTemplateId;
  badgeTitle: string;
  previewDocType: PreviewDocType;
  sampleCtx: ReceiptPlaceholderContext;
  resolvedHeaderDynamic: PreviewField[];
  resolvedTableDynamic: PreviewField[];
  resolvedFooterDynamic: PreviewField[];
  stampDataUrl?: string;
  signatureDataUrl?: string;
  stampOverlay: ImageOverlayConfig;
  signatureOverlay: ImageOverlayConfig;
}

export function ReceiptPreview(props: ReceiptPreviewProps): JSX.Element {
  const {
    config,
    profile,
    activeLayoutTemplate,
    badgeTitle,
    previewDocType,
    sampleCtx,
    resolvedHeaderDynamic,
    resolvedTableDynamic,
    resolvedFooterDynamic,
    stampDataUrl,
    signatureDataUrl,
    stampOverlay,
    signatureOverlay,
  } = props;
  return (
    <div
      id="receipt-live-pdf-sheet"
      data-layout-template={activeLayoutTemplate}
      className={`bg-white rounded-xl shadow-lg p-6 text-slate-900 text-[11px] space-y-4 relative overflow-hidden transition-all ${
        activeLayoutTemplate === 'official'
          ? 'border-4 border-double border-blue-900 font-serif'
          : activeLayoutTemplate === 'minimalist'
            ? 'border border-slate-200 font-sans'
            : 'border-2 border-slate-300 font-sans'
      }`}
    >
      {/* Header ASD - Adapted to activeLayoutTemplate */}
      {activeLayoutTemplate === 'official' ? (
        <div className="text-center border-b-2 border-blue-900 pb-3 space-y-1">
          <div className="text-[9px] font-bold uppercase tracking-widest text-blue-900">{profile.legalType}</div>
          <h3 className="text-base font-extrabold uppercase tracking-wide text-slate-900">{profile.name}</h3>
          {config.showFiscalCodeAsd && (
            <p className="text-[10px] text-slate-600">
              Sede Legale: {profile.address} • Codice Fiscale ASD: <strong>{profile.fiscalCode}</strong>
            </p>
          )}
          {config.showAffiliation && <p className="text-[10px] text-blue-950 font-semibold">{profile.affiliation}</p>}
          <div className="pt-2">
            <div className="bg-blue-900 text-white py-1 px-3 rounded-xs text-[10px] font-bold uppercase tracking-widest flex items-center justify-between">
              <span>{badgeTitle}</span>
              <span className="font-mono">
                Prot. N° {sampleCtx.numero_ricevuta} del {sampleCtx.data}
              </span>
            </div>
          </div>
        </div>
      ) : activeLayoutTemplate === 'minimalist' ? (
        <div className="flex justify-between items-baseline border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm font-bold tracking-tight text-slate-900">{profile.name}</h3>
            <p className="text-[10px] text-slate-500">
              {profile.legalType}
              {config.showFiscalCodeAsd ? ` · C.F. ${profile.fiscalCode}` : ''}
            </p>
            {config.showAffiliation && <p className="text-[9.5px] text-slate-400">{profile.affiliation}</p>}
          </div>
          <div className="text-right">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-800 border-b border-slate-900 pb-0.5 inline-block">
              {badgeTitle}
            </div>
            <div className="font-mono text-[10px] text-slate-500 mt-1">
              #{sampleCtx.numero_ricevuta} · {sampleCtx.data}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-tight text-slate-900">{profile.name}</h3>
            <p className="text-[10px] font-semibold text-emerald-800">{profile.legalType}</p>
            {config.showFiscalCodeAsd && (
              <p className="text-[10px] text-slate-600">
                C.F. {profile.fiscalCode} | {profile.address}
              </p>
            )}
            {config.showAffiliation && <p className="text-[10px] text-slate-500">{profile.affiliation}</p>}
          </div>
          <div className="text-right">
            <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-slate-900 text-white">
              {badgeTitle}
            </span>
            <div className="font-mono text-[10px] text-slate-600 mt-1">
              N°: <strong>{sampleCtx.numero_ricevuta}</strong>
            </div>
            <div className="font-mono text-[10px] text-slate-600">Data: {sampleCtx.data}</div>
          </div>
        </div>
      )}

      {/* Recipient Box + Dynamic Header Fields */}
      <div
        className={`grid grid-cols-2 gap-3 p-3 rounded-lg ${
          activeLayoutTemplate === 'minimalist'
            ? 'bg-white border-b border-slate-200 rounded-none px-0 py-2'
            : activeLayoutTemplate === 'official'
              ? 'bg-blue-50/30 border border-blue-900/30'
              : 'bg-slate-50 border border-slate-200'
        }`}
      >
        <div>
          <span className="text-[9px] text-slate-400 uppercase font-bold block">Dati Partecipante / Socio:</span>
          <div className="font-bold text-slate-900 text-xs">{sampleCtx.socio}</div>
          {config.showMemberAddress && (
            <div className="text-[10px] text-slate-600">Indirizzo: {sampleCtx.indirizzo_socio}</div>
          )}
          {config.showCardNumberAndInsurance && (
            <div className="text-[10px] text-slate-600">
              Tessera: <strong className="font-mono">{sampleCtx.tessera}</strong> ({sampleCtx.assicurazione})
            </div>
          )}
        </div>
        <div>
          <span className="text-[9px] text-slate-400 uppercase font-bold block">
            Genitore / Intestatario Quietanza:
          </span>
          <div className="font-bold text-slate-800 text-xs">{sampleCtx.genitore}</div>
          {config.showParentFiscalCode && (
            <div className="font-mono text-[10px] text-slate-600">C.F.: {sampleCtx.cf_genitore}</div>
          )}
        </div>

        {resolvedHeaderDynamic.length > 0 && (
          <div className="col-span-2 pt-1.5 border-t border-slate-200/80 grid grid-cols-1 gap-1">
            {resolvedHeaderDynamic.map((df, i) => (
              <div key={i} className="text-[10px] text-slate-700">
                <strong className="text-slate-900">{df.label}:</strong> {df.value}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Intro Declaration */}
      {config.showIntroDeclaration !== false && config.introDeclarationText && (
        <div
          className={`text-[10.5px] text-slate-700 leading-relaxed p-2.5 rounded-lg ${
            activeLayoutTemplate === 'minimalist'
              ? 'bg-transparent border-l-2 border-slate-300 rounded-none pl-3 py-1 italic'
              : activeLayoutTemplate === 'official'
                ? 'bg-slate-50 border border-blue-900/20 font-serif'
                : 'bg-emerald-50/40 border border-emerald-100'
          }`}
        >
          {resolveDynamicTextPlaceholders(config.introDeclarationText, sampleCtx)}
        </div>
      )}

      {/* Table + Dynamic Table Rows */}
      <table
        className={`w-full border-collapse text-[11px] ${
          activeLayoutTemplate === 'minimalist'
            ? 'border-y border-slate-300'
            : activeLayoutTemplate === 'official'
              ? 'border border-blue-900/40'
              : 'border border-slate-200'
        }`}
      >
        <thead>
          <tr
            className={`font-bold uppercase text-[9px] border-b ${
              activeLayoutTemplate === 'official'
                ? 'bg-blue-900 text-white border-blue-900'
                : activeLayoutTemplate === 'minimalist'
                  ? 'bg-white text-slate-500 border-slate-300'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            <th className="py-1.5 px-2.5 text-left">Descrizione Prestazione Istituzionale</th>
            <th className="py-1.5 px-2.5 text-right w-24">Importo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          <tr>
            <td className="py-2 px-2.5">
              <div className="font-bold text-slate-900">{sampleCtx.attivita}</div>
              {config.activityDescriptionSubtext && (
                <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                  {resolveDynamicTextPlaceholders(config.activityDescriptionSubtext, sampleCtx)}
                </div>
              )}
            </td>
            <td className="py-2 px-2.5 text-right font-mono font-bold text-slate-900">
              {formatEuro(Number(sampleCtx.importo))}
            </td>
          </tr>

          {resolvedTableDynamic.map((row, idx) => (
            <tr
              key={`dyn-row-${idx}`}
              className={activeLayoutTemplate === 'minimalist' ? 'bg-white' : 'bg-slate-50/60'}
            >
              <td colSpan={2} className="py-1.5 px-2.5 text-[10px] text-slate-700">
                <strong className="text-slate-900">{row.label}:</strong> {row.value}
              </td>
            </tr>
          ))}

          {config.customLines.map((line) => (
            <tr key={line.id} className={activeLayoutTemplate === 'minimalist' ? 'bg-white' : 'bg-slate-50/40'}>
              <td colSpan={2} className="py-1.5 px-2.5 text-[10px] text-slate-700">
                <strong className="text-slate-900">{line.label}:</strong>{' '}
                {resolveDynamicTextPlaceholders(line.value, sampleCtx)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr
            className={`font-bold border-t-2 ${
              activeLayoutTemplate === 'official'
                ? 'bg-blue-50/50 border-blue-900'
                : activeLayoutTemplate === 'minimalist'
                  ? 'bg-white border-slate-900'
                  : 'bg-slate-50 border-slate-900'
            }`}
          >
            <td className="py-2 px-2.5 text-right uppercase text-[10px]">
              Totale {previewDocType === 'ricevuta' ? 'Versato' : 'Previsto'}:
            </td>
            <td
              className={`py-2 px-2.5 text-right font-mono text-sm ${
                activeLayoutTemplate === 'official'
                  ? 'text-blue-900'
                  : activeLayoutTemplate === 'minimalist'
                    ? 'text-slate-900'
                    : 'text-emerald-800'
              }`}
            >
              {formatEuro(Number(sampleCtx.importo))}
            </td>
          </tr>
        </tfoot>
      </table>

      {/* Payment Method & IBAN */}
      {(config.showPaymentMethod || config.showIbanOnReceipt) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded text-[10px] ${
            activeLayoutTemplate === 'minimalist'
              ? 'bg-white border-b border-slate-200 rounded-none px-0'
              : 'bg-slate-50 border border-slate-200'
          }`}
        >
          {config.showPaymentMethod && (
            <span>
              <strong>Pagamento:</strong> {sampleCtx.metodo_pagamento}
            </span>
          )}
          {config.showIbanOnReceipt && profile.iban && (
            <span className="font-mono">
              <strong>IBAN:</strong> {profile.iban}
            </span>
          )}
        </div>
      )}

      {/* Dynamic Footer Fields */}
      {resolvedFooterDynamic.length > 0 && (
        <div className="space-y-1">
          {resolvedFooterDynamic.map((fd, idx) => (
            <div key={idx} className="text-[10px] text-slate-700">
              <strong className="text-slate-900">{fd.label}:</strong> {fd.value}
            </div>
          ))}
        </div>
      )}

      {/* Legal Notice + Official Stamp Duty Box when official */}
      {config.showLegalNotice && config.legalTaxClause && (
        <div className="flex items-start gap-2.5">
          <div
            className={`flex-1 p-2.5 rounded text-[9.5px] text-slate-500 leading-relaxed ${
              activeLayoutTemplate === 'minimalist'
                ? 'bg-white border border-slate-200'
                : 'bg-slate-50 border border-slate-200'
            }`}
          >
            <strong>Nota fiscale ASD:</strong> {resolveDynamicTextPlaceholders(config.legalTaxClause, sampleCtx)}
          </div>
          {activeLayoutTemplate === 'official' && (
            <div className="w-28 shrink-0 p-2 border border-dashed border-blue-900/50 bg-blue-50/20 rounded text-center text-[8px] leading-tight text-blue-950 font-sans">
              <strong className="block uppercase">Spazio Bollo</strong>
              Esente o € 2,00 se sup. € 77,47
            </div>
          )}
        </div>
      )}

      {config.footerNotes && (
        <div className="text-[10px] text-slate-500 italic">
          {resolveDynamicTextPlaceholders(config.footerNotes, sampleCtx)}
        </div>
      )}

      {/* Signatures & Official Stamp Overlay Zone */}
      <div className="pt-5 pb-3 border-t border-slate-200 relative min-h-[115px] flex justify-between items-end">
        <div className="space-y-1 z-10">
          <div className="text-[10px] text-slate-500">Il Presidente / Legale Rappresentante:</div>
          <strong className="text-slate-900 text-xs block">{profile.president}</strong>
          <div className="h-10" />
        </div>

        {config.showQuietanzaLine && (
          <div className="text-right z-10">
            <div className="text-[10px] text-slate-500">
              {previewDocType === 'ricevuta' ? "Per quietanza dell'importo:" : 'Firma per presa visione:'}
            </div>
            <div className="h-9 border-b border-dashed border-slate-400 w-36 mt-2" />
          </div>
        )}

        {/* TRUE IMAGE OVERLAY LAYER (SVG Transform & Opacity matching PDF generator) */}
        {(config.showStamp && stampDataUrl) || (config.showSignature && signatureDataUrl) ? (
          <svg
            viewBox="0 0 520 120"
            aria-label="Anteprima Overlay Timbro e Firma PDF"
            className="pointer-events-none select-none absolute inset-0 w-full h-full overflow-visible z-20"
          >
            {config.showStamp && stampDataUrl && (
              <g
                transform={`translate(${
                  (stampOverlay.overlapMode === 'overlap_signature' ? 175 : 260) + stampOverlay.offsetX
                }, ${68 + stampOverlay.offsetY}) rotate(${stampOverlay.rotationDeg}) scale(${
                  stampOverlay.scalePercent / 100
                })`}
                opacity={stampOverlay.opacity}
              >
                <foreignObject x={-75} y={-38} width={150} height={76}>
                  <img src={stampDataUrl} alt="Overlay Timbro dell'ASD" className="w-full h-full object-contain" />
                </foreignObject>
              </g>
            )}

            {config.showSignature && signatureDataUrl && (
              <g
                transform={`translate(${88 + signatureOverlay.offsetX}, ${
                  76 + signatureOverlay.offsetY
                }) rotate(${signatureOverlay.rotationDeg}) scale(${signatureOverlay.scalePercent / 100})`}
                opacity={signatureOverlay.opacity}
              >
                <foreignObject x={-68} y={-26} width={136} height={52}>
                  <img
                    src={signatureDataUrl}
                    alt="Overlay Firma del Presidente"
                    className="w-full h-full object-contain"
                  />
                </foreignObject>
              </g>
            )}
          </svg>
        ) : null}
      </div>
    </div>
  );
}

/** Miniatura del modello di layout, dentro il pulsante di scelta (decorativa). */
export function LayoutThumbnail({ id }: { id: ReceiptLayoutTemplateId }): JSX.Element {
  const tpl = { id };
  return (
    <div
      aria-hidden="true"
      className={`w-full h-20 rounded-lg p-2.5 flex flex-col justify-between overflow-hidden ${
        tpl.id === 'official'
          ? 'bg-slate-50 border-2 border-double border-blue-900'
          : tpl.id === 'minimalist'
            ? 'bg-white border border-slate-200'
            : 'bg-slate-50 border border-slate-300'
      }`}
    >
      {tpl.id === 'standard' && (
        <>
          <div className="flex items-center justify-between border-b-2 border-slate-800 pb-1">
            <div className="space-y-0.5">
              <div className="w-16 h-2 bg-slate-800 rounded-xs" />
              <div className="w-10 h-1.5 bg-emerald-600 rounded-xs" />
            </div>
            <div className="px-1.5 py-0.5 bg-slate-900 text-white text-[7px] font-bold rounded-xs uppercase">
              RICEVUTA
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1 bg-white p-1 rounded-xs border border-slate-200">
            <div className="h-2 bg-slate-200 rounded-xs" />
            <div className="h-2 bg-slate-200 rounded-xs" />
          </div>
          <div className="flex items-center justify-between bg-slate-200/80 px-1.5 py-0.5 rounded-xs">
            <span className="text-[7px] font-bold text-slate-600">TABELLA</span>
            <span className="text-[7px] font-mono font-bold text-emerald-800">€ 120,00</span>
          </div>
        </>
      )}

      {tpl.id === 'minimalist' && (
        <>
          <div className="flex items-baseline justify-between border-b border-slate-200 pb-1">
            <div className="w-16 h-1.5 bg-slate-700 rounded-xs" />
            <span className="text-[7px] font-mono text-slate-500 uppercase tracking-wider">Eco-Print Minimal</span>
          </div>
          <div className="space-y-1 py-0.5">
            <div className="w-3/4 h-1.5 bg-slate-200 rounded-xs" />
            <div className="w-1/2 h-1.5 bg-slate-100 rounded-xs" />
          </div>
          <div className="flex items-center justify-between border-t border-slate-300 pt-1">
            <span className="text-[7px] text-slate-400">Zero sfondi pieni</span>
            <span className="text-[7px] font-mono font-bold text-slate-800">€ 120,00</span>
          </div>
        </>
      )}

      {tpl.id === 'official' && (
        <>
          <div className="text-center border-b border-blue-900/40 pb-1">
            <div className="text-[7px] font-serif font-bold text-blue-950 uppercase tracking-widest">
              ATTESTAZIONE UFFICIALE ASD
            </div>
            <div className="w-20 h-1 bg-blue-900/30 mx-auto mt-0.5 rounded-xs" />
          </div>
          <div className="bg-blue-900 text-white text-[6.5px] font-serif font-bold text-center py-0.5 rounded-xs uppercase tracking-wider">
            QUIETANZA FISCALE ART. 148 TUIR
          </div>
          <div className="flex items-center justify-between px-1">
            <span className="text-[6.5px] font-serif text-blue-950">Bollo & Cornice</span>
            <span className="text-[7px] font-mono font-bold text-blue-900">€ 120,00</span>
          </div>
        </>
      )}
    </div>
  );
}
