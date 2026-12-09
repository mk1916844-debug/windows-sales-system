import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Plus, Split, Users, X } from 'lucide-react';
import {
  CafeTable, CartItem, Category, CompleteSaleInput, ImmediatePaymentMethod, PosUser,
  Product, RoastLevel, SaleRecord, TableBill, TableBillShare, TablePayment,
} from '../types';
import { formatCurrency, generateId } from '../utils/format';

interface Props {
  tables: CafeTable[];
  categories: Category[];
  products: Product[];
  staff: PosUser[];
  currentUser: PosUser;
  onUpdateTable: (number: number, updates: Partial<CafeTable>) => void;
  onCompleteSale: (params: CompleteSaleInput) => SaleRecord | null;
  onPrintSale: (sale: SaleRecord) => void;
}

const methods: ImmediatePaymentMethod[] = ['cash', 'vodafone', 'instapay'];
const methodLabel: Record<ImmediatePaymentMethod, string> = { cash: 'كاش', vodafone: 'فودافون كاش', instapay: 'إنستا باي' };
const statusInfo = {
  available: { label: 'متاحة', color: 'emerald' }, active: { label: 'شغالة', color: 'amber' },
  reserved: { label: 'محجوزة', color: 'blue' }, cleaning: { label: 'تتنضف', color: 'stone' },
};
const inputClass = 'w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm text-stone-900 dark:text-stone-100';
const buttonClass = 'rounded-lg px-3 py-2 text-sm font-semibold transition-colors';
const newBill = (name = 'فاتورة ١'): TableBill => ({ id: generateId('bill'), name, items: [], payments: [] });
const totalOf = (items: CartItem[]) => items.reduce((sum, item) => sum + item.lineTotal, 0);
const paidOf = (bill: TableBill) => bill.payments.reduce((sum, p) => sum + p.amount, 0);

