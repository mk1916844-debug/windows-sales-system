import React from 'react';
import { DayClosure, SaleRecord, ShopSettings } from '../types';
import {
  formatCurrency,
  formatDateTime,
  formatWeightGrams,
  paymentMethodLabel,
} from '../utils/format';
import { resolveReceiptStyle } from '../utils/receiptStyle';
import { getSaleTenderAmounts, serviceModeLabel } from '../utils/salePayments';

const receiptPaymentLabel = (sale: SaleRecord) => {
  if (!sale.paymentBreakdown) return paymentMethodLabel(sale.paymentMethod);
  const tender = getSaleTenderAmounts(sale);
  return (['cash', 'vodafone', 'instapay'] as const)
    .filter((method) => tender[method] > 0)
    .map((method) => `${paymentMethodLabel(method)} ${formatCurrency(tender[method])}`)
    .join(' · ') || paymentMethodLabel(sale.paymentMethod);
};

export interface PeriodReportPrintData {
  title: string;
  rangeLabel: string;
  totalSales: number;
  salesCount: number;
  avgTicket: number;
  totalCost: number;
  grossProfit: number;
  totalExpenses: number;
  netProfit: number;
  cashSales: number;
  vodafoneSales: number;
  instapaySales: number;
  creditNew: number;
  creditCollectionsCash: number;
  creditCollectionsWallet: number;
  netCashFlow: number;
  categoryRows: { name: string; revenue: number; cost: number; profit: number; qtyLabel: string }[];
  expenseRows: { category: string; amount: number }[];
}

export type PrintDocument =
  | { type: 'sale'; sale: SaleRecord }
  | { type: 'closure'; closure: DayClosure }
  | { type: 'period_report'; report: PeriodReportPrintData }
  | null;

interface SaleReceiptProps {
  sale: SaleRecord;
  settings: ShopSettings;
  isPreview?: boolean;
}

