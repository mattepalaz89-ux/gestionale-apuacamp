// Pacchetto E-2: modello dell'immagine del buono regalo (uno per associazione, come la tessera) e testi dei campi.
import type {
  AssociationProfile,
  GiftVoucher,
  GiftVoucherFieldId,
  GiftVoucherFieldPlacement,
  GiftVoucherTemplateConfig,
} from '../types';
import { formatCurrency, t } from '../i18n';
import { formatIsoToDisplay } from '../utils/dates';
import { voucherCode } from './giftVouchers';

export const VOUCHER_FIELD_IDS: readonly GiftVoucherFieldId[] = [
  'associationName',
  'title',
  'beneficiary',
  'value',
  'message',
  'code',
  'expiry',
];

const field = (
  id: GiftVoucherFieldId,
  xPercent: number,
  yPercent: number,
  fontSize: number,
  align: GiftVoucherFieldPlacement['align'] = 'center',
): GiftVoucherFieldPlacement => ({ id, visible: true, xPercent, yPercent, fontSize, color: '#ffffff', align });

export const DEFAULT_VOUCHER_TEMPLATE: GiftVoucherTemplateConfig = {
  baseColor: '#047857',
  backgroundOpacity: 0.9,
  showLogo: true,
  logoXPercent: 12,
  logoYPercent: 20,
  logoScalePercent: 100,
  titleText: t('vouchers.image.defaultTitle'),
  messageText: t('vouchers.image.defaultMessage'),
  fields: [
    field('associationName', 50, 7, 11),
    field('title', 50, 18, 26),
    field('beneficiary', 50, 40, 22),
    field('value', 50, 54, 32),
    field('message', 50, 72, 11),
    field('code', 6, 87, 11, 'left'),
    field('expiry', 94, 87, 11, 'right'),
  ],
};

/** Il modello dell'associazione, completato con i predefiniti (un campo per ogni id, nell'ordine di sempre). */
export function resolveVoucherTemplate(profile: AssociationProfile): GiftVoucherTemplateConfig {
  const saved = profile.giftVoucherTemplate;
  if (!saved) return DEFAULT_VOUCHER_TEMPLATE;
  const fields = DEFAULT_VOUCHER_TEMPLATE.fields.map((def) => {
    const own = (saved.fields ?? []).find((f) => f.id === def.id);
    return own ? { ...def, ...own } : def;
  });
  return { ...DEFAULT_VOUCHER_TEMPLATE, ...saved, fields };
}

export function updateVoucherField(
  config: GiftVoucherTemplateConfig,
  id: GiftVoucherFieldId,
  patch: Partial<Omit<GiftVoucherFieldPlacement, 'id'>>,
): GiftVoucherTemplateConfig {
  return { ...config, fields: config.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)) };
}

/** Testo di un campo dell'immagine per quel buono (vuoto = non si disegna). */
export function voucherFieldText(
  id: GiftVoucherFieldId,
  voucher: GiftVoucher,
  profile: AssociationProfile,
  config: GiftVoucherTemplateConfig,
): string {
  switch (id) {
    case 'title':
      return config.titleText.trim();
    case 'beneficiary':
      return voucher.beneficiaryName.trim();
    case 'code':
      return t('vouchers.image.code', { code: voucher.code });
    case 'value':
      return formatCurrency(voucher.amount);
    case 'expiry':
      return voucher.expiryDate ? t('vouchers.image.expiry', { date: formatIsoToDisplay(voucher.expiryDate) }) : '';
    case 'associationName':
      return (profile.name || '').trim();
    case 'message':
      return config.messageText.trim();
  }
}

/** Buono d'esempio per l'anteprima quando non ce n'è ancora nessuno. */
export function sampleVoucher(profile: AssociationProfile): GiftVoucher {
  const year = Number(profile.activeYear) || new Date().getFullYear();
  return {
    id: 'sample',
    code: voucherCode(1, year),
    year,
    progressive: 1,
    issueDate: `${year}-01-01`,
    amount: 50,
    buyerName: '',
    beneficiaryName: t('vouchers.image.sampleName'),
    status: 'attivo',
    uses: [],
  };
}
