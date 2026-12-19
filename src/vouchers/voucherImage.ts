// Pacchetto E-2: disegno del buono regalo su canvas (anteprima, PNG e PDF usano lo stesso codice).
import type { AssociationProfile, GiftVoucher, GiftVoucherTemplateConfig } from '../types';
import { t } from '../i18n';
import { downloadCanvasAsPdf, generateAsdEmblemDataUrl, loadImageElement } from '../utils/digitalCard';
import { resolveVoucherTemplate, voucherFieldText } from './voucherTemplate';

export const VOUCHER_W = 1020;
export const VOUCHER_H = 640;
const FONT_SCALE = 2; // come la tessera: grandezze dell'anteprima → canvas 1020 px

export async function renderVoucherToCanvas(
  voucher: GiftVoucher,
  profile: AssociationProfile,
  config: GiftVoucherTemplateConfig = resolveVoucherTemplate(profile),
): Promise<HTMLCanvasElement> {
  const W = VOUCHER_W;
  const H = VOUCHER_H;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // 1. Colore di base con una leggera sfumatura scura.
  ctx.fillStyle = config.baseColor || '#047857';
  ctx.fillRect(0, 0, W, H);
  const shade = ctx.createLinearGradient(0, 0, W, H);
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  // 2. Sfondo caricato (immagine o prima pagina del PDF).
  if (config.backgroundDataUrl) {
    const bg = await loadImageElement(config.backgroundDataUrl);
    if (bg) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.1, Math.min(1, config.backgroundOpacity ?? 0.9));
      ctx.drawImage(bg, 0, 0, W, H);
      ctx.restore();
    }
  }

  // 3. Cornice.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.restore();

  // 4. Stemma.
  const logoSrc =
    profile.logoImageDataUrl ||
    profile.stampImageDataUrl ||
    generateAsdEmblemDataUrl(profile.name, profile.affiliation);
  if (config.showLogo && logoSrc) {
    const logo = await loadImageElement(logoSrc);
    if (logo) {
      const size = 115 * ((config.logoScalePercent || 100) / 100);
      const cx = (config.logoXPercent / 100) * W;
      const cy = (config.logoYPercent / 100) * H;
      ctx.drawImage(logo, cx - size / 2, cy - size / 2, size, size);
    }
  }

  // 5. Testi.
  for (const f of config.fields) {
    if (!f.visible) continue;
    const text = voucherFieldText(f.id, voucher, profile, config);
    if (!text) continue;
    const px = Math.max(14, Math.round(f.fontSize * FONT_SCALE));
    const bold = f.id === 'title' || f.id === 'value' || f.id === 'beneficiary';
    ctx.save();
    ctx.textAlign = f.align || 'center';
    ctx.textBaseline = 'top';
    ctx.font = `${bold ? '800' : '600'} ${px}px Inter, Arial, sans-serif`;
    ctx.fillStyle = f.color || '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
    ctx.shadowBlur = 6;
    ctx.fillText(text, (f.xPercent / 100) * W, (f.yPercent / 100) * H, W - 60);
    ctx.restore();
  }
  return canvas;
}

const safeFileName = (voucher: GiftVoucher) =>
  t('vouchers.image.fileName', { code: voucher.code }).replace(/[^a-zA-Z0-9_-]/g, '_');

export async function exportVoucherPng(voucher: GiftVoucher, profile: AssociationProfile): Promise<void> {
  const canvas = await renderVoucherToCanvas(voucher, profile);
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `${safeFileName(voucher)}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Foglio A4 con il buono al centro e il bordo da ritagliare, come la tessera. */
export async function exportVoucherPdf(voucher: GiftVoucher, profile: AssociationProfile): Promise<void> {
  const card = await renderVoucherToCanvas(voucher, profile);
  const pageW = 1240;
  const pageH = 1754;
  const sheet = document.createElement('canvas');
  sheet.width = pageW;
  sheet.height = pageH;
  const ctx = sheet.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pageW, pageH);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText(
    t('vouchers.image.sheetTitle', { code: voucher.code, name: voucher.beneficiaryName }),
    90,
    110,
    pageW - 180,
  );
  ctx.fillStyle = '#475569';
  ctx.font = '20px Arial, sans-serif';
  ctx.fillText(profile.name || '', 90, 148, pageW - 180);

  const drawW = 920;
  const drawH = Math.round((drawW * VOUCHER_H) / VOUCHER_W);
  const x = Math.round((pageW - drawW) / 2);
  const y = 210;
  ctx.save();
  ctx.strokeStyle = '#94a3b8';
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 10, y - 10, drawW + 20, drawH + 20);
  ctx.restore();
  ctx.drawImage(card, x, y, drawW, drawH);
  downloadCanvasAsPdf(sheet, `${safeFileName(voucher)}.pdf`);
}
