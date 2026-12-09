import React, { useMemo, useState } from 'react';
import { Check, Minus, Plus, Printer, Trash2, X } from 'lucide-react';
import {
  CartItem,
  Category,
  CreditCustomer,
  PaymentMethod,
  Product,
  SaleRecord,
} from '../types';
import { formatCurrency, formatDateTime, formatWeightGrams, generateId } from '../utils/format';

interface Props {
  sale: SaleRecord;
  categories: Category[];
  products: Product[];
  customers: CreditCustomer[];
  onSave: (
    saleId: string,
    updates: {
      items: CartItem[];
      paymentMethod: PaymentMethod;
      customerId?: string;
      paidNow?: number;
      downPaymentMethod?: 'cash' | 'vodafone' | 'instapay';
      discount?: number;
      note?: string;
    }
  ) => SaleRecord | null;
  onPrintSale: (sale: SaleRecord) => void;
  onClose: () => void;
}

export const EditSaleModal: React.FC<Props> = ({
  sale,
  categories,
  products,
  customers,
  onSave,
  onPrintSale,
  onClose,
}) => {
  const [items, setItems] = useState<CartItem[]>(() => sale.items.map((i) => ({ ...i })));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(sale.paymentMethod);
  const [customerId, setCustomerId] = useState<string>(sale.customerId || customers[0]?.id || '');
  const [paidNowStr, setPaidNowStr] = useState<string>(String(sale.paidNow));
  const [downPaymentMethod, setDownPaymentMethod] = useState<'cash' | 'vodafone' | 'instapay'>(
    sale.downPaymentMethod || 'cash'
  );
  const [discountStr, setDiscountStr] = useState<string>(sale.discount ? String(sale.discount) : '0');
  const [note, setNote] = useState<string>(sale.note || '');
  const [addProdId, setAddProdId] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const subtotal = useMemo(
    () => Number(items.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2)),
    [items]
  );
  const discountNum = Math.min(subtotal, Math.max(0, Number(discountStr) || 0));
  const finalTotal = Number(Math.max(0, subtotal - discountNum).toFixed(2));
  const paidNowNum = Math.min(Math.max(0, Number(paidNowStr) || 0), finalTotal);
  const creditRemaining = Math.max(0, Number((finalTotal - paidNowNum).toFixed(2)));

  const updateItemQty = (lineId: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (item.id !== lineId) return item;
          const nextQty = item.qty + delta;
          if (nextQty <= 0) return null;
          const unitCost = item.qty > 0 ? item.costTotal / item.qty : 0;
          return {
            ...item,
            qty: nextQty,
            lineTotal: Number((nextQty * item.unitPrice).toFixed(2)),
            costTotal: Number((nextQty * unitCost).toFixed(2)),
          };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const updateItemUnitPrice = (lineId: string, rawVal: string) => {
    const val = Number(rawVal);
    if (!Number.isFinite(val) || val < 0) return;
    setItems((prev) =>
      prev.map((item) =>
        item.id === lineId
          ? {
              ...item,
              unitPrice: val,
              lineTotal: Number((item.qty * val).toFixed(2)),
            }
          : item
      )
    );
  };

  const removeLine = (lineId: string) => {
    setItems((prev) => prev.filter((i) => i.id !== lineId));
  };

  const handleAddProductToSale = () => {
    const prod = products.find((p) => p.id === addProdId);
    if (!prod) return;
    const cat = categories.find((c) => c.id === prod.categoryId);
    const mode = cat?.mode || 'drink';
    const isWeight = mode === 'weight';
    const weightGrams = isWeight ? 250 : undefined;
    const unitPrice = isWeight ? Number(((prod.price * 250) / 1000).toFixed(2)) : prod.price;
    const unitCost = isWeight ? Number(((prod.costPrice * 250) / 1000).toFixed(2)) : prod.costPrice;

    setItems((prev) => [
      ...prev,
      {
        id: generateId('line'),
        productId: prod.id,
        categoryId: prod.categoryId,
        name: prod.name,
        mode,
        roast: isWeight ? prod.roastLevels?.[0] || 'وسط' : undefined,
        weightGrams,
        qty: 1,
        unitPrice,
        costTotal: unitCost,
        lineTotal: unitPrice,
        isIceCup: prod.isIceCup,
      },
    ]);
    setAddProdId('');
  };

  const handleSubmit = (shouldPrint: boolean) => {
    if (items.length === 0) {
      setErrorMsg('يجب أن تحتوي الفاتورة على صنف واحد على الأقل');
      return;
    }
    if (paymentMethod === 'credit' && !customerId) {
      setErrorMsg('يرجى اختيار العميل لحساب الآجل');
      return;
    }
    const updated = onSave(sale.id, {
      items,
      paymentMethod,
      customerId: paymentMethod === 'credit' ? customerId : undefined,
      paidNow: paymentMethod === 'credit' ? paidNowNum : finalTotal,
      downPaymentMethod: paymentMethod === 'credit' ? downPaymentMethod : undefined,
      discount: discountNum,
      note,
    });
    if (!updated) {
      setErrorMsg('لم يتم حفظ التعديل. تحقق من صلاحية الخصم وحالة الفاتورة، ثم حاول مرة أخرى. لم تُغلق نافذة التعديل.');
      return;
    }
    if (updated && shouldPrint) {
      onPrintSale(updated);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/80">
          <div>
            <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
              تعديل الفاتورة <span className="font-num">#{sale.receiptNo}</span>
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 font-num mt-0.5">
              {formatDateTime(sale.timestamp)} · يتم تسوية المخزون وحساب الآجل تلقائياً
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-500 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-800 cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          {/* Items List */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-stone-600 dark:text-stone-400">
              أصناف الفاتورة ({items.length})
            </div>
            <div className="border border-stone-200 dark:border-stone-800 rounded-lg divide-y divide-stone-100 dark:divide-stone-800 overflow-hidden">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-stone-950/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-stone-900 dark:text-stone-100">
                      {item.name}
                      {item.roast ? ` (${item.roast})` : ''}
                      {item.note ? ` — سكر ${item.note}` : ''}
                    </div>
                    {item.mode === 'weight' && item.weightGrams && (
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 font-num">
                        الوزن: {formatWeightGrams(item.weightGrams)}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-stone-500 dark:text-stone-400">السعر:</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={item.unitPrice}
                        onChange={(e) => updateItemUnitPrice(item.id, e.target.value)}
                        className="w-20 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2 py-1 text-xs font-num font-bold text-center"
                      />
                    </div>

                    <div className="flex items-center border border-stone-200 dark:border-stone-700 rounded-lg overflow-hidden">
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.id, -1)}
                        className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2 text-xs font-num font-bold text-stone-900 dark:text-stone-100">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.id, 1)}
                        className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="w-16 text-left text-xs font-num font-bold text-amber-800 dark:text-amber-400">
                      {formatCurrency(item.lineTotal)}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeLine(item.id)}
                      className="p-1 text-stone-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      title="حذف الصنف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add extra item to invoice */}
            <div className="flex items-center gap-2 pt-1">
              <select
                value={addProdId}
                onChange={(e) => setAddProdId(e.target.value)}
                className="flex-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-xs font-semibold"
              >
                <option value="">+ إضافة صنف آخر للفاتورة...</option>
                {products
                  .filter((p) => p.active)
                  .map((p) => {
                    const cat = categories.find((c) => c.id === p.categoryId);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name} ({cat?.name}) — {formatCurrency(p.price)}
                        {cat?.mode === 'weight' ? '/كجم (ربع)' : ''}
                      </option>
                    );
                  })}
              </select>
              <button
                type="button"
                disabled={!addProdId}
                onClick={handleAddProductToSale}
                className="px-3.5 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 text-white dark:text-stone-950 text-xs font-bold disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                إضافة
              </button>
            </div>
          </div>

          {/* Discount & Note */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-stone-200 dark:border-stone-800">
            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                خصم على الفاتورة (ج.م)
              </label>
              <input
                type="number"
                min="0"
                max={subtotal}
                step="1"
                value={discountStr}
                onChange={(e) => setDiscountStr(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm font-num font-bold"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                ملاحظة على الفاتورة (تظهر في الطباعة)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="مثال: طلب تيك أواي أو خصم خاص للعميل"
                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Payment Method */}
          <div className="space-y-2.5 pt-2 border-t border-stone-200 dark:border-stone-800">
            <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400">
              طريقة الدفع
            </label>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { id: 'cash', label: 'كاش' },
                  { id: 'vodafone', label: 'فودافون' },
                  { id: 'instapay', label: 'إنستا باي' },
                  { id: 'credit', label: 'آجل' },
                ] as { id: PaymentMethod; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={`py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    paymentMethod === m.id
                      ? 'bg-stone-900 dark:bg-amber-600 border-stone-900 dark:border-amber-600 text-white dark:text-stone-950'
                      : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {paymentMethod === 'credit' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-3">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    العميل
                  </label>
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2 py-1.5 text-xs font-semibold"
                  >
                    <option value="">-- اختر العميل --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    المدفوع مقدم
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={finalTotal}
                    value={paidNowStr}
                    onChange={(e) => setPaidNowStr(e.target.value)}
                    className="w-full rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2 py-1.5 text-xs font-num font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    طريقة المقدم (المتبقي {formatCurrency(creditRemaining)})
                  </label>
                  <select
                    value={downPaymentMethod}
                    onChange={(e) =>
                      setDownPaymentMethod(e.target.value as 'cash' | 'vodafone' | 'instapay')
                    }
                    className="w-full rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2 py-1.5 text-xs font-semibold"
                  >
                    <option value="cash">كاش</option>
                    <option value="vodafone">فودافون كاش</option>
                    <option value="instapay">إنستا باي</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="text-xs font-bold text-red-600 dark:text-red-400">{errorMsg}</div>
          )}

          {/* Summary & Actions */}
          <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-stone-500 dark:text-stone-400">الإجمالي النهائي</div>
              <div className="text-xl font-bold font-num text-stone-900 dark:text-stone-100">
                {formatCurrency(finalTotal)}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>حفظ التعديلات</span>
              </button>
              <button
                type="button"
                onClick={() => handleSubmit(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>حفظ وطباعة</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
