import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  ImagePlus,
  LayoutTemplate,
  Printer,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Trash2,
  Type,
} from 'lucide-react';
import { DesktopPrinterInfo, SaleRecord, ShopSettings } from '../types';
import { SaleReceiptContent } from './ReceiptPrintView';
import { renderSaleReceiptImage } from '../utils/receiptCanvas';
import {
  DEFAULT_RECEIPT_TYPOGRAPHY,
  RECEIPT_FONT_OPTIONS,
  type ReceiptFontId,
} from '../utils/receiptStyle';
import { downloadReceiptImagePng } from '../utils/thermalPrint';

interface Props {
  settings: ShopSettings;
  onUpdateSettings: (updates: Partial<ShopSettings>) => void;
  onPrintTestReceipt: (sampleSale: SaleRecord) => void;
  onNotify: (text: string, isError?: boolean) => void;
}

type EditorSectionTab = 'texts' | 'typography' | 'layout' | 'visibility';

/** Resize uploaded image cleanly via canvas while preserving PNG transparency */
function processLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة الملف'));
    reader.onload = () => {
      const src = String(reader.result || '');
      if (file.type === 'image/svg+xml') {
        resolve(src);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('ملف الصورة غير صالح'));
      img.onload = () => {
        const maxDim = 720;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const out =
          file.type === 'image/jpeg'
            ? canvas.toDataURL('image/jpeg', 0.85)
            : canvas.toDataURL('image/png');
        resolve(out);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export const ReceiptAndBrandingPanel: React.FC<Props> = ({
  settings,
  onUpdateSettings,
  onPrintTestReceipt,
  onNotify,
}) => {
  const [editorTab, setEditorTab] = useState<EditorSectionTab>('typography');

  // Texts
  const [shopName, setShopName] = useState(settings.shopName);
  const [shopSubtitle, setShopSubtitle] = useState(settings.shopSubtitle);
  const [receiptInvoiceTitle, setReceiptInvoiceTitle] = useState(settings.receiptInvoiceTitle || '');
  const [address, setAddress] = useState(settings.address || '');
  const [phone, setPhone] = useState(settings.phone);
  const [receiptHeaderNote, setReceiptHeaderNote] = useState(settings.receiptHeaderNote || '');
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);

  // Typography
  const [fontFamily, setFontFamily] = useState<ReceiptFontId>(
    settings.receiptFontFamily || DEFAULT_RECEIPT_TYPOGRAPHY.receiptFontFamily
  );
  const [fontWeight, setFontWeight] = useState<'normal' | 'bold'>(
    settings.receiptFontWeight || DEFAULT_RECEIPT_TYPOGRAPHY.receiptFontWeight
  );
  const [fontScale, setFontScale] = useState<number>(
    settings.receiptFontScale ?? DEFAULT_RECEIPT_TYPOGRAPHY.receiptFontScale
  );
  const [titleSize, setTitleSize] = useState<number>(
    settings.receiptTitleSize ?? DEFAULT_RECEIPT_TYPOGRAPHY.receiptTitleSize
  );
  const [bodySize, setBodySize] = useState<number>(
    settings.receiptBodySize ?? DEFAULT_RECEIPT_TYPOGRAPHY.receiptBodySize
  );
  const [totalSize, setTotalSize] = useState<number>(
    settings.receiptTotalSize ?? DEFAULT_RECEIPT_TYPOGRAPHY.receiptTotalSize
  );
  const [metaSize, setMetaSize] = useState<number>(
    settings.receiptMetaSize ?? DEFAULT_RECEIPT_TYPOGRAPHY.receiptMetaSize
  );
  const [lineHeight, setLineHeight] = useState<number>(
    settings.receiptLineHeight ?? DEFAULT_RECEIPT_TYPOGRAPHY.receiptLineHeight
  );

  // Layout
  const [receiptWidth, setReceiptWidth] = useState<'80mm' | '58mm'>(
    settings.receiptWidth || '80mm'
  );
  const [headerAlign, setHeaderAlign] = useState<'center' | 'right'>(
    settings.receiptHeaderAlign || DEFAULT_RECEIPT_TYPOGRAPHY.receiptHeaderAlign
  );
  const [dividerStyle, setDividerStyle] = useState<'dashed' | 'solid' | 'dotted'>(
    settings.receiptDividerStyle || DEFAULT_RECEIPT_TYPOGRAPHY.receiptDividerStyle
  );
  const [paddingX, setPaddingX] = useState<number>(
    settings.receiptPaddingX ?? DEFAULT_RECEIPT_TYPOGRAPHY.receiptPaddingX
  );
  const [logoHeight, setLogoHeight] = useState<number>(
    settings.receiptLogoHeight ?? DEFAULT_RECEIPT_TYPOGRAPHY.receiptLogoHeight
  );
  const [bottomFeed, setBottomFeed] = useState<number>(
    settings.receiptBottomFeed ?? DEFAULT_RECEIPT_TYPOGRAPHY.receiptBottomFeed
  );

  // Visibility toggles
  const [showSubtitle, setShowSubtitle] = useState(settings.receiptShowShopSubtitle !== false);
  const [showAddress, setShowAddress] = useState(settings.receiptShowAddress !== false);
  const [showPhone, setShowPhone] = useState(settings.receiptShowPhone !== false);
  const [showInvoiceNo, setShowInvoiceNo] = useState(settings.receiptShowInvoiceNo !== false);
  const [showDate, setShowDate] = useState(settings.receiptShowDate !== false);
  const [showPayment, setShowPayment] = useState(settings.receiptShowPaymentMethod !== false);
  const [showCustomer, setShowCustomer] = useState(settings.receiptShowCustomer !== false);
  const [showUnitPrices, setShowUnitPrices] = useState(Boolean(settings.receiptShowUnitPrices));
  const [showRoastAndNotes, setShowRoastAndNotes] = useState(
    settings.receiptShowRoastAndNotes !== false
  );
  const [showDiscount, setShowDiscount] = useState(settings.receiptShowDiscount !== false);
  const [showFooter, setShowFooter] = useState(settings.receiptShowFooter !== false);

  const [isUploading, setIsUploading] = useState(false);

  const isDesktopApp = Boolean(
    typeof window !== 'undefined' && window.bunnDesktop?.isDesktop
  );
  const [printers, setPrinters] = useState<DesktopPrinterInfo[]>([]);
  const [loadingPrinters, setLoadingPrinters] = useState(false);

  const refreshPrinters = useCallback(async () => {
    if (!window.bunnDesktop?.getPrinters) return;
    setLoadingPrinters(true);
    try {
      const list = await window.bunnDesktop.getPrinters();
      setPrinters(list);
    } finally {
      setLoadingPrinters(false);
    }
  }, []);

  useEffect(() => {
    if (isDesktopApp) {
      void refreshPrinters();
    }
  }, [isDesktopApp, refreshPrinters]);

  const previewSettings: ShopSettings = useMemo(
    () => ({
      ...settings,
      shopName: shopName.trim() || settings.shopName,
      shopSubtitle,
      receiptInvoiceTitle,
      address,
      phone,
      receiptHeaderNote,
      receiptFooter,
      receiptWidth,
      receiptFontFamily: fontFamily,
      receiptFontWeight: fontWeight,
      receiptFontScale: fontScale,
      receiptTitleSize: titleSize,
      receiptBodySize: bodySize,
      receiptTotalSize: totalSize,
      receiptMetaSize: metaSize,
      receiptLineHeight: lineHeight,
      receiptHeaderAlign: headerAlign,
      receiptDividerStyle: dividerStyle,
      receiptPaddingX: paddingX,
      receiptLogoHeight: logoHeight,
      receiptBottomFeed: bottomFeed,
      receiptShowShopSubtitle: showSubtitle,
      receiptShowAddress: showAddress,
      receiptShowPhone: showPhone,
      receiptShowInvoiceNo: showInvoiceNo,
      receiptShowDate: showDate,
      receiptShowPaymentMethod: showPayment,
      receiptShowCustomer: showCustomer,
      receiptShowUnitPrices: showUnitPrices,
      receiptShowRoastAndNotes: showRoastAndNotes,
      receiptShowDiscount: showDiscount,
      receiptShowFooter: showFooter,
    }),
    [
      settings,
      shopName,
      shopSubtitle,
      receiptInvoiceTitle,
      address,
      phone,
      receiptHeaderNote,
      receiptFooter,
      receiptWidth,
      fontFamily,
      fontWeight,
      fontScale,
      titleSize,
      bodySize,
      totalSize,
      metaSize,
      lineHeight,
      headerAlign,
      dividerStyle,
      paddingX,
      logoHeight,
      bottomFeed,
      showSubtitle,
      showAddress,
      showPhone,
      showInvoiceNo,
      showDate,
      showPayment,
      showCustomer,
      showUnitPrices,
      showRoastAndNotes,
      showDiscount,
      showFooter,
    ]
  );

  const sampleSale: SaleRecord = useMemo(
    () => ({
      id: 'sample_preview',
      receiptNo: settings.nextReceiptNo,
      timestamp: new Date().toISOString(),
      customerName: 'عميل تجريبي',
      discount: 10,
      note: 'تغليف جيد للفاتورة',
      items: [
        {
          id: 'sample_1',
          productId: 'p1',
          categoryId: 'cat_spiced_coffee',
          name: 'بن محوج سوبر حبهان',
          mode: 'weight',
          roast: 'وسط',
          weightGrams: 250,
          qty: 1,
          unitPrice: 155,
          costTotal: 115,
          lineTotal: 155,
        },
        {
          id: 'sample_2',
          productId: 'p2',
          categoryId: 'cat_hot_drinks',
          name: 'قهوة تركي سادة',
          mode: 'drink',
          qty: 2,
          unitPrice: 20,
          costTotal: 10,
          lineTotal: 40,
          note: 'مظبوط',
        },
      ],
      total: 185,
      totalCost: 125,
      paymentMethod: 'cash',
      paidNow: 185,
      creditRemaining: 0,
      shiftId: settings.currentShiftId,
    }),
    [settings.nextReceiptNo, settings.currentShiftId]
  );

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('يرجى اختيار ملف صورة صالح (PNG أو JPG أو SVG)', true);
      return;
    }
    try {
      setIsUploading(true);
      const dataUrl = await processLogoFile(file);
      onUpdateSettings({
        logoDataUrl: dataUrl,
        logoRemoved: false,
        logoInAppBg: settings.logoInAppBg ?? true,
        logoInReceiptHeader: settings.logoInReceiptHeader ?? true,
        logoInReceiptBg: settings.logoInReceiptBg ?? true,
      });
      onNotify('تم رفع اللوجو وتطبيقه بنجاح');
    } catch {
      onNotify('تعذر معالجة صورة اللوجو، جرّب صورة أخرى', true);
    } finally {
      setIsUploading(false);
    }
  };

  const buildSettingsPayload = (): Partial<ShopSettings> => ({
    shopName: shopName.trim() || settings.shopName,
    shopSubtitle: shopSubtitle.trim(),
    receiptInvoiceTitle: receiptInvoiceTitle.trim(),
    address: address.trim(),
    phone: phone.trim(),
    receiptHeaderNote: receiptHeaderNote.trim(),
    receiptFooter: receiptFooter.trim(),
    receiptWidth,
    receiptFontFamily: fontFamily,
    receiptFontWeight: fontWeight,
    receiptFontScale: fontScale,
    receiptTitleSize: titleSize,
    receiptBodySize: bodySize,
    receiptTotalSize: totalSize,
    receiptMetaSize: metaSize,
    receiptLineHeight: lineHeight,
    receiptHeaderAlign: headerAlign,
    receiptDividerStyle: dividerStyle,
    receiptPaddingX: paddingX,
    receiptLogoHeight: logoHeight,
    receiptBottomFeed: bottomFeed,
    receiptShowShopSubtitle: showSubtitle,
    receiptShowAddress: showAddress,
    receiptShowPhone: showPhone,
    receiptShowInvoiceNo: showInvoiceNo,
    receiptShowDate: showDate,
    receiptShowPaymentMethod: showPayment,
    receiptShowCustomer: showCustomer,
    receiptShowUnitPrices: showUnitPrices,
    receiptShowRoastAndNotes: showRoastAndNotes,
    receiptShowDiscount: showDiscount,
    receiptShowFooter: showFooter,
  });

  const handleSaveReceiptForm = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(buildSettingsPayload());
    onNotify('تم حفظ جميع إعدادات وتصميم وخطوط الفاتورة بنجاح');
  };

  const handleResetTypographyAndLayout = () => {
    setFontFamily(DEFAULT_RECEIPT_TYPOGRAPHY.receiptFontFamily);
    setFontWeight(DEFAULT_RECEIPT_TYPOGRAPHY.receiptFontWeight);
    setFontScale(DEFAULT_RECEIPT_TYPOGRAPHY.receiptFontScale);
    setTitleSize(DEFAULT_RECEIPT_TYPOGRAPHY.receiptTitleSize);
    setBodySize(DEFAULT_RECEIPT_TYPOGRAPHY.receiptBodySize);
    setTotalSize(DEFAULT_RECEIPT_TYPOGRAPHY.receiptTotalSize);
    setMetaSize(DEFAULT_RECEIPT_TYPOGRAPHY.receiptMetaSize);
    setLineHeight(DEFAULT_RECEIPT_TYPOGRAPHY.receiptLineHeight);
    setPaddingX(DEFAULT_RECEIPT_TYPOGRAPHY.receiptPaddingX);
    setDividerStyle(DEFAULT_RECEIPT_TYPOGRAPHY.receiptDividerStyle);
    setHeaderAlign(DEFAULT_RECEIPT_TYPOGRAPHY.receiptHeaderAlign);
    setLogoHeight(DEFAULT_RECEIPT_TYPOGRAPHY.receiptLogoHeight);
    setBottomFeed(DEFAULT_RECEIPT_TYPOGRAPHY.receiptBottomFeed);
    onUpdateSettings(DEFAULT_RECEIPT_TYPOGRAPHY);
    onNotify('تمت استعادة إعدادات الخط والتخطيط الافتراضية');
  };

  const hasLogo = Boolean(settings.logoDataUrl);
  const bgOpacityPct = Math.round((settings.logoBgOpacity ?? 0.08) * 100);
  const bgSizePx = settings.logoBgSize ?? 320;
  const receiptBgOpacityPct = Math.round((settings.logoReceiptBgOpacity ?? 0.09) * 100);
  const fontScalePct = Math.round(fontScale * 100);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* RIGHT COLUMN (RTL): PRINTER + LOGO & BACKGROUND + FULL RECEIPT CONTROL */}
      <div className="xl:col-span-7 space-y-4">
        {/* CARD 0: THERMAL PRINTER & SILENT DIRECT PRINT SETTINGS */}
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
            <div className="flex items-center gap-2">
              <Printer className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  إعدادات الطابعة الحرارية والطباعة الصامتة
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  حل مشكلة علامات الاستفهام (؟؟؟) وتفعيل الطباعة الفورية المباشرة على طابعة الكاشير
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings(buildSettingsPayload());
                  onPrintTestReceipt(sampleSale);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>تجربة الطباعة الآن</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const rendered = await renderSaleReceiptImage(sampleSale, previewSettings);
                  if (rendered.dataUrl) {
                    downloadReceiptImagePng(rendered.dataUrl, `receipt-${sampleSale.receiptNo}.png`);
                    onNotify('تم حفظ صورة الفاتورة الفعلية التي تُرسل للطابعة');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>حفظ صورة الفاتورة</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {/* Raster Image Printing — Fixes Arabic '????' on all thermal printers */}
            <label className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-3.5 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                  طباعة الفاتورة كصورة عالية الدقة (يحل مشكلة علامات الاستفهام ؟؟؟ نهائياً)
                </div>
                <div className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 leading-relaxed">
                  يرسم الفاتورة العربية بالخط والحجم المختارين بدقة الطابعة الحرارية الأصلية بحيث لا تستبدل الطابعة الحروف العربية بعلامات استفهام أبداً.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.printAsImage !== false}
                onChange={(e) => {
                  onUpdateSettings({ printAsImage: e.target.checked });
                  onNotify(
                    e.target.checked
                      ? 'تم تفعيل طباعة الفاتورة كصورة عالية الدقة'
                      : 'تم التحويل إلى الطباعة النصية العادية'
                  );
                }}
                className="w-4 h-4 mt-0.5 rounded accent-amber-600 cursor-pointer shrink-0"
              />
            </label>

            {/* Silent Print Toggle for Windows EXE */}
            <label className="flex items-start justify-between gap-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3.5 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                  طباعة صامتة فورية بدون نافذة معاينة (في نسخة الويندوز .exe)
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                  عند الضغط على «بيع وطباعة» تخرج الفاتورة مباشرة من طابعة الكاشير دون ظهور نافذة الطباعة.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.silentPrint !== false}
                onChange={(e) => {
                  onUpdateSettings({ silentPrint: e.target.checked });
                  onNotify(
                    e.target.checked
                      ? 'تم تفعيل الطباعة الصامتة الفورية'
                      : 'سيتم إظهار نافذة اختيار الطابعة قبل الطباعة'
                  );
                }}
                className="w-4 h-4 mt-0.5 rounded accent-amber-600 cursor-pointer shrink-0"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    طابعة الكاشير (في نسخة الويندوز .exe)
                  </label>
                  {isDesktopApp && (
                    <button
                      type="button"
                      onClick={() => void refreshPrinters()}
                      disabled={loadingPrinters}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingPrinters ? 'animate-spin' : ''}`} />
                      <span>تحديث الطابعات</span>
                    </button>
                  )}
                </div>

                {isDesktopApp ? (
                  <select
                    value={settings.printerName || ''}
                    onChange={(e) => {
                      onUpdateSettings({ printerName: e.target.value });
                      onNotify('تم حفظ طابعة الكاشير المختارة');
                    }}
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="">الطابعة الافتراضية للويندوز (Default)</option>
                    {printers.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.displayName} {p.isDefault ? '(افتراضية)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="rounded-lg border border-dashed border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950/50 px-3 py-2 text-[11px] text-stone-600 dark:text-stone-400">
                    اختيار الطابعة والطباعة الصامتة الفورية يعملان تلقائياً عند تشغيل نسخة الويندوز <strong>.exe</strong>. أما حل مشكلة علامات الاستفهام (الطباعة كصورة) فيعمل الآن على المتصفح والويندوز معاً.
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  عدد النسخ لكل فاتورة
                </label>
                <select
                  value={settings.receiptCopies || 1}
                  onChange={(e) => {
                    onUpdateSettings({ receiptCopies: Number(e.target.value) });
                    onNotify('تم تحديث عدد نسخ الفاتورة');
                  }}
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-xs font-semibold"
                >
                  <option value={1}>نسخة واحدة (للعميل)</option>
                  <option value={2}>نسختان (عميل + مطبخ)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* CARD 1: CUSTOM LOGO & BACKGROUND WATERMARK */}
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
            <div className="flex items-center gap-2">
              <ImagePlus className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  شعار المحل واللوجو في الخلفية (Background)
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  ارفع لوجو محلك ليظهر كعلامة مائية في خلفية البرنامج وعلى الفاتورة المطبوعة
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="w-24 h-24 rounded-xl border border-dashed border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 flex items-center justify-center overflow-hidden shrink-0">
              {hasLogo && settings.logoDataUrl ? (
                <img
                  src={settings.logoDataUrl}
                  alt="لوجو المحل"
                  className="max-w-[88%] max-h-[88%] object-contain"
                />
              ) : (
                <span className="text-[11px] text-stone-400 dark:text-stone-500 text-center px-2">
                  لا يوجد لوجو
                </span>
              )}
            </div>

            <div className="flex-1 min-w-[200px] space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-xs font-bold cursor-pointer transition-colors">
                  <ImagePlus className="w-4 h-4" />
                  <span>
                    {isUploading
                      ? 'جاري التحميل...'
                      : hasLogo
                        ? 'تغيير صورة اللوجو'
                        : 'اختيار لوجو من الجهاز'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleUploadLogo}
                    className="hidden"
                  />
                </label>

                {hasLogo && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ logoDataUrl: '', logoRemoved: true });
                      onNotify('تمت إزالة اللوجو');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>إزالة اللوجو</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                يُفضّل صورة PNG بخلفية شفافة للحصول على أفضل مظهر في الوضع الليلي والنهاري والطباعة.
              </p>
            </div>
          </div>

          {hasLogo && (
            <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-4">
              {/* App Background Watermark Controls */}
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3.5 space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      إظهار اللوجو في خلفية التطبيق (باكجراوند)
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400">
                      يظهر بشكل هادئ في منتصف الشاشة خلف جميع الأقسام بدون التأثير على القراءة
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.logoInAppBg)}
                    onChange={(e) => onUpdateSettings({ logoInAppBg: e.target.checked })}
                    className="w-4 h-4 rounded border-stone-300 dark:border-stone-600 accent-amber-600 cursor-pointer shrink-0"
                  />
                </label>

                {settings.logoInAppBg && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-200 dark:border-stone-800">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-stone-700 dark:text-stone-300">
                          وضوح / شفافية الخلفية
                        </span>
                        <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                          {bgOpacityPct}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={3}
                        max={35}
                        step={1}
                        value={bgOpacityPct}
                        onChange={(e) =>
                          onUpdateSettings({ logoBgOpacity: Number(e.target.value) / 100 })
                        }
                        className="w-full accent-amber-600 cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-stone-700 dark:text-stone-300">
                          حجم اللوجو في الخلفية
                        </span>
                        <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                          {bgSizePx} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={160}
                        max={520}
                        step={10}
                        value={bgSizePx}
                        onChange={(e) =>
                          onUpdateSettings({ logoBgSize: Number(e.target.value) })
                        }
                        className="w-full accent-amber-600 cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Receipt Logo Placement Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3 cursor-pointer">
                  <span className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                    إظهار اللوجو أعلى الفاتورة
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.logoInReceiptHeader !== false}
                    onChange={(e) =>
                      onUpdateSettings({ logoInReceiptHeader: e.target.checked })
                    }
                    className="w-4 h-4 rounded accent-amber-600 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3 cursor-pointer">
                  <span className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                    علامة مائية في خلفية الفاتورة
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.logoInReceiptBg)}
                    onChange={(e) => onUpdateSettings({ logoInReceiptBg: e.target.checked })}
                    className="w-4 h-4 rounded accent-amber-600 cursor-pointer"
                  />
                </label>
              </div>

              {settings.logoInReceiptBg && (
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-stone-700 dark:text-stone-300">
                      وضوح اللوجو في خلفية الفاتورة المطبوعة
                    </span>
                    <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                      {receiptBgOpacityPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={25}
                    step={1}
                    value={receiptBgOpacityPct}
                    onChange={(e) =>
                      onUpdateSettings({ logoReceiptBgOpacity: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* CARD 2: FULL RECEIPT CONTENT, FONT, SIZES & LAYOUT EDITOR */}
        <form
          onSubmit={handleSaveReceiptForm}
          className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
            <div className="flex items-center gap-2">
              <ReceiptText className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  التحكم الكامل في الفاتورة (الخطوط والأحجام والتصميم والبيانات)
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  تحكم في نوع الخط، تكبير الأحجام، الهوامش، الفواصل، وكل عنصر يظهر في الفاتورة
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetTypographyAndLayout}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              title="استعادة إعدادات الخط والتخطيط الافتراضية"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة الافتراضي</span>
            </button>
          </div>

          {/* Section Switcher Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-stone-100 dark:bg-stone-950 p-1 rounded-xl border border-stone-200 dark:border-stone-800">
            {(
              [
                { id: 'typography', label: 'الخط والأحجام', icon: Type },
                { id: 'texts', label: 'النصوص والبيانات', icon: ReceiptText },
                { id: 'layout', label: 'التخطيط والورق', icon: LayoutTemplate },
                { id: 'visibility', label: 'العناصر الظاهرة', icon: Eye },
              ] as { id: EditorSectionTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((t) => {
              const Icon = t.icon;
              const active = editorTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setEditorTab(t.id)}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-stone-900 dark:bg-amber-600 text-white dark:text-stone-950 shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:bg-white/70 dark:hover:bg-stone-800/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* SUB-TAB 1: TYPOGRAPHY & FONT SIZES */}
          {editorTab === 'typography' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    نوع خط الفاتورة (Font Family)
                  </label>
                  <select
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value as ReceiptFontId)}
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-xs font-semibold"
                  >
                    {RECEIPT_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    سمك الخط العام في الطباعة
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFontWeight('normal')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                        fontWeight === 'normal'
                          ? 'bg-stone-900 dark:bg-amber-600 border-stone-900 dark:border-amber-600 text-white dark:text-stone-950'
                          : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      عادي (قياسي)
                    </button>
                    <button
                      type="button"
                      onClick={() => setFontWeight('bold')}
                      className={`py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                        fontWeight === 'bold'
                          ? 'bg-stone-900 dark:bg-amber-600 border-stone-900 dark:border-amber-600 text-white dark:text-stone-950'
                          : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      عريض بالكامل (Bold)
                    </button>
                  </div>
                </div>
              </div>

              {/* Master Font Scale */}
              <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      مقياس تكبير / تصغير جميع خطوط الفاتورة
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400">
                      يكبّر أو يصغّر كل النصوص والأرقام في الفاتورة بنسبة موحدة
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setFontScale((v) => Math.max(0.75, Math.round((v - 0.05) * 100) / 100))}
                      className="w-7 h-7 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm font-bold cursor-pointer hover:bg-stone-100 dark:hover:bg-stone-800"
                    >
                      -
                    </button>
                    <span className="min-w-[48px] text-center font-num text-xs font-bold text-amber-800 dark:text-amber-400">
                      {fontScalePct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setFontScale((v) => Math.min(1.8, Math.round((v + 0.05) * 100) / 100))}
                      className="w-7 h-7 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm font-bold cursor-pointer hover:bg-stone-100 dark:hover:bg-stone-800"
                    >
                      +
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={75}
                  max={180}
                  step={5}
                  value={fontScalePct}
                  onChange={(e) => setFontScale(Number(e.target.value) / 100)}
                  className="w-full accent-amber-600 cursor-pointer"
                />
              </div>

              {/* Granular Font Sizes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-stone-700 dark:text-stone-300">
                      حجم خط اسم المحل (العنوان)
                    </span>
                    <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                      {titleSize} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={32}
                    step={1}
                    value={titleSize}
                    onChange={(e) => setTitleSize(Number(e.target.value))}
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>

                <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-stone-700 dark:text-stone-300">
                      حجم خط الأصناف والكميات
                    </span>
                    <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                      {bodySize} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={9}
                    max={24}
                    step={1}
                    value={bodySize}
                    onChange={(e) => setBodySize(Number(e.target.value))}
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>

                <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-stone-700 dark:text-stone-300">
                      حجم خط الإجمالي النهائي
                    </span>
                    <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                      {totalSize} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={11}
                    max={30}
                    step={1}
                    value={totalSize}
                    onChange={(e) => setTotalSize(Number(e.target.value))}
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>

                <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-stone-700 dark:text-stone-300">
                      حجم خط التاريخ والهاتف والفوتر
                    </span>
                    <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                      {metaSize} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={20}
                    step={1}
                    value={metaSize}
                    onChange={(e) => setMetaSize(Number(e.target.value))}
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>
              </div>

              {/* Line height */}
              <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold text-stone-700 dark:text-stone-300">
                    تباعد الأسطر (Line Spacing)
                  </span>
                  <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                    {lineHeight.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={1.1}
                  max={2.0}
                  step={0.05}
                  value={lineHeight}
                  onChange={(e) => setLineHeight(Number(e.target.value))}
                  className="w-full accent-amber-600 cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* SUB-TAB 2: TEXTS & DATA */}
          {editorTab === 'texts' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    اسم المحل في رأس الفاتورة
                  </label>
                  <input
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    الوصف المختصر تحت الاسم
                  </label>
                  <input
                    type="text"
                    value={shopSubtitle}
                    onChange={(e) => setShopSubtitle(e.target.value)}
                    placeholder="أجود أنواع البن الطازج والمشروبات"
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    عنوان الفاتورة (اختياري)
                  </label>
                  <input
                    type="text"
                    value={receiptInvoiceTitle}
                    onChange={(e) => setReceiptInvoiceTitle(e.target.value)}
                    placeholder="مثال: فاتورة مبيعات / إيصال استلام"
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    رقم التليفون / الدليفري
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm font-num"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  عنوان المحل
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="مثال: شارع الجمهورية — بجوار ..."
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  سطر إضافي أعلى الفاتورة (يدعم أكثر من سطر)
                </label>
                <textarea
                  rows={2}
                  value={receiptHeaderNote}
                  onChange={(e) => setReceiptHeaderNote(e.target.value)}
                  placeholder="مثال: فاتورة مبيعات نقدية · خدمة التوصيل متاحة"
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm resize-y"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  رسالة أسفل الفاتورة (يدعم أكثر من سطر)
                </label>
                <textarea
                  rows={2}
                  value={receiptFooter}
                  onChange={(e) => setReceiptFooter(e.target.value)}
                  placeholder="شكراً لزيارتكم — نتشرف بخدمتكم دائماً"
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm resize-y"
                />
              </div>
            </div>
          )}

          {/* SUB-TAB 3: LAYOUT, PAPER & DIVIDERS */}
          {editorTab === 'layout' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    مقاس ورق الطابعة
                  </label>
                  <select
                    value={receiptWidth}
                    onChange={(e) => setReceiptWidth(e.target.value as '80mm' | '58mm')}
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-xs font-num font-semibold"
                  >
                    <option value="80mm">80mm (كاشير قياسي)</option>
                    <option value="58mm">58mm (طابعة صغيرة)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    محاذاة رأس الفاتورة واللوجو
                  </label>
                  <select
                    value={headerAlign}
                    onChange={(e) => setHeaderAlign(e.target.value as 'center' | 'right')}
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="center">في المنتصف (Center)</option>
                    <option value="right">محاذاة لليمين (Right)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    شكل الخطوط الفاصلة
                  </label>
                  <select
                    value={dividerStyle}
                    onChange={(e) =>
                      setDividerStyle(e.target.value as 'dashed' | 'solid' | 'dotted')
                    }
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="dashed">خط متقطع (- - - -)</option>
                    <option value="solid">خط متصل (────)</option>
                    <option value="dotted">خط منقط (········)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-stone-700 dark:text-stone-300">
                      الهامش الجانبي (يمين/يسار)
                    </span>
                    <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                      {paddingX} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={28}
                    step={1}
                    value={paddingX}
                    onChange={(e) => setPaddingX(Number(e.target.value))}
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>

                <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-stone-700 dark:text-stone-300">
                      حجم اللوجو أعلى الفاتورة
                    </span>
                    <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                      {logoHeight} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={28}
                    max={120}
                    step={4}
                    value={logoHeight}
                    onChange={(e) => setLogoHeight(Number(e.target.value))}
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>

                <div className="rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 p-3">
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-stone-700 dark:text-stone-300">
                      مسافة أسفل الفاتورة قبل القص
                    </span>
                    <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                      {bottomFeed} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    step={4}
                    value={bottomFeed}
                    onChange={(e) => setBottomFeed(Number(e.target.value))}
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 4: VISIBILITY TOGGLES */}
          {editorTab === 'visibility' && (
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-stone-700 dark:text-stone-300">
                اختر كل عنصر تريد إظهاره أو إخفاءه في الفاتورة المطبوعة:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                {[
                  { label: 'إظهار الوصف تحت الاسم', checked: showSubtitle, set: setShowSubtitle },
                  { label: 'إظهار العنوان', checked: showAddress, set: setShowAddress },
                  { label: 'إظهار رقم الهاتف', checked: showPhone, set: setShowPhone },
                  { label: 'إظهار رقم الفاتورة', checked: showInvoiceNo, set: setShowInvoiceNo },
                  { label: 'إظهار التاريخ والوقت', checked: showDate, set: setShowDate },
                  { label: 'إظهار طريقة الدفع', checked: showPayment, set: setShowPayment },
                  { label: 'إظهار اسم العميل', checked: showCustomer, set: setShowCustomer },
                  { label: 'إظهار سعر الوحدة', checked: showUnitPrices, set: setShowUnitPrices },
                  { label: 'إظهار التحميص والسكر', checked: showRoastAndNotes, set: setShowRoastAndNotes },
                  { label: 'إظهار تفاصيل الخصم', checked: showDiscount, set: setShowDiscount },
                  { label: 'إظهار رسالة أسفل الفاتورة', checked: showFooter, set: setShowFooter },
                ].map((opt) => (
                  <label
                    key={opt.label}
                    className="flex items-center gap-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/40 px-3 py-2.5 cursor-pointer text-stone-700 dark:text-stone-300 hover:bg-stone-100/70 dark:hover:bg-stone-800/60"
                  >
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="rounded accent-amber-600 cursor-pointer"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
            <button
              type="submit"
              className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-sm font-bold cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>حفظ جميع إعدادات الفاتورة</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateSettings(buildSettingsPayload());
                onPrintTestReceipt(sampleSale);
              }}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-900 dark:text-stone-100 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>حفظ وطباعة تجريبية</span>
            </button>
          </div>
        </form>
      </div>

      {/* LEFT COLUMN (RTL): LIVE THERMAL RECEIPT PREVIEW */}
      <div className="xl:col-span-5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3 xl:sticky xl:top-4">
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              معاينة حية للفاتورة المطبوعة
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              تتحدّث فوراً مع أي تعديل في الخط أو الحجم أو النصوص
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-num font-bold text-stone-500 dark:text-stone-400">
            <span>{fontScalePct}%</span>
            <span>·</span>
            <span>{receiptWidth}</span>
          </div>
        </div>

        <div className="rounded-xl bg-stone-100 dark:bg-stone-950/80 border border-stone-200 dark:border-stone-800 p-5 flex items-center justify-center min-h-[380px] overflow-x-auto">
          <div className="w-full">
            <SaleReceiptContent sale={sampleSale} settings={previewSettings} isPreview />
          </div>
        </div>
      </div>
    </div>
  );
};
