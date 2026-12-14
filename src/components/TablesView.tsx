import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Minus, Pencil, Plus, Split, Trash2, Users, X } from 'lucide-react';
import {
  CafeTable, CartItem, Category, CompleteSaleInput, ImmediatePaymentMethod, PosUser,
  Product, RoastLevel, SaleRecord, TableBill, TableBillDeletion, TableBillEdit, TableBillShare, TablePayment,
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
const billHasContent = (bill: TableBill) => Boolean(bill.items?.length || bill.payments?.length || bill.shares?.length);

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
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemDraft, setEditItemDraft] = useState<{ qty: string; roast: string; grind: string; note: string }>({ qty: '1', roast: '', grind: '', note: '' });
  const [editingDetails, setEditingDetails] = useState(false);

  const selectedTable = tables.find(t => t.number === selectedNumber);
  const categoriesSorted = useMemo(() => [...categories].sort((a, b) => a.order - b.order), [categories]);
  const activeCategory = categoriesSorted.find(c => c.id === categoryId) ?? categoriesSorted[0];
  const categoryProducts = products.filter(p => p.active && p.categoryId === activeCategory?.id && (!p.serviceModes?.length || p.serviceModes.includes(serviceMode))).sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const chosenProduct = categoryProducts.find(p => p.id === productId) ?? categoryProducts[0];
  const statusCounts = tables.reduce((a, t) => { a[t.status] += 1; return a; }, { available: 0, active: 0, reserved: 0, cleaning: 0 });
  const outstanding = tables.reduce((sum, t) => sum + t.bills.reduce((s, b) => s + Math.max(0, totalOf(b.items) - paidOf(b)), 0), 0);

  const update = (table: CafeTable, changes: Partial<CafeTable>) => onUpdateTable(table.number, changes);
  const changeBill = (table: CafeTable, billId: string, transform: (bill: TableBill) => TableBill, extra: Partial<CafeTable> = {}) =>
    update(table, { ...extra, bills: table.bills.map(b => b.id === billId ? transform(b) : b) });
  const auditEntry = (action: TableBillEdit['action'], itemName: string, details: string): TableBillEdit => ({
    id: generateId('bill-edit'), editedAt: new Date().toISOString(), actorId: currentUser.id,
    actorName: currentUser.displayName, action, itemName, details,
  });
  const canKeepBillFloor = (bill: TableBill, items: CartItem[]) => {
    const nextTotal = totalOf(items);
    const paid = paidOf(bill);
    const shares = (bill.shares ?? []).reduce((sum, share) => sum + share.amount, 0);
    if (nextTotal + 0.01 < Math.max(paid, shares)) {
      setMessage(`لا يمكن خفض إجمالي الفاتورة عن المدفوع (${formatCurrency(paid)}) أو مجموع حصص الضيوف (${formatCurrency(shares)})`);
      return false;
    }
    return true;
  };
  const openTable = (table: CafeTable) => {
    setSelectedNumber(table.number); setCustomer(table.customerName ?? ''); setGuestCount(String(table.guestCount ?? 2));
    setSelectedBillId(table.bills[0]?.id ?? ''); setServiceMode(table.serviceMode ?? 'lounge'); setStaffId(table.assignedStaffId ?? (currentUser.isOwner ? '' : currentUser.id));
    setMessage(''); setSelectedItems([]); setEditingDetails(false);
  };
  const saveDetails = () => {
    if (!selectedTable) return;
    const assigned = staff.find(s => s.id === staffId);
    const initial = selectedTable.bills.length ? selectedTable.bills : [newBill()];
    update(selectedTable, { status: 'active', serviceMode, guestCount: Math.max(1, Number(guestCount) || 1), customerName: customer.trim() || undefined,
      assignedStaffId: assigned?.id, assignedStaffName: assigned?.displayName, openedAt: selectedTable.openedAt ?? new Date().toISOString(), bills: initial });
    setEditingDetails(false);
    setMessage('اتحفظت بيانات الترابيزة');
  };
  const addProduct = (productToAdd = chosenProduct) => {
    if (!selectedTable || !productToAdd || !activeCategory) return;
    const bill = selectedTable.bills.find((b) => b.id === selectedBillId) ?? selectedTable.bills[0] ?? newBill();
    const count = Math.max(1, Number(qty) || 1);
    const weight = Math.max(1, Number(grams) || 250);
    const unitPrice = activeCategory.mode === 'weight' ? Number((productToAdd.price * weight / 1000).toFixed(2)) : productToAdd.price;
    const cost = activeCategory.mode === 'weight' ? Number((productToAdd.costPrice * weight / 1000).toFixed(2)) : productToAdd.costPrice;
    const item: CartItem = { id: generateId('item'), productId: productToAdd.id, categoryId: activeCategory.id, name: productToAdd.name,
      mode: activeCategory.mode, roast: activeCategory.mode === 'weight' ? (productToAdd.roastLevels?.includes(roast) ? roast : productToAdd.roastLevels?.[0]) : undefined,
      weightGrams: activeCategory.mode === 'weight' ? weight : undefined, qty: count, unitPrice, costTotal: Number((cost * count).toFixed(2)),
      lineTotal: Number((unitPrice * count).toFixed(2)), serviceMode, grind: activeCategory.mode === 'weight' && grind ? grind : undefined,
      note: activeCategory.mode === 'drink' && sugar !== 'بدون تحديد' ? `سكر: ${sugar}` : undefined };
    const bills = selectedTable.bills.length ? selectedTable.bills : [bill];
    const target = bills.find((b) => b.id === bill.id) ?? bills[0];
    const edit = auditEntry('add_item', item.name, `أضيف ${count} × ${item.name}${item.note ? ` (${item.note})` : ''}`);
    update(selectedTable, { status: 'active', serviceMode, openedAt: selectedTable.openedAt ?? new Date().toISOString(), bills: bills.map(b => b.id === target.id ? { ...b, items: [...b.items, item], editHistory: [...(b.editHistory ?? []), edit] } : b) });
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
    const sale = onCompleteSale({ items: bill.items, tableBillEditHistory: bill.editHistory ?? [], paymentMethod: mostUsed, paymentBreakdown: breakdown, serviceMode: table.serviceMode, tableNumber: table.number });
    if (!sale) { setMessage('تعذر إتمام البيع'); return; }
    onPrintSale(sale);
    const remaining = table.bills.filter(b => b.id !== bill.id);
    update(table, { bills: remaining, status: remaining.length ? 'active' : 'available', ...(remaining.length ? {} : { serviceMode: undefined, guestCount: undefined, customerName: undefined, assignedStaffId: undefined, assignedStaffName: undefined, openedAt: undefined }) });
    setMessage('تم إغلاق الفاتورة');
  };
  const splitItems = (table: CafeTable, bill: TableBill) => {
    if (bill.payments.length || bill.shares?.length) { setMessage('لا يمكن فصل الأصناف بعد تسجيل دفعات أو حصص ضيوف'); return; }
    const moved = bill.items.filter(i => selectedItems.includes(i.id));
    if (!moved.length) return;
    const remainingItems = bill.items.filter(i => !selectedItems.includes(i.id));
    if (!canKeepBillFloor(bill, remainingItems)) return;
    const edit = auditEntry('split_items', moved.map(i => i.name).join('، '), `تم نقل ${moved.length} صنف إلى فاتورة جديدة`);
    const newOne: TableBill = { ...newBill(splitName.trim() || `فاتورة ${table.bills.length + 1}`), items: moved, editHistory: [edit] };
    update(table, { bills: [...table.bills.map(b => b.id === bill.id ? { ...b, items: remainingItems, editHistory: [...(b.editHistory ?? []), edit] } : b), newOne] });
    setSelectedBillId(newOne.id);
    setSelectedItems([]); setSplitName('');
  };
  const setItemQuantity = (table: CafeTable, bill: TableBill, item: CartItem, quantity: number) => {
    const nextQty = Math.max(1, Math.floor(quantity));
    if (nextQty === item.qty) return;
    const items = bill.items.map(i => i.id === item.id ? { ...i, qty: nextQty, lineTotal: Number((i.unitPrice * nextQty).toFixed(2)), costTotal: Number((i.costTotal / Math.max(1, i.qty) * nextQty).toFixed(2)) } : i);
    if (!canKeepBillFloor(bill, items)) return;
    const edit = auditEntry('edit_item', item.name, `تغيير الكمية من ${item.qty} إلى ${nextQty}`);
    changeBill(table, bill.id, b => ({ ...b, items, editHistory: [...(b.editHistory ?? []), edit] }));
  };
  const openItemEditor = (item: CartItem) => {
    setEditingItemId(item.id);
    setEditItemDraft({ qty: String(item.qty), roast: item.roast ?? '', grind: item.grind ?? '', note: item.note ?? '' });
  };
  const saveItemEdit = (table: CafeTable, bill: TableBill, item: CartItem) => {
    const qtyValue = Number(editItemDraft.qty);
    if (!Number.isInteger(qtyValue) || qtyValue < 1) { setMessage('أدخل كمية صحيحة أكبر من صفر'); return; }
    const updated = { ...item, qty: qtyValue,
      roast: item.mode === 'weight' ? (editItemDraft.roast as RoastLevel) || undefined : item.roast,
      grind: item.mode === 'weight' ? editItemDraft.grind || undefined : item.grind,
      note: editItemDraft.note.trim() || undefined,
      lineTotal: Number((item.unitPrice * qtyValue).toFixed(2)),
      costTotal: Number((item.costTotal / Math.max(1, item.qty) * qtyValue).toFixed(2)),
    };
    const items = bill.items.map(i => i.id === item.id ? updated : i);
    if (!canKeepBillFloor(bill, items)) return;
    const changes = [`الكمية ${item.qty} ← ${updated.qty}`, item.roast !== updated.roast ? `التحميص ${item.roast ?? '—'} ← ${updated.roast ?? '—'}` : '', item.grind !== updated.grind ? `الطحن ${item.grind ?? '—'} ← ${updated.grind ?? '—'}` : '', item.note !== updated.note ? `التخصيص ${item.note ?? '—'} ← ${updated.note ?? '—'}` : ''].filter(Boolean).join('؛ ');
    if (changes) changeBill(table, bill.id, b => ({ ...b, items, editHistory: [...(b.editHistory ?? []), auditEntry('edit_item', item.name, changes)] }));
    setEditingItemId(null);
  };
  const removeBillItem = (table: CafeTable, bill: TableBill, item: CartItem) => {
    const items = bill.items.filter(i => i.id !== item.id);
    if (!canKeepBillFloor(bill, items)) return;
    const edit = auditEntry('remove_item', item.name, `حذف الصنف (${item.qty} × ${item.name})`);
    changeBill(table, bill.id, b => ({ ...b, items, editHistory: [...(b.editHistory ?? []), edit] }));
    setSelectedItems(value => value.filter(id => id !== item.id));
    if (editingItemId === item.id) setEditingItemId(null);
  };
  const addBill = (table: CafeTable) => {
    const bill = newBill(`فاتورة ${table.bills.length + 1}`);
    update(table, { status: 'active', bills: [...table.bills, bill] });
    setSelectedBillId(bill.id);
  };
  const deleteBill = (table: CafeTable, bill: TableBill) => {
    const total = totalOf(bill.items);
    const paidTotal = paidOf(bill);
    const confirmed = window.confirm(`هل تريد حذف «${bill.name}» من ترابيزة ${table.number} نهائيًا؟ سيتم حذف ${bill.items.length} صنف/أصناف والدفعات المسجلة بقيمة ${formatCurrency(paidTotal)}. لن تُسجّل هذه الفاتورة كمبيعة.`);
    if (!confirmed) return;
    const deletion: TableBillDeletion = {
      id: generateId('bill-deletion'), deletedAt: new Date().toISOString(), deletedById: currentUser.id,
      deletedByName: currentUser.displayName, billName: bill.name, itemCount: bill.items.length, total, paidTotal,
    };
    const remainingBills = table.bills.filter(existing => existing.id !== bill.id);
    update(table, { bills: remainingBills, billDeletionHistory: [...(table.billDeletionHistory ?? []), deletion] });
    if (selectedBillId === bill.id) setSelectedBillId(remainingBills[0]?.id ?? '');
    setSelectedItems([]);
    setEditingItemId(null);
    setMessage(`تم حذف ${bill.name}. بقيت الترابيزة على حالتها الحالية؛ يمكنك إتاحتها إذا لم يتبقَّ أي محتوى.`);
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
    if (status === 'available' && table.bills.some(billHasContent)) {
      setMessage('لا يمكن إتاحة الترابيزة ما دامت هناك فاتورة تحتوي على أصناف أو دفعات أو حصص ضيوف. احذف الفاتورة أو أغلقها أولًا.');
      setSelectedNumber(table.number);
      return;
    }
    if (status === 'available') {
      update(table, { status, bills: [], serviceMode: undefined, guestCount: undefined, customerName: undefined, assignedStaffId: undefined, assignedStaffName: undefined, openedAt: undefined });
      return;
    }
    update(table, { status });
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
  const detailsReady = Boolean(editDialog && (editDialog.openedAt || editDialog.guestCount || editDialog.customerName || editDialog.assignedStaffId || editDialog.bills.length));
  return <div dir="rtl" className="space-y-4 text-stone-900 dark:text-stone-100">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      {(['available', 'active', 'reserved', 'cleaning'] as const).map(status => <div key={status} className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><div className="text-xs text-stone-500">{statusInfo[status].label}</div><div className="mt-1 text-2xl font-bold">{statusCounts[status]}</div></div>)}
      <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><div className="text-xs text-stone-500">المتبقي على الترابيزات</div><div className="mt-1 text-lg font-bold">{formatCurrency(outstanding)}</div></div>
    </div>
    {!editDialog && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 20 }, (_, i) => tables.find(t => t.number === i + 1) ?? ({ id: `table-${i + 1}`, number: i + 1, status: 'available', bills: [] } as CafeTable)).map(table => {
        const status = statusInfo[table.status]; const billTotal = table.bills.reduce((sum, b) => sum + totalOf(b.items), 0); const due = table.bills.reduce((sum, b) => sum + Math.max(0, totalOf(b.items) - paidOf(b)), 0);
        return <article key={table.number} className={`overflow-hidden rounded-xl border bg-white dark:bg-stone-900 ${table.status === 'active' ? 'border-amber-400 dark:border-amber-700' : 'border-stone-200 dark:border-stone-800'}`}>
          <button type="button" onClick={() => openTable(table)} className="w-full p-4 text-right hover:bg-stone-50 dark:hover:bg-stone-800/60"><div className="flex items-start justify-between"><span className="text-2xl font-black">{table.number}</span><span className={`rounded-full bg-${status.color}-100 px-2 py-1 text-xs font-semibold text-${status.color}-800 dark:bg-${status.color}-950 dark:text-${status.color}-300`}>{status.label}</span></div><div className="mt-3 text-sm text-stone-500">{table.customerName || (table.status === 'reserved' ? 'حجز بدون موعد' : 'بدون اسم')}</div><div className="mt-1 text-xs text-stone-500">{table.bills.length} فواتير · {table.bills.reduce((s, b) => s + b.items.length, 0)} أصناف</div>{table.bills.length > 0 && <div className="mt-3 flex justify-between border-t border-stone-100 pt-2 text-xs dark:border-stone-800"><span>الإجمالي {formatCurrency(billTotal)}</span><b className="text-amber-700 dark:text-amber-400">باقي {formatCurrency(due)}</b></div>}</button>
          <div className="flex gap-1 border-t border-stone-100 p-2 dark:border-stone-800">{(['reserved', 'cleaning', 'available'] as const).map(s => <button key={s} type="button" onClick={() => changeStatus(table, s)} className="flex-1 rounded-md bg-stone-100 px-1 py-1.5 text-[10px] hover:bg-stone-200 dark:bg-stone-800">{statusInfo[s].label}</button>)}</div>
        </article>;
      })}
    </div>}
    {editDialog && <div dir="ltr" className="grid items-start gap-3 xl:grid-cols-[230px_minmax(0,1fr)]">
      <aside dir="rtl" className="min-w-0 overflow-hidden rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <div className="border-b border-stone-200 p-3 dark:border-stone-800"><h3 className="font-bold">بيانات الترابيزة {editDialog.number}</h3><p className="mt-1 text-[11px] text-stone-500">ابدأ ببيانات الترابيزة، وبعد الحفظ ستظهر هنا باختصار</p></div>
        {!detailsReady || editingDetails ? <div className="space-y-2 border-b border-stone-200 p-3 dark:border-stone-800">
          <input className={inputClass} placeholder="اسم العميل" value={customer} onChange={e => setCustomer(e.target.value)} />
          <div className="grid grid-cols-2 gap-2"><label className="text-xs">عدد الضيوف<input type="number" min="1" className={`${inputClass} mt-1`} value={guestCount} onChange={e => setGuestCount(e.target.value)} /></label><label className="text-xs">طريقة الخدمة<select className={`${inputClass} mt-1`} value={serviceMode} onChange={e => setServiceMode(e.target.value as 'lounge' | 'outdoor')}><option value="lounge">صالة</option><option value="outdoor">خارجي</option></select></label></div>
          <label className="block text-xs">الموظف المسؤول<select className={`${inputClass} mt-1`} value={staffId} onChange={e => setStaffId(e.target.value)}><option value="">بدون تعيين</option>{staff.filter(s => s.active && !s.isOwner).map(s => <option key={s.id} value={s.id}>{s.displayName}</option>)}</select></label>
          <button type="button" onClick={saveDetails} className={`${buttonClass} w-full bg-stone-900 text-white dark:bg-amber-600 dark:text-stone-950`}>{detailsReady ? 'حفظ التعديلات' : 'حفظ البيانات وبدء الطلب'}</button>
          {detailsReady && <button type="button" onClick={() => setEditingDetails(false)} className={`${buttonClass} w-full bg-stone-100 dark:bg-stone-800`}>إلغاء التعديل</button>}
        </div> : <div className="border-b border-stone-200 p-3 dark:border-stone-800">
          <div className="space-y-1 text-sm"><p><span className="text-stone-500">العميل: </span><b>{editDialog.customerName || 'بدون اسم'}</b></p><p><span className="text-stone-500">الضيوف: </span><b>{editDialog.guestCount ?? 2}</b> · <b>{editDialog.serviceMode === 'outdoor' ? 'خارجي' : 'صالة'}</b></p><p><span className="text-stone-500">الموظف: </span><b>{editDialog.assignedStaffName || 'بدون تعيين'}</b></p></div>
          <button type="button" onClick={() => setEditingDetails(true)} className="mt-3 flex w-full items-center justify-center gap-1 rounded-lg bg-stone-100 px-3 py-2 text-xs font-semibold hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700"><Pencil className="h-3.5 w-3.5" /> تعديل بيانات الترابيزة</button>
        </div>}
        <div className="border-b border-stone-200 p-3 dark:border-stone-800"><h3 className="font-bold">الترابيزات</h3><p className="mt-1 text-[11px] text-stone-500">اختر ترابيزة للتبديل بينها</p></div>
        <div className="grid max-h-[32vh] grid-cols-5 gap-1.5 overflow-y-auto p-2 xl:max-h-[calc(100vh-220px)] xl:grid-cols-2">
          {Array.from({ length: 20 }, (_, i) => tables.find(t => t.number === i + 1) ?? ({ id: `table-${i + 1}`, number: i + 1, status: 'available', bills: [] } as CafeTable)).map(table => {
            const info = statusInfo[table.status];
            const selected = table.number === editDialog.number;
            const due = table.bills.reduce((sum, bill) => sum + Math.max(0, totalOf(bill.items) - paidOf(bill)), 0);
            return <button key={table.number} type="button" onClick={() => openTable(table)} className={`rounded-lg border p-2 text-right transition-colors ${selected ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-500 dark:bg-amber-950/30' : 'border-stone-200 bg-stone-50 hover:border-stone-400 dark:border-stone-700 dark:bg-stone-950 dark:hover:border-stone-500'}`}><span className="flex items-center justify-between gap-1"><b className="text-lg">{table.number}</b><span className={`rounded-full bg-${info.color}-100 px-1.5 py-0.5 text-[9px] font-semibold text-${info.color}-800 dark:bg-${info.color}-950 dark:text-${info.color}-300`}>{info.label}</span></span><span className="mt-1 block truncate text-[10px] text-stone-500">{table.bills.length ? `${table.bills.length} فواتير` : 'فارغة'}</span>{due > 0 && <span className="mt-0.5 block truncate text-[10px] font-semibold text-amber-700 dark:text-amber-400">باقي {formatCurrency(due)}</span>}</button>;
          })}
        </div>
      </aside>
      <section dir="rtl" className="w-full min-w-0 rounded-2xl bg-stone-50 dark:bg-stone-950">
      <header className="sticky top-0 z-10 flex items-center justify-between rounded-t-2xl border-b border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><div><h2 className="text-xl font-bold">ترابيزة {editDialog.number}</h2><p className="text-xs text-stone-500">{editDialog.customerName || 'إدارة الطلب والفواتير'}</p></div><div className="flex items-center gap-2"><button type="button" onClick={() => changeStatus(editDialog, 'available')} className="flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"><Check className="h-4 w-4" /> إتاحة</button><button type="button" onClick={() => setSelectedNumber(null)} className="rounded-lg p-2 hover:bg-stone-100 dark:hover:bg-stone-800" aria-label="إغلاق"><X className="h-5 w-5" /></button></div></header>
      <div className="space-y-4 p-4">
        {!detailsReady ? <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-8 text-center text-stone-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-stone-200"><h3 className="text-lg font-bold">ابدأ ببيانات الترابيزة</h3><p className="mt-2 text-sm">املأ بياناتها من اللوحة الجانبية ثم اضغط «حفظ البيانات وبدء الطلب» لعرض الأصناف.</p></div> : <>
        <div className="rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900"><div className="flex flex-wrap items-center gap-2"><h3 className="shrink-0 font-bold">نقل / دمج ترابيزة</h3><select className={`${inputClass} min-w-0 flex-1`} value={destination} onChange={e => setDestination(e.target.value ? Number(e.target.value) : '')}><option value="">اختار الوجهة</option>{tables.filter(t => t.number !== editDialog.number && t.status !== 'reserved' && t.status !== 'cleaning').map(t => <option key={t.id} value={t.number}>ترابيزة {t.number} ({statusInfo[t.status].label})</option>)}</select><button type="button" onClick={() => transfer(editDialog)} className="rounded-lg bg-indigo-600 px-3 py-2 text-white" title="نقل ودمج"><ArrowLeftRight className="h-4 w-4" /></button></div></div>
        <div className="space-y-4"><div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><h3 className="mb-3 text-lg font-bold">إضافة طلب</h3><div className="mb-3 flex flex-wrap gap-2">{categoriesSorted.map(c => <button key={c.id} type="button" onClick={() => { setCategoryId(c.id); setProductId(''); }} className={`${buttonClass} ${c.id === activeCategory?.id ? 'bg-amber-600 text-white' : 'bg-stone-100 dark:bg-stone-800'}`}>{c.name}</button>)}</div><div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">{categoryProducts.length === 0 ? <div className="col-span-full rounded-lg border border-dashed border-stone-300 bg-stone-50 p-5 text-center text-sm text-stone-500 dark:border-stone-700 dark:bg-stone-950">لا توجد أصناف نشطة مخصصة لمكان الخدمة المختار في هذه الفئة. يمكنك تعديل مكان التقديم للصنف من «الإدارة».</div> : categoryProducts.map(p => {
              const isChosen = p.id === chosenProduct?.id;
              return <button key={p.id} type="button" onClick={() => {
                setProductId(p.id);
                if (activeCategory?.mode === 'weight') {
                  if (p.roastLevels?.length && !p.roastLevels.includes(roast)) setRoast(p.roastLevels.includes('وسط') ? 'وسط' : p.roastLevels[0]);
                } else addProduct(p);
              }} className={`min-h-[112px] rounded-xl border p-4 text-right transition-colors ${isChosen ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-500 dark:bg-amber-950/30' : 'border-stone-200 bg-white hover:border-stone-400 dark:border-stone-700 dark:bg-stone-950 dark:hover:border-stone-500'}`}><span className="block whitespace-normal text-base font-bold leading-snug">{p.name}</span><span className="mt-3 block text-sm font-bold text-amber-800 dark:text-amber-400">{formatCurrency(p.price)}{activeCategory?.mode === 'weight' ? ' / كجم' : ''}</span><span className="mt-1 block text-xs text-stone-500">{activeCategory?.mode === 'weight' ? 'اختر ثم اضبط الوزن' : `إضافة سريعة · ×${Math.max(1, Number(qty) || 1)}`}</span></button>;
            })}</div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3"><select className={inputClass} value={chosenProduct?.id ?? ''} onChange={e => setProductId(e.target.value)}>{categoryProducts.map(p => <option key={p.id} value={p.id}>{p.name} · {formatCurrency(p.price)}{activeCategory?.mode === 'weight' ? '/كجم' : ''}</option>)}</select>{activeCategory?.mode === 'weight' && <><select className={inputClass} value={grams} onChange={e => setGrams(e.target.value)}><option value="125">١٢٥ جم</option><option value="250">٢٥٠ جم</option><option value="500">٥٠٠ جم</option><option value="1000">١ كجم</option></select><select className={inputClass} value={roast} onChange={e => setRoast(e.target.value as RoastLevel)}>{(chosenProduct?.roastLevels?.length ? chosenProduct.roastLevels : ['فاتح', 'وسط', 'غامق'] as RoastLevel[]).map(r => <option key={r} value={r}>تحميص {r}</option>)}</select><select className={inputClass} value={grind} onChange={e => setGrind(e.target.value)}><option value="">بدون طحن</option><option value="ناعم">طحن ناعم</option><option value="وسط">طحن وسط</option><option value="خشن">طحن خشن</option></select></>}{activeCategory?.mode === 'drink' && <select className={inputClass} value={sugar} onChange={e => setSugar(e.target.value)}>{['بدون تحديد', 'سادة', 'عالريحة', 'مظبوط', 'مانو', 'زيادة'].map(s => <option key={s}>{s}</option>)}</select>}<input className={inputClass} type="number" min="1" value={qty} onChange={e => setQty(e.target.value)} placeholder="الكمية" /><button type="button" onClick={() => addProduct()} disabled={!chosenProduct} className={`${buttonClass} flex items-center justify-center gap-1 bg-emerald-700 text-white disabled:opacity-40`}><Plus className="h-4 w-4" /> إضافة للفاتورة</button></div></div>
          <div className="flex flex-wrap gap-2 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900"><select className={`${inputClass} max-w-xs`} value={selectedBillId} onChange={e => setSelectedBillId(e.target.value)}><option value="">اختر الفاتورة لإضافة الأصناف</option>{editDialog.bills.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select><button type="button" onClick={() => addBill(editDialog)} className={`${buttonClass} bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300`}>فاتورة جديدة</button></div>
          {editDialog.bills.map(bill => { const total = totalOf(bill.items), paid = paidOf(bill), remaining = total - paid; return <section key={bill.id} className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">{bill.name}</h3><button type="button" onClick={() => deleteBill(editDialog, bill)} className="flex items-center gap-1 rounded-lg bg-red-100 px-2.5 py-1.5 text-xs font-bold text-red-800 hover:bg-red-200 dark:bg-red-950 dark:text-red-300 dark:hover:bg-red-900" aria-label={`حذف ${bill.name}`}><Trash2 className="h-3.5 w-3.5" /> حذف الفاتورة</button></div><div className="text-sm">الإجمالي <b>{formatCurrency(total)}</b> · مدفوع {formatCurrency(paid)} · باقي <b className="text-amber-700">{formatCurrency(remaining)}</b></div></div>{bill.items.length === 0 ? <p className="py-4 text-center text-sm text-stone-500">لسه مفيش أصناف في الفاتورة</p> : <div className="mt-3 divide-y divide-stone-100 dark:divide-stone-800">{bill.items.map(item => <div key={item.id} className="py-2 text-sm"><div className="flex flex-wrap items-center gap-2"><input type="checkbox" aria-label={`تحديد ${item.name} للفصل`} checked={selectedItems.includes(item.id)} onChange={e => setSelectedItems(v => e.target.checked ? [...v, item.id] : v.filter(id => id !== item.id))} /><span className="min-w-0 flex-1"><b>{item.name}</b><span className="mr-2 text-xs text-stone-500">{item.mode === 'weight' ? `${item.weightGrams}جم ${item.roast ?? ''}` : ''}{item.grind ? ` · ${item.grind}` : ''}{item.note ? ` · ${item.note}` : ''}</span></span><button type="button" title="تقليل الكمية" aria-label={`تقليل كمية ${item.name}`} onClick={() => setItemQuantity(editDialog, bill, item, item.qty - 1)} className="rounded bg-stone-100 p-1.5 dark:bg-stone-800"><Minus className="h-3.5 w-3.5" /></button><span className="min-w-7 text-center font-semibold">{item.qty}</span><button type="button" title="زيادة الكمية" aria-label={`زيادة كمية ${item.name}`} onClick={() => setItemQuantity(editDialog, bill, item, item.qty + 1)} className="rounded bg-stone-100 p-1.5 dark:bg-stone-800"><Plus className="h-3.5 w-3.5" /></button><span className="min-w-20 text-left">{formatCurrency(item.lineTotal)}</span><button type="button" title="تعديل الصنف" aria-label={`تعديل ${item.name}`} onClick={() => editingItemId === item.id ? setEditingItemId(null) : openItemEditor(item)} className="rounded bg-amber-100 p-1.5 text-amber-900 dark:bg-amber-950 dark:text-amber-300"><Pencil className="h-3.5 w-3.5" /></button><button type="button" title="حذف الصنف" aria-label={`حذف ${item.name}`} onClick={() => removeBillItem(editDialog, bill, item)} className="rounded bg-red-100 p-1.5 text-red-800 dark:bg-red-950 dark:text-red-300"><Trash2 className="h-3.5 w-3.5" /></button></div>{editingItemId === item.id && <div className="mt-2 grid grid-cols-1 gap-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-950 sm:grid-cols-2">{item.mode === 'weight' && <><label className="text-xs">درجة التحميص<select className={`${inputClass} mt-1`} value={editItemDraft.roast} onChange={e => setEditItemDraft(d => ({ ...d, roast: e.target.value }))}>{(['فاتح', 'وسط', 'غامق'] as RoastLevel[]).map(r => <option key={r} value={r}>{r}</option>)}</select></label><label className="text-xs">درجة الطحن<input className={`${inputClass} mt-1`} value={editItemDraft.grind} onChange={e => setEditItemDraft(d => ({ ...d, grind: e.target.value }))} placeholder="مثل: ناعم، وسط، خشن" /></label></>}<label className="text-xs">الكمية<input className={`${inputClass} mt-1`} type="number" min="1" step="1" value={editItemDraft.qty} onChange={e => setEditItemDraft(d => ({ ...d, qty: e.target.value }))} /></label><label className="text-xs">ملاحظة / تخصيص<input className={`${inputClass} mt-1`} value={editItemDraft.note} onChange={e => setEditItemDraft(d => ({ ...d, note: e.target.value }))} placeholder="مثال: سكر زيادة" /></label><div className="flex gap-2 sm:col-span-2"><button type="button" onClick={() => saveItemEdit(editDialog, bill, item)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">حفظ التعديل</button><button type="button" onClick={() => setEditingItemId(null)} className="rounded-lg bg-stone-200 px-3 py-2 text-xs dark:bg-stone-800">إلغاء</button></div></div>}</div>)}</div>}
            <div className="mt-3 flex flex-wrap gap-2 border-t border-stone-100 pt-3 dark:border-stone-800"><input className={`${inputClass} max-w-44`} placeholder="اسم الفاتورة الجديدة" value={splitName} onChange={e => setSplitName(e.target.value)} /><button type="button" onClick={() => splitItems(editDialog, bill)} className="rounded-lg bg-indigo-100 px-3 py-2 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"><Split className="ml-1 inline h-3.5 w-3.5" />فصل المحدد لفاتورة</button><button type="button" onClick={() => equalShares(editDialog, bill)} className="rounded-lg bg-stone-100 px-3 py-2 text-xs font-semibold dark:bg-stone-800"><Users className="ml-1 inline h-3.5 w-3.5" />تقسيم بالتساوي على {guestCount} ضيوف</button></div>
            <div className="mt-2 flex flex-wrap gap-2"><input className={`${inputClass} max-w-36`} placeholder="اسم الضيف" value={shareName} onChange={e => setShareName(e.target.value)} /><input className={`${inputClass} max-w-32`} type="number" min="0.01" step="0.01" placeholder="حصة الضيف" value={shareAmount} onChange={e => setShareAmount(e.target.value)} /><button type="button" onClick={() => addShare(editDialog, bill)} className="rounded-lg bg-indigo-100 px-3 py-2 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">إضافة حصة ضيف</button></div>
            {!!bill.shares?.length && <div className="mt-2 space-y-1 rounded-lg bg-stone-50 p-2 dark:bg-stone-950"><div className="text-xs font-bold">حصص الضيوف</div>{bill.shares.map(share => { const sharePaid = bill.payments.filter(p => p.payerName === share.name).reduce((s, p) => s + p.amount, 0); return <div key={share.id} className="flex flex-wrap items-center gap-2 text-xs"><span className="min-w-20 flex-1">{share.name}: {formatCurrency(share.amount)} (باقي {formatCurrency(Math.max(0, share.amount - sharePaid))})</span><input className="w-24 rounded border border-stone-300 bg-white px-2 py-1 dark:border-stone-700 dark:bg-stone-900" type="number" min="0.01" max={Math.max(0, share.amount - sharePaid)} step="0.01" placeholder="المبلغ" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} /><select className="rounded border border-stone-300 bg-white p-1 dark:border-stone-700 dark:bg-stone-900" value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as ImmediatePaymentMethod)}>{methods.map(m => <option key={m} value={m}>{methodLabel[m]}</option>)}</select><button type="button" onClick={() => { const amount = Number(paymentAmount) || Math.min(share.amount - sharePaid, remaining); if (amount > share.amount - sharePaid + 0.01) { setMessage('المبلغ أكبر من باقي حصة الضيف'); return; } addPayment(editDialog, bill, amount, share.name, paymentMethod); setPaymentAmount(''); }} className="rounded bg-emerald-700 px-2 py-1 text-white">دفع</button></div>; })}</div>}
            <div className="mt-3 flex flex-wrap gap-2"><input className={`${inputClass} max-w-36`} placeholder="اسم الدافع" value={payerName} onChange={e => setPayerName(e.target.value)} /><input className={`${inputClass} max-w-32`} type="number" min="0.01" step="0.01" placeholder="مبلغ الدفع" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} /><select className={`${inputClass} max-w-40`} value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as ImmediatePaymentMethod)}>{methods.map(m => <option key={m} value={m}>{methodLabel[m]}</option>)}</select><button type="button" onClick={() => { addPayment(editDialog, bill, Number(paymentAmount), payerName, paymentMethod); setPaymentAmount(''); }} disabled={!paymentAmount || Number(paymentAmount) <= 0} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-40">تسجيل دفعة جزئية</button><button type="button" onClick={() => settleBill(editDialog, bill)} disabled={!bill.items.length || Math.abs(remaining) > 0.01} className="flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"><Check className="h-4 w-4" />إتمام البيع</button></div>
            {!!bill.payments.length && <div className="mt-3 text-xs text-stone-500">الدفعات: {bill.payments.map(p => `${p.payerName || p.paidByName || 'دافع'} ${formatCurrency(p.amount)} (${methodLabel[p.method]})`).join(' · ')}</div>}
            {!!bill.editHistory?.length && <details className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs dark:border-amber-900 dark:bg-amber-950/30"><summary className="cursor-pointer font-bold">سجل تعديلات الفاتورة ({bill.editHistory.length})</summary><ol className="mt-2 space-y-1">{bill.editHistory.slice().reverse().map(edit => <li key={edit.id}>{new Date(edit.editedAt).toLocaleString('ar-EG')} — <b>{edit.actorName}</b>: {edit.details}</li>)}</ol></details>}
          </section>; })}
          {!!editDialog.billDeletionHistory?.length && <details className="rounded-xl border border-stone-200 bg-white p-3 text-xs dark:border-stone-800 dark:bg-stone-900"><summary className="cursor-pointer font-bold text-stone-700 dark:text-stone-200">سجل الفواتير المحذوفة ({editDialog.billDeletionHistory.length})</summary><ol className="mt-2 space-y-1 text-stone-500 dark:text-stone-400">{editDialog.billDeletionHistory.slice().reverse().map(entry => <li key={entry.id}>{new Date(entry.deletedAt).toLocaleString('ar-EG')} — «{entry.billName}» حذفها <b>{entry.deletedByName}</b> · {entry.itemCount} صنف · الإجمالي {formatCurrency(entry.total)} · مدفوع {formatCurrency(entry.paidTotal)}</li>)}</ol></details>}
        </div></>}
      </div>{message && <div className={`border-t border-stone-200 px-4 py-3 text-sm dark:border-stone-800 ${message.includes('لا يمكن') ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{message}</div>}
    </section></div>}
  </div>;
};
