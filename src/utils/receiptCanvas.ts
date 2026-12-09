import { DayClosure, SaleRecord, ShopSettings } from '../types';
import {
  formatCurrency,
  formatDateTime,
  formatWeightGrams,
  paymentMethodLabel,
} from './format';
import { resolveReceiptStyle } from './receiptStyle';
import { getSaleTenderAmounts, serviceModeLabel } from './salePayments';

const receiptPaymentLabel = (sale: SaleRecord) => {
  if (!sale.paymentBreakdown) return paymentMethodLabel(sale.paymentMethod);
  const tender = getSaleTenderAmounts(sale);
  return (['cash', 'vodafone', 'instapay'] as const)
    .filter((method) => tender[method] > 0)
    .map((method) => `${paymentMethodLabel(method)} ${formatCurrency(tender[method])}`)
    .join(' · ') || paymentMethodLabel(sale.paymentMethod);
};

export interface RenderedReceiptImage {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
}

async function ensureFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.ready) return;
  await Promise.race([
    document.fonts.ready.then(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, 350)),
  ]);
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const clean = para.trim();
    if (!clean) continue;
    const words = clean.split(/\s+/);
    let current = '';

    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

type DrawOp = (ctx: CanvasRenderingContext2D) => void;

interface BuilderConfig {
  is58mm: boolean;
  fontFamily: string;
  lineHeightFactor: number;
  padX: number;
  bottomFeed: number;
  forceBold: boolean;
}

class ReceiptCanvasBuilder {
  private readonly is58mm: boolean;
  private readonly logicalWidth: number;
  private readonly padX: number;
  private readonly fontFamily: string;
  private readonly lineHeightFactor: number;
  private readonly bottomFeed: number;
  private readonly forceBold: boolean;
  private readonly scale = 2;
  private y: number;
  private ops: DrawOp[] = [];
  private measureCtx: CanvasRenderingContext2D;

