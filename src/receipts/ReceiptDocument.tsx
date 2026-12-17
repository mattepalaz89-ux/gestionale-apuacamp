// Pacchetto D-7 — il documento stampabile della finestra di emissione (ricevuta, preventivo, sollecito).
// IMITA IL PDF STAMPATO: colori, caratteri e misure sono quelli del documento, non dell'interfaccia; per questo
// il file non è nell'elenco del controllo di stile (src/ui/convertedFiles.ts). Spostato così com'era da
// ReceiptModal.tsx; i conti e i dati arrivano già pronti dalla finestra.
import type { JSX } from 'react';
import type { AssociationProfile, ImageOverlayConfig, ReceiptLineItem, ReceiptTemplateConfig } from '../types';
import { formatEuro } from '../utils/finance';
import { formatIsoToDisplay } from '../utils/dates';
import { resolveDynamicTextPlaceholders, type ReceiptPlaceholderContext } from '../utils/formAndReceiptTemplates';
import type { ReceiptDocType } from './receiptIssue';

export interface ResolvedReceiptField {
  label: string;
  value: string;
}

export interface ReceiptDocumentProps {
  config: ReceiptTemplateConfig;
  profile: AssociationProfile;
  docType: ReceiptDocType;
  badgeTitle: string;
  receiptNumber: string;
  docDate: string;
  placeholderCtx: ReceiptPlaceholderContext;
  childName: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string;
  parentFiscalCode: string;
  address: string;
  insuranceType: string;
  memberCardNumber?: string;
  selectedItems: ReceiptLineItem[];
  receiptTotals: { grossTotal: number; discountAmount: number; voucherApplied: number; netTotal: number };
  discountLabel: string;
  customPaymentMethod: string;
  finalNetAmount: number;
  resolvedHeaderDynamic: ResolvedReceiptField[];
  resolvedTableDynamic: ResolvedReceiptField[];
  resolvedFooterDynamic: ResolvedReceiptField[];
  stampDataUrl?: string;
  signatureDataUrl?: string;
  stampOverlay: ImageOverlayConfig;
  signatureOverlay: ImageOverlayConfig;
}