/** Shared thermal receipt component used for both live preview in Admin and actual printing */
export const SaleReceiptContent: React.FC<SaleReceiptProps> = ({
  sale,
  settings,
  isPreview = false,
}) => {
  const style = resolveReceiptStyle(settings);
  const is58mm = style.is58mm;

  const showSubtitle =
    settings.receiptShowShopSubtitle !== false && Boolean(settings.shopSubtitle?.trim());
  const showAddress = settings.receiptShowAddress !== false && Boolean(settings.address?.trim());
  const showPhone = settings.receiptShowPhone !== false && Boolean(settings.phone?.trim());
  const showInvoiceNo = settings.receiptShowInvoiceNo !== false;
  const showDate = settings.receiptShowDate !== false;
  const showPayment = settings.receiptShowPaymentMethod !== false;
  const showCustomer = settings.receiptShowCustomer !== false && Boolean(sale.customerName);
  const showUnitPrices = Boolean(settings.receiptShowUnitPrices);
  const showRoastAndNotes = settings.receiptShowRoastAndNotes !== false;
  const showDiscount = settings.receiptShowDiscount !== false;
  const showFooter =
    settings.receiptShowFooter !== false && Boolean(settings.receiptFooter?.trim());

  const hasLogo = Boolean(settings.logoDataUrl);
  const showHeaderLogo = hasLogo && settings.logoInReceiptHeader !== false;
  const showBgLogo = hasLogo && Boolean(settings.logoInReceiptBg);
  const bgOpacity = settings.logoReceiptBgOpacity ?? 0.09;

  const borderStyleClass =
    style.dividerStyle === 'solid'
      ? 'border-solid'
      : style.dividerStyle === 'dotted'
        ? 'border-dotted'
        : 'border-dashed';

  const subtotal = sale.items.reduce((sum, item) => sum + item.lineTotal, 0);
  const discount = sale.discount ?? 0;

  return (
    <div
      className={`relative overflow-hidden mx-auto bg-white text-black ${
        is58mm ? 'max-w-[58mm]' : 'max-w-[80mm]'
      } ${isPreview ? 'border border-stone-300 shadow-sm rounded-md' : ''}`}
      style={{
        fontFamily: style.fontFamily,
        fontWeight: style.forceBold ? 700 : 400,
        lineHeight: style.lineHeight,
        fontSize: `${style.bodyPx}px`,
        paddingLeft: `${style.paddingX}px`,
        paddingRight: `${style.paddingX}px`,
        paddingTop: '10px',
        paddingBottom: `${Math.max(10, Math.round(style.bottomFeed * 0.45))}px`,
      }}
      dir="rtl"
    >
      {/* Optional Watermark Logo in Receipt Background */}
      {showBgLogo && settings.logoDataUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-0"
        >
          <img
            src={settings.logoDataUrl}
            alt=""
            style={{ opacity: bgOpacity }}
            className={`${is58mm ? 'w-32' : 'w-44'} max-w-[78%] max-h-[78%] object-contain select-none`}
          />
        </div>
      )}

      <div className="relative z-10">
        <div
          className={`border-b ${borderStyleClass} border-black pb-2 mb-2 ${
            style.headerAlign === 'right' ? 'text-right' : 'text-center'
          }`}
        >
          {showHeaderLogo && settings.logoDataUrl && (
            <img
              src={settings.logoDataUrl}
              alt={settings.shopName}
              style={{ maxHeight: `${style.logoHeight}px` }}
              className={`max-w-[70%] object-contain mb-1.5 ${
                style.headerAlign === 'right' ? 'mr-0 ml-auto' : 'mx-auto'
              }`}
            />
          )}
          <div className="font-bold" style={{ fontSize: `${style.titlePx}px` }}>
            {settings.shopName}
          </div>
          {showSubtitle && settings.shopSubtitle && (
            <div style={{ fontSize: `${style.subtitlePx}px` }}>{settings.shopSubtitle}</div>
          )}
          {showAddress && (
            <div className="mt-0.5" style={{ fontSize: `${style.metaPx}px` }}>
              {settings.address}
            </div>
          )}
          {showPhone && (
            <div style={{ fontSize: `${style.metaPx}px` }}>هاتف: {settings.phone}</div>
          )}
          {settings.receiptInvoiceTitle?.trim() && (
            <div className="font-bold mt-0.5" style={{ fontSize: `${style.subtitlePx}px` }}>
              {settings.receiptInvoiceTitle}
            </div>
          )}
          {settings.receiptHeaderNote?.trim() && (
            <div
              className="font-semibold mt-1 pt-1 border-t border-dotted border-black/40 whitespace-pre-line"
              style={{ fontSize: `${style.metaPx}px` }}
            >
              {settings.receiptHeaderNote}
            </div>
          )}
        </div>

        {(showInvoiceNo || showPayment) && (
          <div
            className="flex justify-between mb-1 gap-2"
            style={{ fontSize: `${style.metaPx}px` }}
          >
            {showInvoiceNo ? (
              <span>
                رقم الفاتورة: <strong>#{sale.receiptNo}</strong>
              </span>
            ) : (
              <span />
            )}
            {showPayment && (
              <span>
                الدفع: <strong>{receiptPaymentLabel(sale)}</strong>
              </span>
            )}
          </div>
        )}

        {(sale.tableNumber || sale.serviceMode) && <div className="mb-1 text-right" style={{ fontSize: `${style.metaPx}px` }}>{sale.tableNumber ? <>ترابيزة: <strong>{sale.tableNumber}</strong> · </> : null}{sale.serviceMode ? <>مكان الخدمة: <strong>{serviceModeLabel(sale.serviceMode)}</strong></> : null}</div>}

        {(showDate || showCustomer) && (
          <div
            className={`mb-2 border-b ${borderStyleClass} border-black pb-2`}
            style={{ fontSize: `${style.metaPx}px` }}
          >
            {showDate && <div>التاريخ: {formatDateTime(sale.timestamp)}</div>}
            {showCustomer && sale.customerName && (
              <div>
                العميل: <strong>{sale.customerName}</strong>
              </div>
            )}
          </div>
        )}

        <table className="w-full mb-2" style={{ fontSize: `${style.bodyPx}px` }}>
          <thead>
            <tr className="border-b border-black" style={{ fontSize: `${style.metaPx}px` }}>
              <th className="text-right py-1">الصنف</th>
              <th className="text-center py-1">الكمية</th>
              <th className="text-left py-1">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            {sale.items.map((item) => (
              <tr key={item.id} className="border-b border-dotted border-black/40">
                <td className="py-1">
                  <div className="font-semibold">
                    {item.name}
                    {showRoastAndNotes && item.roast ? ` (${item.roast})` : ''}
                    {showRoastAndNotes && item.note ? ` — سكر ${item.note}` : ''}
                    {showRoastAndNotes && item.grind ? ` — طحن ${item.grind}` : ''}
                    {showRoastAndNotes && item.serviceMode ? ` — ${serviceModeLabel(item.serviceMode)}` : ''}
                  </div>
                  {showUnitPrices && item.mode !== 'weight' && (
                    <div
                      className="text-black/75"
                      style={{ fontSize: `${Math.max(9, style.metaPx - 1)}px` }}
                    >
                      سعر الوحدة: {formatCurrency(item.unitPrice)}
                    </div>
                  )}
                </td>
                <td className="text-center py-1">
                  {item.mode === 'weight' && item.weightGrams
                    ? `${formatWeightGrams(item.weightGrams)}${item.qty > 1 ? ` ×${item.qty}` : ''}`
                    : item.qty}
                </td>
                <td className="text-left py-1">{formatCurrency(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t border-black pt-2 space-y-1">
          {showDiscount && discount > 0 && (
            <>
              <div className="flex justify-between" style={{ fontSize: `${style.metaPx}px` }}>
                <span>المجموع قبل الخصم</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between" style={{ fontSize: `${style.metaPx}px` }}>
                <span>الخصم</span>
                <span>-{formatCurrency(discount)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between font-bold" style={{ fontSize: `${style.totalPx}px` }}>
            <span>الإجمالي</span>
            <span>{formatCurrency(sale.total)}</span>
          </div>
          {sale.paymentMethod === 'credit' && (
            <>
              <div className="flex justify-between" style={{ fontSize: `${style.bodyPx}px` }}>
                <span>المدفوع الآن</span>
                <span>{formatCurrency(sale.paidNow)}</span>
              </div>
              <div
                className="flex justify-between font-bold"
                style={{ fontSize: `${style.bodyPx}px` }}
              >
                <span>المتبقي آجل</span>
                <span>{formatCurrency(sale.creditRemaining)}</span>
              </div>
            </>
          )}
        </div>

        {sale.voided && (
          <div className="mt-2 border-2 border-black p-2 text-center font-bold" style={{ fontSize: `${style.metaPx}px` }}>
            <div>فاتورة ملغاة</div>
            <div className="mt-1 text-right font-normal"><strong>سبب الإلغاء:</strong> {sale.voidReason || 'غير مسجل'}</div>
            <div className="mt-1 text-right font-normal">ألغيت بواسطة: {sale.voidedByName || 'غير معروف'}{sale.voidedAt ? ` · ${formatDateTime(sale.voidedAt)}` : ''}</div>
          </div>
        )}

        {sale.note && (
          <div
            className="mt-2 pt-1.5 border-t border-dotted border-black/50"
            style={{ fontSize: `${style.metaPx}px` }}
          >
            <strong>ملاحظة:</strong> {sale.note}
          </div>
        )}

        {showFooter && settings.receiptFooter && (
          <div
            className={`text-center border-t ${borderStyleClass} border-black mt-3 pt-2 whitespace-pre-line`}
            style={{ fontSize: `${style.metaPx}px` }}
          >
            {settings.receiptFooter}
          </div>
        )}
      </div>
    </div>
  );
};

interface Props {
  doc: PrintDocument;
  settings: ShopSettings;
  rasterDataUrl?: string | null;
}

export const ReceiptPrintView: React.FC<Props> = ({ doc, settings, rasterDataUrl }) => {
  if (!doc) return null;

  const style = resolveReceiptStyle(settings);
  const is58mm = style.is58mm;

  // High-DPI raster image mode: immune to Arabic '????' on all thermal printer drivers
  if ((doc.type === 'sale' || doc.type === 'closure') && rasterDataUrl) {
    return (
      <div
        className={`print-only hidden mx-auto bg-white ${
          is58mm ? 'w-[54mm] max-w-full' : 'w-[74mm] max-w-full'
        }`}
      >
        <img
          src={rasterDataUrl}
          alt="فاتورة"
          className="w-full h-auto block"
        />
      </div>
    );
  }

  if (doc.type === 'sale') {
    return (
      <div className="print-only hidden">
        <SaleReceiptContent sale={doc.sale} settings={settings} />
      </div>
    );
  }

  if (doc.type === 'closure') {
    const { closure } = doc;
    const showHeaderLogo = Boolean(settings.logoDataUrl) && settings.logoInReceiptHeader !== false;
    const showBgLogo = Boolean(settings.logoDataUrl) && Boolean(settings.logoInReceiptBg);
    const borderStyleClass =
      style.dividerStyle === 'solid'
        ? 'border-solid'
        : style.dividerStyle === 'dotted'
          ? 'border-dotted'
          : 'border-dashed';

    return (
      <div
        className={`print-only hidden relative overflow-hidden mx-auto text-black p-2 ${
          is58mm ? 'max-w-[58mm]' : 'max-w-[80mm]'
        }`}
        style={{
          fontFamily: style.fontFamily,
          fontWeight: style.forceBold ? 700 : 400,
          lineHeight: style.lineHeight,
          fontSize: `${style.bodyPx}px`,
          paddingLeft: `${style.paddingX}px`,
          paddingRight: `${style.paddingX}px`,
        }}
        dir="rtl"
      >
        {showBgLogo && settings.logoDataUrl && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center z-0"
          >
            <img
              src={settings.logoDataUrl}
              alt=""
              style={{ opacity: settings.logoReceiptBgOpacity ?? 0.09 }}
              className="w-40 max-w-[75%] object-contain"
            />
          </div>
        )}

        <div className="relative z-10">
          <div
            className={`border-b ${borderStyleClass} border-black pb-2 mb-2 ${
              style.headerAlign === 'right' ? 'text-right' : 'text-center'
            }`}
          >
            {showHeaderLogo && settings.logoDataUrl && (
              <img
                src={settings.logoDataUrl}
                alt={settings.shopName}
                style={{ maxHeight: `${style.logoHeight}px` }}
                className={`max-w-[65%] object-contain mb-1 ${
                  style.headerAlign === 'right' ? 'mr-0 ml-auto' : 'mx-auto'
                }`}
              />
            )}
            <div className="font-bold" style={{ fontSize: `${style.titlePx}px` }}>
              {settings.shopName}
            </div>
            <div className="font-bold mt-0.5" style={{ fontSize: `${style.totalPx}px` }}>
              ورقة تقفيل اليوم
            </div>
            <div style={{ fontSize: `${style.metaPx}px` }}>{formatDateTime(closure.closedAt)}</div>
          </div>

          <div className={`space-y-1 border-b ${borderStyleClass} border-black pb-2 mb-2`}>
            <div className="flex justify-between"><span>عدد الفواتير</span><strong>{closure.salesCount}</strong></div>
            <div className="flex justify-between"><span>إجمالي المبيعات</span><strong>{formatCurrency(closure.totalSales)}</strong></div>
            <div className="flex justify-between"><span>مبيعات كاش</span><span>{formatCurrency(closure.cashSales)}</span></div>
            <div className="flex justify-between"><span>فودافون كاش</span><span>{formatCurrency(closure.vodafoneSales)}</span></div>
            <div className="flex justify-between"><span>إنستا باي</span><span>{formatCurrency(closure.instapaySales)}</span></div>
            <div className="flex justify-between"><span>مبيعات آجل (متبقي)</span><span>{formatCurrency(closure.creditSalesTotal)}</span></div>
            {closure.creditDownPaymentsCash > 0 && (
              <div className="flex justify-between"><span>مقدمات آجل كاش</span><span>{formatCurrency(closure.creditDownPaymentsCash)}</span></div>
            )}
            {closure.creditCashCollections > 0 && (
              <div className="flex justify-between"><span>تحصيل آجل كاش</span><span>{formatCurrency(closure.creditCashCollections)}</span></div>
            )}
          </div>

          <div className={`space-y-1 border-b ${borderStyleClass} border-black pb-2 mb-2`}>
            <div className="flex justify-between"><span>بداية الدرج (عهدة)</span><span>{formatCurrency(closure.openingCash)}</span></div>
            <div className="flex justify-between"><span>إجمالي المصروفات ({closure.expensesCount})</span><strong>-{formatCurrency(closure.totalExpenses)}</strong></div>
            <div className="flex justify-between font-bold pt-1" style={{ fontSize: `${style.totalPx}px` }}>
              <span>صافي النقدية بالدرج</span>
              <span>{formatCurrency(closure.expectedDrawerCash)}</span>
            </div>
            <div className="flex justify-between"><span>الجرد الفعلي</span><span>{formatCurrency(closure.actualDrawerCash)}</span></div>
            <div className="flex justify-between font-semibold">
              <span>الفرق (عجز / زيادة)</span>
              <span>{closure.drawerDiff >= 0 ? `+${formatCurrency(closure.drawerDiff)}` : formatCurrency(closure.drawerDiff)}</span>
            </div>
          </div>

          <div
            className={`flex justify-between font-bold border-b ${borderStyleClass} border-black pb-2 mb-2`}
            style={{ fontSize: `${style.totalPx}px` }}
          >
            <span>صافي الربح التقديري</span>
            <span>{formatCurrency(closure.estimatedProfit)}</span>
          </div>

          {closure.categoryBreakdown.length > 0 && (
            <div className="space-y-1" style={{ fontSize: `${style.metaPx}px` }}>
              <div className="font-bold">توزيع المبيعات حسب الفئة:</div>
              {closure.categoryBreakdown.map((b) => (
                <div key={b.categoryId} className="flex justify-between">
                  <span>{b.categoryName}</span>
                  <span>{formatCurrency(b.revenue)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Period financial report
  const { report } = doc;
  const showHeaderLogo = Boolean(settings.logoDataUrl) && settings.logoInReceiptHeader !== false;
  return (
    <div className="print-only hidden max-w-[190mm] mx-auto text-black text-xs leading-relaxed p-4" dir="rtl">
      <div className="border-b-2 border-black pb-3 mb-4 flex justify-between items-end">
        <div className="flex items-center gap-3">
          {showHeaderLogo && settings.logoDataUrl && (
            <img
              src={settings.logoDataUrl}
              alt={settings.shopName}
              className="max-h-12 max-w-[80px] object-contain"
            />
          )}
          <div>
            <div className="text-lg font-bold">{settings.shopName}</div>
            <div className="text-sm font-semibold">{report.title}</div>
          </div>
        </div>
        <div className="text-left text-xs">
          <div>الفترة: {report.rangeLabel}</div>
          <div>تاريخ الطباعة: {formatDateTime(new Date().toISOString())}</div>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 mb-4 border border-black p-3">
        <div>
          <div className="text-[11px]">إجمالي المبيعات ({report.salesCount} فاتورة)</div>
          <div className="text-sm font-bold font-num">{formatCurrency(report.totalSales)}</div>
        </div>
        <div>
          <div className="text-[11px]">تكلفة البضاعة</div>
          <div className="text-sm font-bold font-num">{formatCurrency(report.totalCost)}</div>
        </div>
        <div>
          <div className="text-[11px]">إجمالي المصروفات</div>
          <div className="text-sm font-bold font-num">{formatCurrency(report.totalExpenses)}</div>
        </div>
        <div>
          <div className="text-[11px]">صافي الربح</div>
          <div className="text-sm font-bold font-num">{formatCurrency(report.netProfit)}</div>
        </div>
      </div>

      <div className="mb-4">
        <div className="font-bold mb-1">تفصيل طرق التحصيل والتدفقات النقدية</div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 border-t border-black pt-2">
          <div className="flex justify-between"><span>كاش</span><span className="font-num">{formatCurrency(report.cashSales)}</span></div>
          <div className="flex justify-between"><span>فودافون كاش</span><span className="font-num">{formatCurrency(report.vodafoneSales)}</span></div>
          <div className="flex justify-between"><span>إنستا باي</span><span className="font-num">{formatCurrency(report.instapaySales)}</span></div>
          <div className="flex justify-between"><span>مبيعات آجل جديدة</span><span className="font-num">{formatCurrency(report.creditNew)}</span></div>
          <div className="flex justify-between"><span>تحصيلات آجل (كاش)</span><span className="font-num">{formatCurrency(report.creditCollectionsCash)}</span></div>
          <div className="flex justify-between"><span>تحصيلات آجل (محافظ)</span><span className="font-num">{formatCurrency(report.creditCollectionsWallet)}</span></div>
          <div className="flex justify-between font-bold col-span-2 border-t border-dashed border-black pt-1 mt-1">
            <span>صافي النقدية الداخلة للخزينة بعد المصروفات</span>
            <span className="font-num">{formatCurrency(report.netCashFlow)}</span>
          </div>
        </div>
      </div>

      {report.categoryRows.length > 0 && (
        <div className="mb-4">
          <div className="font-bold mb-1">أداء الأقسام والفئات</div>
          <table className="w-full border-collapse border border-black text-xs">
            <thead>
              <tr className="border-b border-black">
                <th className="text-right p-1.5">الفئة</th>
                <th className="text-center p-1.5">المباع</th>
                <th className="text-left p-1.5">المبيعات</th>
                <th className="text-left p-1.5">التكلفة</th>
                <th className="text-left p-1.5">الربح</th>
              </tr>
            </thead>
            <tbody>
              {report.categoryRows.map((row) => (
                <tr key={row.name} className="border-b border-black/30">
                  <td className="p-1.5">{row.name}</td>
                  <td className="p-1.5 text-center font-num">{row.qtyLabel}</td>
                  <td className="p-1.5 text-left font-num">{formatCurrency(row.revenue)}</td>
                  <td className="p-1.5 text-left font-num">{formatCurrency(row.cost)}</td>
                  <td className="p-1.5 text-left font-num font-bold">{formatCurrency(row.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {report.expenseRows.length > 0 && (
        <div>
          <div className="font-bold mb-1">تفصيل المصروفات</div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 border-t border-black pt-2">
            {report.expenseRows.map((row) => (
              <div key={row.category} className="flex justify-between">
                <span>{row.category}</span>
                <span className="font-num">{formatCurrency(row.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