  constructor(config: BuilderConfig) {
    this.is58mm = config.is58mm;
    // Native 203 DPI thermal widths: 80mm = 576 dots, 58mm = 384 dots
    this.logicalWidth = config.is58mm ? 384 : 576;
    this.padX = Math.max(6, Math.min(48, config.padX));
    this.fontFamily = config.fontFamily;
    this.lineHeightFactor = config.lineHeightFactor;
    this.bottomFeed = config.bottomFeed;
    this.forceBold = config.forceBold;
    this.y = 14;

    const c = document.createElement('canvas');
    c.width = 10;
    c.height = 10;
    const ctx = c.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }
    this.measureCtx = ctx;
  }

  get contentWidth(): number {
    return this.logicalWidth - this.padX * 2;
  }

  get rightEdge(): number {
    return this.logicalWidth - this.padX;
  }

  get leftEdge(): number {
    return this.padX;
  }

  private buildFont(fontSize: number, bold: boolean): string {
    const isBold = bold || this.forceBold;
    return `${isBold ? 'bold ' : ''}${fontSize}px ${this.fontFamily}`;
  }

  addHeaderLogo(
    img: HTMLImageElement,
    maxHeight: number,
    align: 'center' | 'right' = 'center'
  ) {
    const maxWidth = this.contentWidth * 0.65;
    const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
    const drawW = Math.round(img.width * ratio);
    const drawH = Math.round(img.height * ratio);
    const x =
      align === 'right'
        ? this.rightEdge - drawW
        : Math.round((this.logicalWidth - drawW) / 2);
    const drawY = this.y;

    this.ops.push((ctx) => {
      ctx.drawImage(img, x, drawY, drawW, drawH);
    });
    this.y += drawH + 10;
  }

  addAlignedText(
    text: string,
    fontSize: number,
    align: 'center' | 'right',
    bold = false,
    gapAfter = 4
  ) {
    if (align === 'right') {
      this.addRightText(text, fontSize, bold, gapAfter);
    } else {
      this.addCenteredText(text, fontSize, bold, gapAfter);
    }
  }

  addCenteredText(text: string, fontSize: number, bold = false, gapAfter = 4) {
    if (!text.trim()) return;
    const font = this.buildFont(fontSize, bold);
    this.measureCtx.font = font;
    const lines = wrapText(this.measureCtx, text, this.contentWidth);
    const lineHeight = Math.round(fontSize * this.lineHeightFactor);
    const startY = this.y;
    const centerX = this.logicalWidth / 2;

    this.ops.push((ctx) => {
      ctx.font = font;
      ctx.fillStyle = '#000000';
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      lines.forEach((line, idx) => {
        ctx.fillText(line, centerX, startY + idx * lineHeight);
      });
    });

    this.y += lines.length * lineHeight + gapAfter;
  }

  addRightText(text: string, fontSize: number, bold = false, gapAfter = 4) {
    if (!text.trim()) return;
    const font = this.buildFont(fontSize, bold);
    this.measureCtx.font = font;
    const lines = wrapText(this.measureCtx, text, this.contentWidth);
    const lineHeight = Math.round(fontSize * this.lineHeightFactor);
    const startY = this.y;
    const x = this.rightEdge;

    this.ops.push((ctx) => {
      ctx.font = font;
      ctx.fillStyle = '#000000';
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      lines.forEach((line, idx) => {
        ctx.fillText(line, x, startY + idx * lineHeight);
      });
    });

    this.y += lines.length * lineHeight + gapAfter;
  }

  addKeyValueRow(
    rightText: string,
    leftText: string,
    fontSize: number,
    bold = false,
    gapAfter = 6
  ) {
    const font = this.buildFont(fontSize, bold);
    const lineHeight = Math.round(fontSize * this.lineHeightFactor);
    const drawY = this.y;
    const rightX = this.rightEdge;
    const leftX = this.leftEdge;

    this.ops.push((ctx) => {
      ctx.font = font;
      ctx.fillStyle = '#000000';
      ctx.direction = 'rtl';
      ctx.textBaseline = 'top';

      if (rightText) {
        ctx.textAlign = 'right';
        ctx.fillText(rightText, rightX, drawY);
      }

      if (leftText) {
        ctx.textAlign = 'left';
        ctx.fillText(leftText, leftX, drawY);
      }
    });

    this.y += lineHeight + gapAfter;
  }

  addThreeColumnRow(
    colRight: string,
    colCenter: string,
    colLeft: string,
    fontSize: number,
    bold = false,
    subRight?: string,
    subFontSize?: number
  ) {
    const font = this.buildFont(fontSize, bold);
    this.measureCtx.font = font;

    const rightMaxW = Math.round(this.contentWidth * 0.52);
    const rightLines = wrapText(this.measureCtx, colRight, rightMaxW);
    const lineHeight = Math.round(fontSize * this.lineHeightFactor);

    const subSize = subFontSize || Math.max(12, fontSize - 3);
    const subFont = this.buildFont(subSize, false);
    const subLines = subRight
      ? (() => {
          this.measureCtx.font = subFont;
          return wrapText(this.measureCtx, subRight, rightMaxW);
        })()
      : [];
    const subLineHeight = Math.round(subSize * Math.max(1.2, this.lineHeightFactor - 0.05));

    const startY = this.y;
    const rightX = this.rightEdge;
    const centerX = this.leftEdge + Math.round(this.contentWidth * 0.34);
    const leftX = this.leftEdge;

    this.ops.push((ctx) => {
      ctx.font = font;
      ctx.fillStyle = '#000000';
      ctx.direction = 'rtl';
      ctx.textBaseline = 'top';

      ctx.textAlign = 'right';
      rightLines.forEach((line, idx) => {
        ctx.fillText(line, rightX, startY + idx * lineHeight);
      });

      ctx.textAlign = 'center';
      ctx.fillText(colCenter, centerX, startY);

      ctx.textAlign = 'left';
      ctx.fillText(colLeft, leftX, startY);

      if (subLines.length > 0) {
        const subY = startY + rightLines.length * lineHeight + 1;
        ctx.font = subFont;
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'right';
        subLines.forEach((line, idx) => {
          ctx.fillText(line, rightX, subY + idx * subLineHeight);
        });
      }
    });

    const totalTextHeight =
      Math.max(1, rightLines.length) * lineHeight +
      (subLines.length > 0 ? subLines.length * subLineHeight + 2 : 0);

    this.y += totalTextHeight + 8;
  }

  addDivider(style: 'dashed' | 'solid' | 'dotted' = 'dashed', thickness = 1.5) {
    this.y += 4;
    const lineY = this.y;
    const leftX = this.leftEdge;
    const rightX = this.rightEdge;

    this.ops.push((ctx) => {
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = thickness;
      if (style === 'dashed') {
        ctx.setLineDash([7, 5]);
      } else if (style === 'dotted') {
        ctx.setLineDash([2, 4]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.moveTo(leftX, lineY);
      ctx.lineTo(rightX, lineY);
      ctx.stroke();
      ctx.restore();
    });

    this.y += 10;
  }

  render(
    watermarkImg?: HTMLImageElement | null,
    watermarkOpacity = 0.09
  ): RenderedReceiptImage {
    // Generous bottom feed padding so thermal auto-cutter never clips footer
    const totalHeight = this.y + this.bottomFeed;
    const canvas = document.createElement('canvas');
    canvas.width = this.logicalWidth * this.scale;
    canvas.height = totalHeight * this.scale;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { dataUrl: '', widthMm: this.is58mm ? 54 : 74, heightMm: 100 };
    }

    ctx.scale(this.scale, this.scale);

    // Pure white thermal paper background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, this.logicalWidth, totalHeight);

    // Optional faint watermark logo
    if (watermarkImg) {
      const maxW = this.contentWidth * 0.72;
      const maxH = totalHeight * 0.55;
      const ratio = Math.min(maxW / watermarkImg.width, maxH / watermarkImg.height, 1);
      const drawW = Math.round(watermarkImg.width * ratio);
      const drawH = Math.round(watermarkImg.height * ratio);
      const x = Math.round((this.logicalWidth - drawW) / 2);
      const y = Math.round((totalHeight - drawH) / 2);

      ctx.save();
      ctx.globalAlpha = Math.max(0.03, Math.min(0.3, watermarkOpacity));
      ctx.drawImage(watermarkImg, x, y, drawW, drawH);
      ctx.restore();
    }

    // Crisp jet-black ink drawing operations
    for (const op of this.ops) {
      op(ctx);
    }

    const widthMm = this.is58mm ? 54 : 74;
    const heightMm = Math.max(45, Math.ceil((totalHeight / this.logicalWidth) * widthMm) + 4);

    return {
      dataUrl: canvas.toDataURL('image/png'),
      widthMm,
      heightMm,
    };
  }
}