export function ReceiptDocument(props: ReceiptDocumentProps): JSX.Element {
  const {
    config,
    profile,
    docType,
    badgeTitle,
    receiptNumber,
    docDate,
    placeholderCtx,
    childName,
    parentName,
    parentEmail,
    parentPhone,
    parentFiscalCode,
    address,
    insuranceType,
    memberCardNumber,
    selectedItems,
    receiptTotals,
    discountLabel,
    customPaymentMethod,
    finalNetAmount,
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
      id="printable-receipt"
      data-layout-template={config.layoutTemplate || 'standard'}
      className={`rounded-xl p-8 bg-white text-slate-900 text-xs space-y-5 shadow-xs relative overflow-hidden ${
        (config.layoutTemplate || 'standard') === 'official'
          ? 'border-4 border-double border-blue-900 font-serif'
          : (config.layoutTemplate || 'standard') === 'minimalist'
            ? 'border border-slate-200 font-sans'
            : 'border border-slate-300 font-sans'
      }`}
    >
      {/* Header Association */}
      {(config.layoutTemplate || 'standard') === 'official' ? (
        <div className="text-center border-b-2 border-blue-900 pb-4 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-widest text-blue-900">{profile.legalType}</div>
          <h2 className="text-lg font-extrabold tracking-wide uppercase text-slate-900">{profile.name}</h2>
          {config.showFiscalCodeAsd && (
            <p className="text-[11px] text-slate-600">
              Sede Legale: {profile.address} • C.F. ASD: <strong>{profile.fiscalCode}</strong>
            </p>
          )}
          {config.showAffiliation && <p className="text-[11px] text-blue-950 font-semibold">{profile.affiliation}</p>}
          <div className="pt-2">
            <div className="bg-blue-900 text-white py-1.5 px-4 rounded-xs text-[11px] font-bold uppercase tracking-widest flex items-center justify-between">
              <span>{badgeTitle}</span>
              <span className="font-mono">
                Prot. N° {receiptNumber} del {formatIsoToDisplay(docDate)}
              </span>
            </div>
          </div>
        </div>
      ) : (config.layoutTemplate || 'standard') === 'minimalist' ? (
        <div className="flex justify-between items-baseline border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900">{profile.name}</h2>
            <p className="text-[11px] text-slate-500">
              {profile.legalType}
              {config.showFiscalCodeAsd ? ` · C.F. ${profile.fiscalCode}` : ''}
            </p>
            {config.showAffiliation && <p className="text-[10px] text-slate-400">{profile.affiliation}</p>}
          </div>
          <div className="text-right">
            <span className="inline-block pb-0.5 text-xs font-bold uppercase tracking-widest text-slate-800 border-b border-slate-900">
              {badgeTitle}
            </span>
            <div className="font-mono text-slate-500 text-[11px] mt-1.5">
              #{receiptNumber} · {formatIsoToDisplay(docDate)}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
          <div>
            <h2 className="text-base font-extrabold tracking-tight uppercase text-slate-900">{profile.name}</h2>
            <p className="text-[11px] font-semibold text-emerald-800">{profile.legalType}</p>
            {config.showFiscalCodeAsd && (
              <p className="text-[11px] text-slate-600">
                C.F. {profile.fiscalCode} | {profile.address}
              </p>
            )}
            {config.showAffiliation && <p className="text-[11px] text-slate-500">{profile.affiliation}</p>}
            <p className="text-[10px] text-slate-400 mt-0.5">
              {profile.email} {profile.phone ? `• Tel. ${profile.phone}` : ''}
            </p>
          </div>
          <div className="text-right">
            <span className="inline-block px-2.5 py-1 text-xs font-bold uppercase tracking-wider rounded-md bg-slate-900 text-white">
              {badgeTitle}
            </span>
            <div className="font-mono text-slate-600 text-[11px] mt-2">
              N°: <span className="font-bold text-slate-900">{receiptNumber}</span>
            </div>
            <div className="font-mono text-slate-600 text-[11px]">Data: {formatIsoToDisplay(docDate)}</div>
          </div>
        </div>
      )}

      {/* Intestatario / Socio + Dynamic Header Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
        <div>
          <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">
            Dati Partecipante / Tesserato:
          </span>
          <div className="font-bold text-slate-900 text-sm">{childName}</div>
          {config.showMemberAddress && <div className="text-[11px] text-slate-600 mt-0.5">Indirizzo: {address}</div>}
          {config.showCardNumberAndInsurance && (
            <div className="text-[11px] text-slate-600">
              Tessera Associativa:{' '}
              <span className="font-mono font-bold">{memberCardNumber || 'In corso di rilascio'}</span> ({insuranceType}
              )
            </div>
          )}
        </div>

        <div>
          <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">
            Genitore o Tutore / Intestatario Quietanza:
          </span>
          <div className="font-bold text-slate-800 text-sm">{parentName}</div>
          {config.showParentFiscalCode && (
            <div className="font-mono text-[11px] text-slate-600 mt-0.5">
              C.F.: {parentFiscalCode || 'Registrato agli atti'}
            </div>
          )}
          {config.showParentContact && (parentEmail || parentPhone) && (
            <div className="text-[11px] text-slate-600">{[parentEmail, parentPhone].filter(Boolean).join(' • ')}</div>
          )}
        </div>

        {resolvedHeaderDynamic.length > 0 && (
          <div className="sm:col-span-2 pt-2 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {resolvedHeaderDynamic.map((df, idx) => (
              <div key={idx} className="text-[11px] text-slate-700">
                <strong className="text-slate-900">{df.label}:</strong> {df.value}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Intro Declaration */}
      {config.showIntroDeclaration !== false && config.introDeclarationText && (
        <div className="text-xs text-slate-700 leading-relaxed bg-emerald-50/40 p-3 rounded-lg border border-emerald-100">
          {resolveDynamicTextPlaceholders(config.introDeclarationText, placeholderCtx)}
        </div>
      )}

      {/* Description & Multi-Item Table with Discount & Voucher Deductions */}
      <div className="space-y-2">
        <table className="w-full border-collapse border border-slate-200 text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
              <th className="py-2.5 px-3 text-left">Descrizione della prestazione istituzionale</th>
              <th className="py-2.5 px-3 text-right w-32">Importo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {selectedItems.map((item, idx) => (
              <tr key={item.id}>
                <td className="py-3 px-3">
                  <div className="font-bold text-slate-900">{item.title}</div>
                  {item.subtitle && <div className="text-[11px] text-slate-500 mt-0.5">{item.subtitle}</div>}
                  {idx === 0 && config.activityDescriptionSubtext && (
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      {resolveDynamicTextPlaceholders(config.activityDescriptionSubtext, placeholderCtx)}
                    </div>
                  )}
                </td>
                <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 text-sm tabular-nums">
                  {formatEuro(item.amount)}
                </td>
              </tr>
            ))}

            {receiptTotals.discountAmount > 0 && (
              <tr className="bg-indigo-50/60">
                <td className="py-2 px-3 text-[11px] font-bold text-indigo-900">
                  Sconto / Copertura Quota: {discountLabel || 'Agevolazione / Riduzione applicata'}
                </td>
                <td className="py-2 px-3 text-right font-mono font-bold text-indigo-800 tabular-nums">
                  - {formatEuro(receiptTotals.discountAmount)}
                </td>
              </tr>
            )}

            {receiptTotals.voucherApplied > 0 && (
              <tr className="bg-violet-50/60">
                <td className="py-2 px-3 text-[11px] font-bold text-violet-900">
                  Compensazione mediante Buono Spesa Attività Socio
                </td>
                <td className="py-2 px-3 text-right font-mono font-bold text-violet-800 tabular-nums">
                  - {formatEuro(receiptTotals.voucherApplied)}
                </td>
              </tr>
            )}

            {resolvedTableDynamic.map((row, idx) => (
              <tr key={`dyn-tr-${idx}`} className="bg-slate-50/60">
                <td className="py-2 px-3 text-[11px] text-slate-700" colSpan={2}>
                  <span className="font-bold text-slate-800">{row.label}:</span> <span>{row.value}</span>
                </td>
              </tr>
            ))}

            {config.customLines.map((line) => (
              <tr key={line.id} className="bg-slate-50/40">
                <td className="py-2 px-3 text-[11px] text-slate-700" colSpan={2}>
                  <span className="font-bold text-slate-800">{line.label}:</span>{' '}
                  <span>{resolveDynamicTextPlaceholders(line.value, placeholderCtx)}</span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 font-bold border-t-2 border-slate-900">
              <td className="py-2.5 px-3 text-right uppercase text-[11px]">
                Totale Netto {docType === 'ricevuta' ? 'Versato' : 'Previsto'}:
              </td>
              <td className="py-2.5 px-3 text-right font-mono text-base text-emerald-800 tabular-nums">
                {formatEuro(finalNetAmount)}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Payment Method & IBAN info */}
        {(config.showPaymentMethod || config.showIbanOnReceipt) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 rounded-lg border border-slate-200 text-[11px] text-slate-700">
            {config.showPaymentMethod && (
              <div>
                <span className="font-bold text-slate-800">Modalità di pagamento:</span>{' '}
                <span className="font-mono">{customPaymentMethod}</span>
              </div>
            )}
            {config.showIbanOnReceipt && profile.iban && (
              <div>
                <span className="font-bold text-slate-800">Coordinate IBAN ASD:</span>{' '}
                <span className="font-mono">{profile.iban}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Dynamic Footer Fields */}
      {resolvedFooterDynamic.length > 0 && (
        <div className="space-y-1">
          {resolvedFooterDynamic.map((fd, idx) => (
            <div key={idx} className="text-[11px] text-slate-700">
              <strong className="text-slate-900">{fd.label}:</strong> {fd.value}
            </div>
          ))}
        </div>
      )}

      {/* Legal Fiscal Exemption Text (Art. 148 TUIR) */}
      {config.showLegalNotice && config.legalTaxClause && (
        <div className="p-3 bg-slate-50 rounded-lg text-[10px] text-slate-500 leading-relaxed border border-slate-200">
          <strong>Nota fiscale e legale per ASD:</strong>{' '}
          {resolveDynamicTextPlaceholders(config.legalTaxClause, placeholderCtx)}
        </div>
      )}

      {config.footerNotes && (
        <div className="text-[11px] text-slate-600 italic">
          {resolveDynamicTextPlaceholders(config.footerNotes, placeholderCtx)}
        </div>
      )}

      {/* Signatures & Official Stamp Overlay Area */}
      <div className="pt-5 pb-3 flex flex-wrap justify-between items-end gap-6 text-xs text-slate-700 border-t border-slate-200 relative min-h-[120px]">
        <div className="space-y-1 z-10">
          <div className="text-[11px] text-slate-500">Il Presidente / Legale Rappresentante:</div>
          <strong className="text-slate-900 text-sm block">{profile.president}</strong>
          <div className="h-10" />
        </div>

        {config.showQuietanzaLine && (
          <div className="text-right z-10">
            <div className="text-[11px] text-slate-500">
              {docType === 'ricevuta' ? "Per quietanza dell'importo:" : 'Firma per presa visione:'}
            </div>
            <div className="h-9 border-b border-dashed border-slate-400 w-44 mt-2"></div>
          </div>
        )}

        {/* OVERLAY SOPRA IL DOCUMENTO PDF GENERATO (Timbro dell'ASD & Firma del Presidente in Base64) */}
        {(config.showStamp && stampDataUrl) || (config.showSignature && signatureDataUrl) ? (
          <svg
            viewBox="0 0 640 120"
            aria-label="Overlay Timbro e Firma PDF"
            className="pointer-events-none select-none absolute inset-0 w-full h-full overflow-visible z-20"
          >
            {config.showStamp && stampDataUrl && (
              <g
                transform={`translate(${
                  (stampOverlay.overlapMode === 'overlap_signature' ? 210 : 320) + stampOverlay.offsetX
                }, ${68 + stampOverlay.offsetY}) rotate(${stampOverlay.rotationDeg}) scale(${
                  stampOverlay.scalePercent / 100
                })`}
                opacity={stampOverlay.opacity}
              >
                <foreignObject x={-85} y={-42} width={170} height={84}>
                  <img src={stampDataUrl} alt="Overlay Timbro dell'ASD" className="w-full h-full object-contain" />
                </foreignObject>
              </g>
            )}

            {config.showSignature && signatureDataUrl && (
              <g
                transform={`translate(${105 + signatureOverlay.offsetX}, ${
                  76 + signatureOverlay.offsetY
                }) rotate(${signatureOverlay.rotationDeg}) scale(${signatureOverlay.scalePercent / 100})`}
                opacity={signatureOverlay.opacity}
              >
                <foreignObject x={-75} y={-28} width={150} height={56}>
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