export const TablesView: React.FC<Props> = ({ tables, categories, products, staff, currentUser, onUpdateTable, onCompleteSale, onPrintSale }) => {
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [selectedBillId, setSelectedBillId] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [productId, setProductId] = useState('');
  const [grams, setGrams] = useState('250');
  const [roast, setRoast] = useState<RoastLevel>('وسط');
  const [grind, setGrind] = useState('');
  const [sugar, setSugar] = useState('بدون تحديد');
  const [qty, setQty] = useState('1');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [splitName, setSplitName] = useState('');
  const [shareName, setShareName] = useState('');
  const [shareAmount, setShareAmount] = useState('');
  const [payerName, setPayerName] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<ImmediatePaymentMethod>('cash');
  const [destination, setDestination] = useState<number | ''>('');
  const [message, setMessage] = useState('');
  const [customer, setCustomer] = useState('');
  const [guestCount, setGuestCount] = useState('2');
  const [serviceMode, setServiceMode] = useState<'lounge' | 'outdoor'>('lounge');
  const [staffId, setStaffId] = useState(currentUser.isOwner ? '' : currentUser.id);

  const selectedTable = tables.find(t => t.number === selectedNumber);
  const categoriesSorted = useMemo(() => [...categories].sort((a, b) => a.order - b.order), [categories]);
  const activeCategory = categoriesSorted.find(c => c.id === categoryId) ?? categoriesSorted[0];
  const categoryProducts = products.filter(p => p.active && p.categoryId === activeCategory?.id).sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const chosenProduct = categoryProducts.find(p => p.id === productId) ?? categoryProducts[0];
  const statusCounts = tables.reduce((a, t) => { a[t.status] += 1; return a; }, { available: 0, active: 0, reserved: 0, cleaning: 0 });
  const outstanding = tables.reduce((sum, t) => sum + t.bills.reduce((s, b) => s + Math.max(0, totalOf(b.items) - paidOf(b)), 0), 0);

  const update = (table: CafeTable, changes: Partial<CafeTable>) => onUpdateTable(table.number, changes);
  const changeBill = (table: CafeTable, billId: string, transform: (bill: TableBill) => TableBill, extra: Partial<CafeTable> = {}) =>
    update(table, { ...extra, bills: table.bills.map(b => b.id === billId ? transform(b) : b) });
  const openTable = (table: CafeTable) => {
    setSelectedNumber(table.number); setCustomer(table.customerName ?? ''); setGuestCount(String(table.guestCount ?? 2));
    setSelectedBillId(table.bills[0]?.id ?? ''); setServiceMode(table.serviceMode ?? 'lounge'); setStaffId(table.assignedStaffId ?? (currentUser.isOwner ? '' : currentUser.id));
    setMessage(''); setSelectedItems([]);
  };
  const saveDetails = () => {
    if (!selectedTable) return;
    const assigned = staff.find(s => s.id === staffId);
    const initial = selectedTable.bills.length ? selectedTable.bills : [newBill()];
    update(selectedTable, { status: 'active', serviceMode, guestCount: Math.max(1, Number(guestCount) || 1), customerName: customer.trim() || undefined,
      assignedStaffId: assigned?.id, assignedStaffName: assigned?.displayName, openedAt: selectedTable.openedAt ?? new Date().toISOString(), bills: initial });
    setMessage('اتحفظت بيانات الترابيزة');
  };
  const addProduct = () => {
    if (!selectedTable || !chosenProduct || !activeCategory) return;
    const bill = selectedTable.bills.find((b) => b.id === selectedBillId) ?? selectedTable.bills[0] ?? newBill();
    const count = Math.max(1, Number(qty) || 1);
    const weight = Math.max(1, Number(grams) || 250);
    const unitPrice = activeCategory.mode === 'weight' ? Number((chosenProduct.price * weight / 1000).toFixed(2)) : chosenProduct.price;
    const cost = activeCategory.mode === 'weight' ? Number((chosenProduct.costPrice * weight / 1000).toFixed(2)) : chosenProduct.costPrice;
    const item: CartItem = { id: generateId('item'), productId: chosenProduct.id, categoryId: activeCategory.id, name: chosenProduct.name,
      mode: activeCategory.mode, roast: activeCategory.mode === 'weight' ? (chosenProduct.roastLevels?.includes(roast) ? roast : chosenProduct.roastLevels?.[0]) : undefined,
      weightGrams: activeCategory.mode === 'weight' ? weight : undefined, qty: count, unitPrice, costTotal: Number((cost * count).toFixed(2)),
      lineTotal: Number((unitPrice * count).toFixed(2)), serviceMode, grind: activeCategory.mode === 'weight' && grind ? grind : undefined,
      note: activeCategory.mode === 'drink' && sugar !== 'بدون تحديد' ? `سكر: ${sugar}` : undefined };
    const bills = selectedTable.bills.length ? selectedTable.bills : [bill];
    const target = bills.find((b) => b.id === bill.id) ?? bills[0];
    update(selectedTable, { status: 'active', serviceMode, openedAt: selectedTable.openedAt ?? new Date().toISOString(), bills: bills.map(b => b.id === target.id ? { ...b, items: [...b.items, item] } : b) });
    setSelectedBillId(target.id);
    setQty('1');
  };
  const addPayment = (table: CafeTable, bill: TableBill, amount: number, name: string, method: ImmediatePaymentMethod) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (amount > totalOf(bill.items) - paidOf(bill) + 0.01) { setMessage('المبلغ أكبر من المتبقي على الفاتورة'); return; }
    const payment: TablePayment = { id: generateId('payment'), amount: Number(amount.toFixed(2)), method, paidAt: new Date().toISOString(), paidById: currentUser.id, paidByName: currentUser.displayName, payerName: name.trim() || undefined };
    changeBill(table, bill.id, b => ({ ...b, payments: [...b.payments, payment] }));
  };
  const settleBill = (table: CafeTable, bill: TableBill) => {
    const total = totalOf(bill.items);
    if (!bill.items.length || Math.abs(paidOf(bill) - total) > 0.01) { setMessage('لازم المدفوعات تساوي إجمالي الفاتورة بالضبط'); return; }
    const breakdown: Partial<Record<ImmediatePaymentMethod, number>> = {};
    bill.payments.forEach(p => { breakdown[p.method] = (breakdown[p.method] ?? 0) + p.amount; });
    const mostUsed = methods.reduce((best, method) => (breakdown[method] ?? 0) > (breakdown[best] ?? 0) ? method : best, 'cash');
    const sale = onCompleteSale({ items: bill.items, paymentMethod: mostUsed, paymentBreakdown: breakdown, serviceMode: table.serviceMode, tableNumber: table.number });
    if (!sale) { setMessage('تعذر إتمام البيع'); return; }
    onPrintSale(sale);
    const remaining = table.bills.filter(b => b.id !== bill.id);
    update(table, { bills: remaining, status: remaining.length ? 'active' : 'available', ...(remaining.length ? {} : { serviceMode: undefined, guestCount: undefined, customerName: undefined, assignedStaffId: undefined, assignedStaffName: undefined, openedAt: undefined }) });
    setMessage('تم إغلاق الفاتورة');
  };
  const splitItems = (table: CafeTable, bill: TableBill) => {
    if (bill.payments.length) { setMessage('انقل الأصناف لفواتير منفصلة قبل تسجيل أي دفعات'); return; }
    const moved = bill.items.filter(i => selectedItems.includes(i.id));
    if (!moved.length) return;
    const newOne = { ...newBill(splitName.trim() || `فاتورة ${table.bills.length + 1}`), items: moved };
    update(table, { bills: [...table.bills.map(b => b.id === bill.id ? { ...b, items: b.items.filter(i => !selectedItems.includes(i.id)) } : b), newOne] });
    setSelectedBillId(newOne.id);
    setSelectedItems([]); setSplitName('');
  };
  const addBill = (table: CafeTable) => {
    const bill = newBill(`فاتورة ${table.bills.length + 1}`);
    update(table, { status: 'active', bills: [...table.bills, bill] });
    setSelectedBillId(bill.id);
  };
  const equalShares = (table: CafeTable, bill: TableBill) => {
    const count = Math.max(1, Number(guestCount) || 1), total = totalOf(bill.items), unit = Math.floor(total / count * 100) / 100;
    const shares: TableBillShare[] = Array.from({ length: count }, (_, i) => ({ id: generateId('share'), name: `ضيف ${i + 1}`, amount: i === count - 1 ? Number((total - unit * (count - 1)).toFixed(2)) : unit }));
    changeBill(table, bill.id, b => ({ ...b, shares }));
  };
  const addShare = (table: CafeTable, bill: TableBill) => {
    const amount = Number(shareAmount); if (!shareName.trim() || !Number.isFinite(amount) || amount <= 0) return;
    if ((bill.shares ?? []).reduce((sum, share) => sum + share.amount, 0) + amount > totalOf(bill.items) + 0.01) { setMessage('مجموع حصص الضيوف لا يمكن أن يتجاوز إجمالي الفاتورة'); return; }
    changeBill(table, bill.id, b => ({ ...b, shares: [...(b.shares ?? []), { id: generateId('share'), name: shareName.trim(), amount }] }));
    setShareName(''); setShareAmount('');
  };
  const changeStatus = (table: CafeTable, status: CafeTable['status']) => {
    if (status === 'active') { openTable(table); return; }
    if (status === 'available' && table.bills.length) { setMessage('أغلق فواتير الترابيزة أولًا قبل إتاحتها'); setSelectedNumber(table.number); return; }
    update(table, { status, ...(status === 'available' && !table.bills.length ? { serviceMode: undefined, guestCount: undefined, customerName: undefined, assignedStaffId: undefined, assignedStaffName: undefined, openedAt: undefined } : {}) });
  };
  const transfer = (table: CafeTable) => {
    const target = tables.find(t => t.number === destination && t.number !== table.number); if (!target) return;
    if (target.bills.length && !window.confirm(`هتندمج فواتير ترابيزة ${table.number} مع ترابيزة ${target.number}؟`)) return;
    const bills = [...target.bills, ...table.bills];
    update(target, { status: 'active', bills, serviceMode: target.serviceMode ?? table.serviceMode, guestCount: (target.guestCount ?? 0) + (table.guestCount ?? 0), customerName: target.customerName ?? table.customerName, openedAt: target.openedAt ?? table.openedAt });
    update(table, { status: 'available', bills: [], serviceMode: undefined, guestCount: undefined, customerName: undefined, assignedStaffId: undefined, assignedStaffName: undefined, openedAt: undefined });
    setSelectedNumber(target.number); setDestination(''); setMessage('تم النقل والدمج');
  };

  const editDialog = selectedTable;
  return <div dir="rtl" className="space-y-4 text-stone-900 dark:text-stone-100">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      {(['available', 'active', 'reserved', 'cleaning'] as const).map(status => <div key={status} className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><div className="text-xs text-stone-500">{statusInfo[status].label}</div><div className="mt-1 text-2xl font-bold">{statusCounts[status]}</div></div>)}
      <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><div className="text-xs text-stone-500">المتبقي على الترابيزات</div><div className="mt-1 text-lg font-bold">{formatCurrency(outstanding)}</div></div>
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 20 }, (_, i) => tables.find(t => t.number === i + 1) ?? ({ id: `table-${i + 1}`, number: i + 1, status: 'available', bills: [] } as CafeTable)).map(table => {
        const status = statusInfo[table.status]; const billTotal = table.bills.reduce((sum, b) => sum + totalOf(b.items), 0); const due = table.bills.reduce((sum, b) => sum + Math.max(0, totalOf(b.items) - paidOf(b)), 0);
        return <article key={table.number} className={`overflow-hidden rounded-xl border bg-white dark:bg-stone-900 ${table.status === 'active' ? 'border-amber-400 dark:border-amber-700' : 'border-stone-200 dark:border-stone-800'}`}>
          <button type="button" onClick={() => openTable(table)} className="w-full p-4 text-right hover:bg-stone-50 dark:hover:bg-stone-800/60"><div className="flex items-start justify-between"><span className="text-2xl font-black">{table.number}</span><span className={`rounded-full bg-${status.color}-100 px-2 py-1 text-xs font-semibold text-${status.color}-800 dark:bg-${status.color}-950 dark:text-${status.color}-300`}>{status.label}</span></div><div className="mt-3 text-sm text-stone-500">{table.customerName || (table.status === 'reserved' ? 'حجز بدون موعد' : 'بدون اسم')}</div><div className="mt-1 text-xs text-stone-500">{table.bills.length} فواتير · {table.bills.reduce((s, b) => s + b.items.length, 0)} أصناف</div>{table.bills.length > 0 && <div className="mt-3 flex justify-between border-t border-stone-100 pt-2 text-xs dark:border-stone-800"><span>الإجمالي {formatCurrency(billTotal)}</span><b className="text-amber-700 dark:text-amber-400">باقي {formatCurrency(due)}</b></div>}</button>
          <div className="flex gap-1 border-t border-stone-100 p-2 dark:border-stone-800">{(['reserved', 'cleaning', 'available'] as const).map(s => <button key={s} type="button" onClick={() => changeStatus(table, s)} className="flex-1 rounded-md bg-stone-100 px-1 py-1.5 text-[10px] hover:bg-stone-200 dark:bg-stone-800">{statusInfo[s].label}</button>)}</div>
        </article>;
      })}
    </div>
    {editDialog && <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-3 sm:p-6" onClick={e => { if (e.target === e.currentTarget) setSelectedNumber(null); }}><section dir="rtl" className="my-auto w-full max-w-5xl rounded-2xl bg-stone-50 shadow-2xl dark:bg-stone-950">
      <header className="sticky top-0 z-10 flex items-center justify-between rounded-t-2xl border-b border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><div><h2 className="text-xl font-bold">ترابيزة {editDialog.number}</h2><p className="text-xs text-stone-500">{editDialog.customerName || 'إدارة الطلب والفواتير'}</p></div><button type="button" onClick={() => setSelectedNumber(null)} className="rounded-lg p-2 hover:bg-stone-100 dark:hover:bg-stone-800"><X className="h-5 w-5" /></button></header>
      <div className="grid gap-4 p-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2"><div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><h3 className="mb-3 font-bold">بيانات الترابيزة</h3><div className="space-y-2"><input className={inputClass} placeholder="اسم العميل" value={customer} onChange={e => setCustomer(e.target.value)} /><div className="grid grid-cols-2 gap-2"><label className="text-xs">عدد الضيوف<input type="number" min="1" className={`${inputClass} mt-1`} value={guestCount} onChange={e => setGuestCount(e.target.value)} /></label><label className="text-xs">طريقة الخدمة<select className={`${inputClass} mt-1`} value={serviceMode} onChange={e => setServiceMode(e.target.value as 'lounge' | 'outdoor')}><option value="lounge">صالة</option><option value="outdoor">خارجي</option></select></label></div><label className="block text-xs">الموظف المسؤول<select className={`${inputClass} mt-1`} value={staffId} onChange={e => setStaffId(e.target.value)}><option value="">بدون تعيين</option>{staff.filter(s => s.active && !s.isOwner).map(s => <option key={s.id} value={s.id}>{s.displayName}</option>)}</select></label><button type="button" onClick={saveDetails} className={`${buttonClass} w-full bg-stone-900 text-white dark:bg-amber-600 dark:text-stone-950`}>حفظ وفتح الترابيزة</button></div></div>
          <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><h3 className="mb-3 font-bold">نقل / دمج ترابيزة</h3><div className="flex gap-2"><select className={inputClass} value={destination} onChange={e => setDestination(e.target.value ? Number(e.target.value) : '')}><option value="">اختار الوجهة</option>{tables.filter(t => t.number !== editDialog.number && t.status !== 'reserved' && t.status !== 'cleaning').map(t => <option key={t.id} value={t.number}>ترابيزة {t.number} ({statusInfo[t.status].label})</option>)}</select><button type="button" onClick={() => transfer(editDialog)} className="rounded-lg bg-indigo-600 px-3 text-white" title="نقل ودمج"><ArrowLeftRight className="h-4 w-4" /></button></div></div>
        </div>
        <div className="space-y-4 lg:col-span-3"><div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><h3 className="mb-3 font-bold">إضافة طلب</h3><div className="mb-3 flex flex-wrap gap-2">{categoriesSorted.map(c => <button key={c.id} type="button" onClick={() => { setCategoryId(c.id); setProductId(''); }} className={`${buttonClass} ${c.id === activeCategory?.id ? 'bg-amber-600 text-white' : 'bg-stone-100 dark:bg-stone-800'}`}>{c.name}</button>)}</div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3"><select className={inputClass} value={chosenProduct?.id ?? ''} onChange={e => setProductId(e.target.value)}>{categoryProducts.map(p => <option key={p.id} value={p.id}>{p.name} · {formatCurrency(p.price)}{activeCategory?.mode === 'weight' ? '/كجم' : ''}</option>)}</select>{activeCategory?.mode === 'weight' && <><select className={inputClass} value={grams} onChange={e => setGrams(e.target.value)}><option value="125">١٢٥ جم</option><option value="250">٢٥٠ جم</option><option value="500">٥٠٠ جم</option><option value="1000">١ كجم</option></select><select className={inputClass} value={roast} onChange={e => setRoast(e.target.value as RoastLevel)}>{(chosenProduct?.roastLevels?.length ? chosenProduct.roastLevels : ['فاتح', 'وسط', 'غامق'] as RoastLevel[]).map(r => <option key={r} value={r}>تحميص {r}</option>)}</select><select className={inputClass} value={grind} onChange={e => setGrind(e.target.value)}><option value="">بدون طحن</option><option value="ناعم">طحن ناعم</option><option value="وسط">طحن وسط</option><option value="خشن">طحن خشن</option></select></>}{activeCategory?.mode === 'drink' && <select className={inputClass} value={sugar} onChange={e => setSugar(e.target.value)}>{['بدون تحديد', 'سادة', 'عالريحة', 'مظبوط', 'مانو', 'زيادة'].map(s => <option key={s}>{s}</option>)}</select>}<input className={inputClass} type="number" min="1" value={qty} onChange={e => setQty(e.target.value)} placeholder="الكمية" /><button type="button" onClick={addProduct} disabled={!chosenProduct} className={`${buttonClass} flex items-center justify-center gap-1 bg-emerald-700 text-white disabled:opacity-40`}><Plus className="h-4 w-4" /> إضافة للفاتورة</button></div></div>
          <div className="flex flex-wrap gap-2 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900"><select className={`${inputClass} max-w-xs`} value={selectedBillId} onChange={e => setSelectedBillId(e.target.value)}><option value="">اختر الفاتورة لإضافة الأصناف</option>{editDialog.bills.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select><button type="button" onClick={() => addBill(editDialog)} className={`${buttonClass} bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300`}>فاتورة جديدة</button></div>
          {editDialog.bills.map(bill => { const total = totalOf(bill.items), paid = paidOf(bill), remaining = total - paid; return <section key={bill.id} className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{bill.name}</h3><div className="text-sm">الإجمالي <b>{formatCurrency(total)}</b> · مدفوع {formatCurrency(paid)} · باقي <b className="text-amber-700">{formatCurrency(remaining)}</b></div></div>{bill.items.length === 0 ? <p className="py-4 text-center text-sm text-stone-500">لسه مفيش أصناف في الفاتورة</p> : <div className="mt-3 divide-y divide-stone-100 dark:divide-stone-800">{bill.items.map(item => <label key={item.id} className="flex items-center gap-2 py-2 text-sm"><input type="checkbox" checked={selectedItems.includes(item.id)} onChange={e => setSelectedItems(v => e.target.checked ? [...v, item.id] : v.filter(id => id !== item.id))} /><span className="min-w-0 flex-1"><b>{item.name}</b><span className="mr-2 text-xs text-stone-500">{item.qty} × {item.mode === 'weight' ? `${item.weightGrams}جم ${item.roast ?? ''}` : ''}{item.grind ? ` · ${item.grind}` : ''}{item.note ? ` · ${item.note}` : ''}</span></span><span>{formatCurrency(item.lineTotal)}</span></label>)}</div>}
            <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-100 pt-3 dark:border-stone-800"><input className={`${inputClass} max-w-44`} placeholder="اسم الفاتورة الجديدة" value={splitName} onChange={e => setSplitName(e.target.value)} /><button type="button" onClick={() => splitItems(editDialog, bill)} className="rounded-lg bg-indigo-100 px-3 py-2 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"><Split className="ml-1 inline h-3.5 w-3.5" />فصل المحدد لفاتورة</button><button type="button" onClick={() => equalShares(editDialog, bill)} className="rounded-lg bg-stone-100 px-3 py-2 text-xs font-semibold dark:bg-stone-800"><Users className="ml-1 inline h-3.5 w-3.5" />تقسيم بالتساوي على {guestCount} ضيوف</button></div>
            <div className="mt-2 flex flex-wrap gap-2"><input className={`${inputClass} max-w-36`} placeholder="اسم الضيف" value={shareName} onChange={e => setShareName(e.target.value)} /><input className={`${inputClass} max-w-32`} type="number" min="0.01" step="0.01" placeholder="حصة الضيف" value={shareAmount} onChange={e => setShareAmount(e.target.value)} /><button type="button" onClick={() => addShare(editDialog, bill)} className="rounded-lg bg-indigo-100 px-3 py-2 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">إضافة حصة ضيف</button></div>
            {!!bill.shares?.length && <div className="mt-2 space-y-1 rounded-lg bg-stone-50 p-2 dark:bg-stone-950"><div className="text-xs font-bold">حصص الضيوف</div>{bill.shares.map(share => { const sharePaid = bill.payments.filter(p => p.payerName === share.name).reduce((s, p) => s + p.amount, 0); return <div key={share.id} className="flex flex-wrap items-center gap-2 text-xs"><span className="min-w-20 flex-1">{share.name}: {formatCurrency(share.amount)} (باقي {formatCurrency(Math.max(0, share.amount - sharePaid))})</span><input className="w-24 rounded border border-stone-300 bg-white px-2 py-1 dark:border-stone-700 dark:bg-stone-900" type="number" min="0.01" max={Math.max(0, share.amount - sharePaid)} step="0.01" placeholder="المبلغ" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} /><select className="rounded border border-stone-300 bg-white p-1 dark:border-stone-700 dark:bg-stone-900" value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as ImmediatePaymentMethod)}>{methods.map(m => <option key={m} value={m}>{methodLabel[m]}</option>)}</select><button type="button" onClick={() => { const amount = Number(paymentAmount) || Math.min(share.amount - sharePaid, remaining); if (amount > share.amount - sharePaid + 0.01) { setMessage('المبلغ أكبر من باقي حصة الضيف'); return; } addPayment(editDialog, bill, amount, share.name, paymentMethod); setPaymentAmount(''); }} className="rounded bg-emerald-700 px-2 py-1 text-white">دفع</button></div>; })}</div>}
            <div className="mt-3 flex flex-wrap gap-2"><input className={`${inputClass} max-w-36`} placeholder="اسم الدافع" value={payerName} onChange={e => setPayerName(e.target.value)} /><input className={`${inputClass} max-w-32`} type="number" min="0.01" step="0.01" placeholder="مبلغ الدفع" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} /><select className={`${inputClass} max-w-40`} value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as ImmediatePaymentMethod)}>{methods.map(m => <option key={m} value={m}>{methodLabel[m]}</option>)}</select><button type="button" onClick={() => { addPayment(editDialog, bill, Number(paymentAmount), payerName, paymentMethod); setPaymentAmount(''); }} disabled={!paymentAmount || Number(paymentAmount) <= 0} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-40">تسجيل دفعة جزئية</button><button type="button" onClick={() => settleBill(editDialog, bill)} disabled={!bill.items.length || Math.abs(remaining) > 0.01} className="flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"><Check className="h-4 w-4" />إتمام البيع</button></div>
            {!!bill.payments.length && <div className="mt-3 text-xs text-stone-500">الدفعات: {bill.payments.map(p => `${p.payerName || p.paidByName || 'دافع'} ${formatCurrency(p.amount)} (${methodLabel[p.method]})`).join(' · ')}</div>}
          </section>; })}
        </div>
      </div>{message && <div className="border-t border-stone-200 px-4 py-3 text-sm text-emerald-700 dark:border-stone-800 dark:text-emerald-400">{message}</div>}
    </section></div>}
  </div>;
};