export async function renderSaleReceiptImage(
  sale: SaleRecord,
  settings: ShopSettings
): Promise<RenderedReceiptImage> {
  await ensureFontsReady();
  const style = resolveReceiptStyle(settings);
  const b = new ReceiptCanvasBuilder({
    is58mm: style.is58mm,
    fontFamily: style.fontFamily,
    lineHeightFactor: style.lineHeight,
    padX: style.canvasPadX,
    bottomFeed: style.bottomFeed,
    forceBold: style.forceBold,
  });

  const titleSize = style.canvasTitlePx;
  const subSize = style.canvasSubtitlePx;
  const bodySize = style.canvasBodyPx;
  const smallSize = style.canvasMetaPx;
  const totalSize = style.canvasTotalPx;

  const logoImg = settings.logoDataUrl ? await loadImage(settings.logoDataUrl) : null;
  const showHeaderLogo = Boolean(logoImg) && settings.logoInReceiptHeader !== false;
  const showBgLogo = Boolean(logoImg) && Boolean(settings.logoInReceiptBg);
  const showSubtitle = settings.receiptShowShopSubtitle !== false && Boolean(settings.shopSubtitle?.trim());
  const showAddress = settings.receiptShowAddress !== false && Boolean(settings.address?.trim());
  const showPhone = settings.receiptShowPhone !== false && Boolean(settings.phone?.trim());
  const showInvoiceNo = settings.receiptShowInvoiceNo !== false;
  const showDate = settings.receiptShowDate !== false;
  const showPayment = settings.receiptShowPaymentMethod !== false;
  const showCustomer = settings.receiptShowCustomer !== false && Boolean(sale.customerName);
  const showUnitPrices = Boolean(settings.receiptShowUnitPrices);
  const showRoastAndNotes = settings.receiptShowRoastAndNotes !== false;
  const showDiscount = settings.receiptShowDiscount !== false;
  const showFooter = settings.receiptShowFooter !== false && Boolean(settings.receiptFooter?.trim());

  if (showHeaderLogo && logoImg) {
    b.addHeaderLogo(logoImg, style.canvasLogoMaxH, style.headerAlign);
  }

  b.addAlignedText(settings.shopName, titleSize, style.headerAlign, true, 4);
  if (showSubtitle && settings.shopSubtitle) {
    b.addAlignedText(settings.shopSubtitle, subSize, style.headerAlign, false, 3);
  }
  if (showAddress && settings.address) {
    b.addAlignedText(settings.address, smallSize, style.headerAlign, false, 3);
  }
  if (showPhone && settings.phone) {
    b.addAlignedText(`هاتف: ${settings.phone}`, smallSize, style.headerAlign, false, 3);
  }
  if (settings.receiptInvoiceTitle?.trim()) {
    b.addAlignedText(settings.receiptInvoiceTitle, subSize, style.headerAlign, true, 3);
  }
  if (settings.receiptHeaderNote?.trim()) {
    b.addDivider('dotted', 1);
    b.addAlignedText(settings.receiptHeaderNote, smallSize, style.headerAlign, true, 2);
  }

  b.addDivider(style.dividerStyle, 2);

  if (showInvoiceNo || showPayment) {
    b.addKeyValueRow(
      showInvoiceNo ? `فاتورة #${sale.receiptNo}` : '',
      showPayment ? `الدفع: ${receiptPaymentLabel(sale)}` : '',
      smallSize,
      true,
      4
    );
  }

  if (sale.tableNumber || sale.serviceMode) {
    b.addRightText(`${sale.tableNumber ? `ترابيزة ${sale.tableNumber}` : ''}${sale.tableNumber && sale.serviceMode ? ' · ' : ''}${sale.serviceMode ? serviceModeLabel(sale.serviceMode) : ''}`, smallSize, true, 3);
  }

  if (showDate) {
    b.addRightText(`التاريخ: ${formatDateTime(sale.timestamp)}`, smallSize, false, 3);
  }
  if (showCustomer && sale.customerName) {
    b.addRightText(`العميل: ${sale.customerName}`, smallSize, true, 3);
  }

  b.addDivider('solid', 2);
  b.addThreeColumnRow('الصنف', 'الكمية', 'الإجمالي', smallSize, true);
  b.addDivider('solid', 1.5);

  sale.items.forEach((item, index) => {
    const nameParts = [
      item.name,
      showRoastAndNotes && item.roast ? `(${item.roast})` : '',
      showRoastAndNotes && item.note ? `- سكر ${item.note}` : '',
      showRoastAndNotes && item.grind ? `- طحن ${item.grind}` : '',
      showRoastAndNotes && item.serviceMode ? `- ${serviceModeLabel(item.serviceMode)}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const qtyLabel =
      item.mode === 'weight' && item.weightGrams
        ? `${formatWeightGrams(item.weightGrams)}${item.qty > 1 ? ` ×${item.qty}` : ''}`
        : `${item.qty}`;

    const subPrice =
      showUnitPrices && item.mode !== 'weight'
        ? `سعر الوحدة: ${formatCurrency(item.unitPrice)}`
        : undefined;

    b.addThreeColumnRow(
      nameParts,
      qtyLabel,
      formatCurrency(item.lineTotal),
      bodySize,
      true,
      subPrice,
      Math.max(12, smallSize - 1)
    );

    if (index < sale.items.length - 1) {
      b.addDivider('dotted', 1);
    }
  });

  b.addDivider('solid', 2);

  const subtotal = sale.items.reduce((sum, item) => sum + item.lineTotal, 0);
  const discount = sale.discount ?? 0;

  if (showDiscount && discount > 0) {
    b.addKeyValueRow('المجموع قبل الخصم', formatCurrency(subtotal), smallSize, false, 4);
    b.addKeyValueRow('الخصم', `-${formatCurrency(discount)}`, smallSize, false, 6);
  }

  b.addKeyValueRow('الإجمالي', formatCurrency(sale.total), totalSize, true, 6);

  if (sale.paymentMethod === 'credit') {
    b.addKeyValueRow('المدفوع الآن', formatCurrency(sale.paidNow), bodySize, false, 4);
    b.addKeyValueRow('المتبقي آجل', formatCurrency(sale.creditRemaining), bodySize, true, 4);
  }

  if (sale.note?.trim()) {
    b.addDivider('dotted', 1);
    b.addRightText(`ملاحظة: ${sale.note}`, smallSize, false, 4);
  }

  if (showFooter && settings.receiptFooter) {
    b.addDivider(style.dividerStyle, 2);
    b.addCenteredText(settings.receiptFooter, smallSize, true, 4);
  }

  return b.render(showBgLogo ? logoImg : null, settings.logoReceiptBgOpacity ?? 0.09);
}

export async function renderClosureReceiptImage(
  closure: DayClosure,
  settings: ShopSettings
): Promise<RenderedReceiptImage> {
  await ensureFontsReady();
  const style = resolveReceiptStyle(settings);
  const b = new ReceiptCanvasBuilder({
    is58mm: style.is58mm,
    fontFamily: style.fontFamily,
    lineHeightFactor: style.lineHeight,
    padX: style.canvasPadX,
    bottomFeed: style.bottomFeed,
    forceBold: style.forceBold,
  });

  const titleSize = style.canvasTitlePx;
  const subSize = style.canvasTotalPx;
  const bodySize = style.canvasBodyPx;
  const smallSize = style.canvasMetaPx;

  const logoImg = settings.logoDataUrl ? await loadImage(settings.logoDataUrl) : null;
  const showHeaderLogo = Boolean(logoImg) && settings.logoInReceiptHeader !== false;
  const showBgLogo = Boolean(logoImg) && Boolean(settings.logoInReceiptBg);

  if (showHeaderLogo && logoImg) {
    b.addHeaderLogo(logoImg, style.canvasLogoMaxH, style.headerAlign);
  }

  b.addAlignedText(settings.shopName, titleSize, style.headerAlign, true, 4);
  b.addAlignedText('ورقة تقفيل اليوم', subSize, style.headerAlign, true, 4);
  b.addAlignedText(formatDateTime(closure.closedAt), smallSize, style.headerAlign, false, 4);

  b.addDivider(style.dividerStyle, 2);

  b.addKeyValueRow('عدد الفواتير', String(closure.salesCount), bodySize, true, 5);
  b.addKeyValueRow('إجمالي المبيعات', formatCurrency(closure.totalSales), bodySize, true, 5);
  b.addKeyValueRow('مبيعات كاش', formatCurrency(closure.cashSales), bodySize, false, 4);
  b.addKeyValueRow('فودافون كاش', formatCurrency(closure.vodafoneSales), bodySize, false, 4);
  b.addKeyValueRow('إنستا باي', formatCurrency(closure.instapaySales), bodySize, false, 4);
  b.addKeyValueRow('مبيعات آجل (متبقي)', formatCurrency(closure.creditSalesTotal), bodySize, false, 4);
  if (closure.creditDownPaymentsCash > 0) {
    b.addKeyValueRow('مقدمات آجل كاش', formatCurrency(closure.creditDownPaymentsCash), bodySize, false, 4);
  }
  if (closure.creditCashCollections > 0) {
    b.addKeyValueRow('تحصيل آجل كاش', formatCurrency(closure.creditCashCollections), bodySize, false, 4);
  }

  b.addDivider(style.dividerStyle, 2);

  b.addKeyValueRow('بداية الدرج (عهدة)', formatCurrency(closure.openingCash), bodySize, false, 4);
  b.addKeyValueRow(
    `المصروفات (${closure.expensesCount})`,
    `-${formatCurrency(closure.totalExpenses)}`,
    bodySize,
    true,
    5
  );
  b.addKeyValueRow('صافي النقدية بالدرج', formatCurrency(closure.expectedDrawerCash), subSize, true, 5);
  b.addKeyValueRow('الجرد الفعلي', formatCurrency(closure.actualDrawerCash), bodySize, false, 4);
  b.addKeyValueRow(
    'الفرق (عجز / زيادة)',
    closure.drawerDiff >= 0
      ? `+${formatCurrency(closure.drawerDiff)}`
      : formatCurrency(closure.drawerDiff),
    bodySize,
    true,
    4
  );

  b.addDivider('solid', 2);
  b.addKeyValueRow('صافي الربح التقديري', formatCurrency(closure.estimatedProfit), subSize, true, 4);

  if (closure.categoryBreakdown.length > 0) {
    b.addDivider(style.dividerStyle, 2);
    b.addRightText('توزيع المبيعات حسب الفئة:', bodySize, true, 6);
    closure.categoryBreakdown.forEach((row) => {
      b.addKeyValueRow(row.categoryName, formatCurrency(row.revenue), smallSize, false, 4);
    });
  }

  return b.render(showBgLogo ? logoImg : null, settings.logoReceiptBgOpacity ?? 0.09);
}
