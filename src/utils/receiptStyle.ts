import { ShopSettings } from '../types';

export type ReceiptFontId = NonNullable<ShopSettings['receiptFontFamily']>;

export interface ReceiptFontOption {
  id: ReceiptFontId;
  label: string;
  cssFamily: string;
}

export const RECEIPT_FONT_OPTIONS: ReceiptFontOption[] = [
  {
    id: 'Tahoma',
    label: 'Tahoma — كلاسيكي واضح للطابعات الحرارية',
    cssFamily: "'Tahoma', 'Segoe UI', 'Arial', sans-serif",
  },
  {
    id: 'IBM Plex Sans Arabic',
    label: 'IBM Plex Arabic — خط التطبيق العصري',
    cssFamily: "'IBM Plex Sans Arabic', 'Tahoma', 'Segoe UI', sans-serif",
  },
  {
    id: 'Cairo',
    label: 'Cairo — خط عربي عريض وواضح',
    cssFamily: "'Cairo', 'Tahoma', 'Arial', sans-serif",
  },
  {
    id: 'Tajawal',
    label: 'Tajawal — خط عربي أنيق ومقروء',
    cssFamily: "'Tajawal', 'Tahoma', 'Arial', sans-serif",
  },
  {
    id: 'Segoe UI',
    label: 'Segoe UI — خط ويندوز القياسي',
    cssFamily: "'Segoe UI', 'Tahoma', 'Arial', sans-serif",
  },
  {
    id: 'Arial',
    label: 'Arial — خط قياسي عريض',
    cssFamily: "'Arial', 'Tahoma', sans-serif",
  },
  {
    id: 'Courier New',
    label: 'Courier New — خط أحادي المسافة',
    cssFamily: "'Courier New', 'Tahoma', monospace",
  },
];

export const DEFAULT_RECEIPT_TYPOGRAPHY = {
  receiptFontFamily: 'Tahoma' as ReceiptFontId,
  receiptFontWeight: 'normal' as 'normal' | 'bold',
  receiptFontScale: 1,
  receiptTitleSize: 16,
  receiptBodySize: 12,
  receiptTotalSize: 14,
  receiptMetaSize: 11,
  receiptLineHeight: 1.45,
  receiptPaddingX: 10,
  receiptDividerStyle: 'dashed' as 'dashed' | 'solid' | 'dotted',
  receiptHeaderAlign: 'center' as 'center' | 'right',
  receiptLogoHeight: 56,
  receiptBottomFeed: 34,
};

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export interface ResolvedReceiptStyle {
  is58mm: boolean;
  fontId: ReceiptFontId;
  fontFamily: string;
  forceBold: boolean;
  fontScale: number;
  lineHeight: number;
  paddingX: number;
  dividerStyle: 'dashed' | 'solid' | 'dotted';
  headerAlign: 'center' | 'right';
  logoHeight: number;
  bottomFeed: number;
  // CSS sizes (for live preview & HTML print)
  titlePx: number;
  subtitlePx: number;
  bodyPx: number;
  totalPx: number;
  metaPx: number;
  // Canvas dot sizes (for 203 DPI thermal raster image)
  canvasPadX: number;
  canvasLogoMaxH: number;
  canvasTitlePx: number;
  canvasSubtitlePx: number;
  canvasBodyPx: number;
  canvasTotalPx: number;
  canvasMetaPx: number;
}

export function resolveReceiptStyle(settings: ShopSettings): ResolvedReceiptStyle {
  const is58mm = settings.receiptWidth === '58mm';
  const fontId = (settings.receiptFontFamily || 'Tahoma') as ReceiptFontId;
  const matchedFont = RECEIPT_FONT_OPTIONS.find((f) => f.id === fontId) || RECEIPT_FONT_OPTIONS[0];

  const forceBold = settings.receiptFontWeight === 'bold';
  const fontScale = clamp(Number(settings.receiptFontScale ?? 1) || 1, 0.75, 1.8);
  const lineHeight = clamp(Number(settings.receiptLineHeight ?? 1.45) || 1.45, 1.1, 2.0);
  const paddingX = clamp(Number(settings.receiptPaddingX ?? 10) || 10, 2, 28);
  const dividerStyle = settings.receiptDividerStyle || 'dashed';
  const headerAlign = settings.receiptHeaderAlign || 'center';
  const logoHeight = clamp(Number(settings.receiptLogoHeight ?? 56) || 56, 28, 120);
  const bottomFeed = clamp(Number(settings.receiptBottomFeed ?? 34) || 34, 10, 90);

  const baseTitle = clamp(Number(settings.receiptTitleSize ?? 16) || 16, 12, 32);
  const baseBody = clamp(Number(settings.receiptBodySize ?? 12) || 12, 9, 24);
  const baseTotal = clamp(Number(settings.receiptTotalSize ?? 14) || 14, 11, 30);
  const baseMeta = clamp(Number(settings.receiptMetaSize ?? 11) || 11, 8, 20);

  const widthCssFactor = is58mm ? 0.88 : 1;
  const titlePx = Math.round(baseTitle * fontScale * widthCssFactor * 10) / 10;
  const subtitlePx = Math.round(Math.max(9, baseMeta) * fontScale * widthCssFactor * 10) / 10;
  const bodyPx = Math.round(baseBody * fontScale * widthCssFactor * 10) / 10;
  const totalPx = Math.round(baseTotal * fontScale * widthCssFactor * 10) / 10;
  const metaPx = Math.round(baseMeta * fontScale * widthCssFactor * 10) / 10;

  // Canvas 203 DPI logical width: 576 dots (80mm) vs 384 dots (58mm)
  const canvasFactor = is58mm ? 1.42 : 1.86;
  const canvasTitlePx = Math.round(baseTitle * fontScale * canvasFactor);
  const canvasSubtitlePx = Math.round(Math.max(10, baseMeta) * fontScale * canvasFactor);
  const canvasBodyPx = Math.round(baseBody * fontScale * canvasFactor);
  const canvasTotalPx = Math.round(baseTotal * fontScale * canvasFactor);
  const canvasMetaPx = Math.round(baseMeta * fontScale * canvasFactor);
  const canvasPadX = Math.round(paddingX * (is58mm ? 1.2 : 1.6));
  const canvasLogoMaxH = Math.round(logoHeight * (is58mm ? 1.35 : 1.7));

  return {
    is58mm,
    fontId,
    fontFamily: matchedFont.cssFamily,
    forceBold,
    fontScale,
    lineHeight,
    paddingX,
    dividerStyle,
    headerAlign,
    logoHeight,
    bottomFeed,
    titlePx,
    subtitlePx,
    bodyPx,
    totalPx,
    metaPx,
    canvasPadX,
    canvasLogoMaxH,
    canvasTitlePx,
    canvasSubtitlePx,
    canvasBodyPx,
    canvasTotalPx,
    canvasMetaPx,
  };
}
