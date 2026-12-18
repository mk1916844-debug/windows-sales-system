import { useEffect, useMemo, useRef, useState } from 'react';
import { createDefaultPosState } from '../data/defaultData';
import {
  AttendanceRecord,
  CafeTable,
  CartItem,
  CashDrawerCloseout,
  CompleteSaleInput,
  Category,
  CategoryBreakdownItem,
  CreditCustomer,
  CreditTransaction,
  DayClosure,
  ExpenseRecord,
  PaymentMethod,
  PosState,
  PosUser,
  UserPermissions,
  Product,
  SaleRecord,
  ShopSettings,
} from '../types';
import { generateId } from '../utils/format';
import { getSaleTenderAmounts } from '../utils/salePayments';
import { inferServiceModeFromName } from '../utils/serviceModes';

const STORAGE_KEY = 'bunn_cafe_pos_state_v1';
const EMPLOYEE_PERMISSION_DEFAULTS = {
  canSell: false, canInventory: false, canExpenses: false, canCredit: false,
  canCloseShift: false, canViewReports: false, canViewCosts: false,
  canManagePrices: false, canManageSettings: false, canManageUsers: false,
  canVoidSales: false, canApplyDiscount: false, canViewAttendance: false,
  canManageAttendance: false,
};

function mergeSavedTables(savedTables: CafeTable[] | undefined, defaults: CafeTable[]): CafeTable[] {
  return defaults.map((table) => {
    const saved = savedTables?.find((item) => item.number === table.number);
    return saved ? { ...table, ...saved, bills: Array.isArray(saved.bills) ? saved.bills : [] } : table;
  });
}

function normalizeSavedUser(user: PosUser, ownerDefaults: PosUser): PosUser {
  const attendanceOnly = !user.isOwner && user.loginEnabled === false;
  return {
    ...ownerDefaults,
    ...user,
    ...(attendanceOnly ? { username: '', password: '' } : {}),
    loginEnabled: user.isOwner ? true : user.loginEnabled ?? true,
    permissions: attendanceOnly
      ? { ...EMPLOYEE_PERMISSION_DEFAULTS }
      : { ...EMPLOYEE_PERMISSION_DEFAULTS, ...(user.isOwner ? ownerDefaults.permissions : {}), ...(user.permissions || {}) },
  };
}

function migrateLegacyDrinkServiceModes(products: Product[], categories: Category[]): Product[] {
  const drinkCategoryIds = new Set(categories.filter((category) => category.mode === 'drink').map((category) => category.id));
  return products.map((product) => {
    if (!drinkCategoryIds.has(product.categoryId) || (Array.isArray(product.serviceModes) && product.serviceModes.length > 0)) {
      return product;
    }
    return { ...product, serviceModes: [inferServiceModeFromName(product.name)] };
  });
}

function loadInitialState(): PosState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const defaults = createDefaultPosState();
      return { ...defaults, products: migrateLegacyDrinkServiceModes(defaults.products, defaults.categories) };
    }
    const parsed = JSON.parse(raw) as Partial<PosState>;
    const defaults = createDefaultPosState();
    const rawCategories =
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories
        : defaults.categories;
    const freshJuiceCategory = defaults.categories.find((category) => category.id === 'cat_fresh_juices');
    if (freshJuiceCategory && !rawCategories.some((category) => category.id === freshJuiceCategory.id)) {
      rawCategories.push(freshJuiceCategory);
    }
    const rawProducts = Array.isArray(parsed.products) ? parsed.products : defaults.products;
    const normalizedCategories = rawCategories.map((c, idx) => ({
      ...c,
      order: typeof c.order === 'number' ? c.order : idx + 1,
    }));
    const catCounters = new Map<string, number>();
    const normalizedProducts = migrateLegacyDrinkServiceModes(rawProducts, normalizedCategories).map((p) => {
      const nextOrd = (catCounters.get(p.categoryId) || 0) + 1;
      catCounters.set(p.categoryId, nextOrd);
      return {
        ...p,
        order: typeof p.order === 'number' ? p.order : nextOrd,
      };
    });

    return {
      categories: normalizedCategories,
      products: normalizedProducts,
      sales: Array.isArray(parsed.sales) ? parsed.sales : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      customers: Array.isArray(parsed.customers) ? parsed.customers : defaults.customers,
      creditTransactions: Array.isArray(parsed.creditTransactions) ? parsed.creditTransactions : defaults.creditTransactions,
      closures: Array.isArray(parsed.closures) ? parsed.closures : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
      cashDrawerCloseouts: Array.isArray(parsed.cashDrawerCloseouts) ? parsed.cashDrawerCloseouts : [],
      tables: mergeSavedTables(Array.isArray(parsed.tables) ? parsed.tables : undefined, defaults.tables),
      users: Array.isArray(parsed.users) && parsed.users.length
        ? parsed.users.map((user) => normalizeSavedUser(user, defaults.users[0]))
        : [{
            ...defaults.users[0],
            username: parsed.settings?.adminUsername || defaults.settings.adminUsername,
            password: parsed.settings?.adminPassword || defaults.settings.adminPassword,
          }],
      settings: {
        ...defaults.settings,
        ...(parsed.settings || {}),
        logoDataUrl: parsed.settings?.logoRemoved
          ? ''
          : parsed.settings?.logoDataUrl || defaults.settings.logoDataUrl,
        logoRemoved: parsed.settings?.logoRemoved ?? false,
        shopName:
          !parsed.settings?.shopName || parsed.settings.shopName === 'مطحنة وكافيه الأصيل'
            ? 'بن اسكتو'
            : parsed.settings.shopName,
      },
    };
  } catch {
    const defaults = createDefaultPosState();
    return { ...defaults, products: migrateLegacyDrinkServiceModes(defaults.products, defaults.categories) };
  }
}

export interface ShiftSummary {
  openingCash: number;
  cashSales: number;
  vodafoneSales: number;
  instapaySales: number;
  creditSalesTotal: number;
  creditDownPaymentsCash: number;
  creditDownPaymentsWallet: number;
  creditCashCollections: number;
  creditWalletCollections: number;
  totalExpenses: number;
  expectedDrawerCash: number;
  totalSales: number;
  totalCost: number;
  grossProfit: number;
  estimatedProfit: number;
  salesCount: number;
  expensesCount: number;
  categoryBreakdown: CategoryBreakdownItem[];
}

export function computeShiftSummary(
  state: PosState,
  shiftId: string,
  openingCash: number
): ShiftSummary {
  const shiftSales = state.sales.filter((s) => s.shiftId === shiftId && !s.voided);
  const shiftExpenses = state.expenses.filter((e) => e.shiftId === shiftId);
  const shiftCreditPayments = state.creditTransactions.filter(
    (t) => t.shiftId === shiftId && t.type === 'payment'
  );

  let cashSales = 0;
  let vodafoneSales = 0;
  let instapaySales = 0;
  let creditSalesTotal = 0;
  let creditDownPaymentsCash = 0;
  let creditDownPaymentsWallet = 0;
  let totalSales = 0;
  let totalCost = 0;

  const catMap = new Map<string, { revenue: number; count: number }>();

  for (const sale of shiftSales) {
    totalSales += sale.total;
    totalCost += sale.totalCost;

    if (sale.paymentMethod === 'credit') {
      creditSalesTotal += sale.creditRemaining;
      if (sale.paidNow > 0) {
        if (sale.downPaymentMethod === 'vodafone' || sale.downPaymentMethod === 'instapay') {
          creditDownPaymentsWallet += sale.paidNow;
        } else {
          creditDownPaymentsCash += sale.paidNow;
        }
      }
    } else {
      const tender = getSaleTenderAmounts(sale);
      cashSales += tender.cash;
      vodafoneSales += tender.vodafone;
      instapaySales += tender.instapay;
    }

    for (const item of sale.items) {
      const prev = catMap.get(item.categoryId) || { revenue: 0, count: 0 };
      catMap.set(item.categoryId, {
        revenue: prev.revenue + item.lineTotal,
        count: prev.count + item.qty,
      });
    }
  }

  let creditCashCollections = 0;
  let creditWalletCollections = 0;
  for (const payment of shiftCreditPayments) {
    if (payment.paymentMethod === 'vodafone' || payment.paymentMethod === 'instapay') {
      creditWalletCollections += payment.amount;
    } else {
      creditCashCollections += payment.amount;
    }
  }

  const totalExpenses = shiftExpenses.reduce((sum, e) => sum + e.amount, 0);
  const expectedDrawerCash =
    openingCash + cashSales + creditDownPaymentsCash + creditCashCollections - totalExpenses;
  const grossProfit = totalSales - totalCost;
  const estimatedProfit = grossProfit - totalExpenses;

  const categoryBreakdown: CategoryBreakdownItem[] = state.categories
    .map((cat) => {
      const stats = catMap.get(cat.id) || { revenue: 0, count: 0 };
      return {
        categoryId: cat.id,
        categoryName: cat.name,
        revenue: stats.revenue,
        count: stats.count,
      };
    })
    .filter((b) => b.revenue > 0 || b.count > 0);

  return {
    openingCash,
    cashSales,
    vodafoneSales,
    instapaySales,
    creditSalesTotal,
    creditDownPaymentsCash,
    creditDownPaymentsWallet,
    creditCashCollections,
    creditWalletCollections,
    totalExpenses,
    expectedDrawerCash,
    totalSales,
    totalCost,
    grossProfit,
    estimatedProfit,
    salesCount: shiftSales.length,
    expensesCount: shiftExpenses.length,
    categoryBreakdown,
  };
}

export function usePosStore() {
  const [state, setState] = useState<PosState>(loadInitialState);
  const previousSaleIds = useRef<Set<string> | null>(null);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [currentUser, setCurrentUser] = useState<PosUser | null>(null);
  const [currentAttendanceId, setCurrentAttendanceId] = useState<string | null>(null);

  useEffect(() => {
    const json = JSON.stringify(state);
    try {
      localStorage.setItem(STORAGE_KEY, json);
    } catch {
      // Storage quota fallback
    }

    const currentSaleIds = new Set(state.sales.map((sale) => sale.id));
    const savedSaleIds = previousSaleIds.current;
    const hasNewInvoice = savedSaleIds !== null && [...currentSaleIds].some((id) => !savedSaleIds.has(id));
    previousSaleIds.current = currentSaleIds;

    // Electron writes a rolling daily backup to the local Windows user-data folder.
    // Finalized invoices bypass the ordinary debounce so every completed sale is
    // included in the on-disk restore point immediately. Other edits remain debounced.
    if (window.bunnDesktop?.isDesktop && window.bunnDesktop.saveAutomaticBackup) {
      const timer = window.setTimeout(() => {
        void window.bunnDesktop?.saveAutomaticBackup(json).then((result) => {
          if (!result.ok) console.error('Automatic POS backup failed:', result.error || 'Unknown error');
        }).catch((error: unknown) => {
          console.error('Automatic POS backup failed:', error);
        });
      }, hasNewInvoice ? 0 : 800);
      return () => window.clearTimeout(timer);
    }
  }, [state]);

  const currentShiftSummary = useMemo(
    () => computeShiftSummary(state, state.settings.currentShiftId, state.settings.openingCash),
    [state]
  );

  const currentDrawerCashSummary = useMemo(() => {
    const shiftId = state.settings.currentShiftId;
    const previous = (state.cashDrawerCloseouts || [])
      .filter((record) => record.shiftId === shiftId)
      .sort((a, b) => b.closedAt.localeCompare(a.closedAt))[0];
    const openedAt = previous?.closedAt || state.settings.currentShiftOpenedAt;
    const openedMs = new Date(openedAt).getTime();
    const inDrawerPeriod = (timestamp: string, recordShiftId: string) =>
      recordShiftId === shiftId && new Date(timestamp).getTime() > openedMs;
    const sales = state.sales.filter((sale) => !sale.voided && inDrawerPeriod(sale.timestamp, sale.shiftId));
    const cashSales = sales.reduce((sum, sale) => sum + getSaleTenderAmounts(sale).cash, 0);
    const creditDownPaymentsCash = sales.filter((sale) => sale.paymentMethod === 'credit' && sale.downPaymentMethod === 'cash').reduce((sum, sale) => sum + sale.paidNow, 0);
    const creditCashCollections = state.creditTransactions.filter((tx) => tx.type === 'payment' && tx.paymentMethod === 'cash' && inDrawerPeriod(tx.timestamp, tx.shiftId)).reduce((sum, tx) => sum + tx.amount, 0);
    const expenses = state.expenses.filter((expense) => inDrawerPeriod(expense.timestamp, expense.shiftId)).reduce((sum, expense) => sum + expense.amount, 0);
    const openingCash = previous?.countedCash ?? state.settings.openingCash;
    const expectedCash = Number((openingCash + cashSales + creditDownPaymentsCash + creditCashCollections - expenses).toFixed(2));
    return { shiftId, openedAt, openingCash, cashSales, creditDownPaymentsCash, creditCashCollections, expenses, expectedCash };
  }, [state]);

  // --- SALES ---
  const completeSale = (params: CompleteSaleInput): SaleRecord | null => {
    const subtotal = Number(params.items.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2));
    const discount = Math.min(subtotal, Math.max(0, Number((params.discount || 0).toFixed(2))));
    const discountPercent = subtotal > 0 ? (discount / subtotal) * 100 : 0;
    if (discount > 0 && !currentUser?.isOwner && !currentUser?.permissions.canApplyDiscount) return null;
    let discountApprover: PosUser | undefined;
    if (discountPercent > state.settings.cashierDiscountMaxPercent) {
      discountApprover = currentUser?.isOwner ? currentUser : state.users.find((user) => user.isOwner && user.active && user.username.trim().toLowerCase() === (params.discountApproverUsername || '').trim().toLowerCase() && user.password === params.discountApproverPassword);
      if (!discountApprover) return null;
    }
    const total = Number(Math.max(0, subtotal - discount).toFixed(2));
    const totalCost = Number(
      params.items.reduce((sum, item) => sum + item.costTotal, 0).toFixed(2)
    );

    const isCredit = params.paymentMethod === 'credit';
    const paidNow = isCredit ? Math.min(Math.max(0, params.paidNow || 0), total) : total;
    const creditRemaining = isCredit ? Number((total - paidNow).toFixed(2)) : 0;
    const customer = isCredit
      ? state.customers.find((c) => c.id === params.customerId)
      : undefined;

    const receiptNo = state.settings.nextReceiptNo;
    const timestamp = new Date().toISOString();
    const saleRecord: SaleRecord = {
      id: generateId('sale'),
      receiptNo,
      timestamp,
      items: params.items,
      total,
      totalCost,
      discount: discount > 0 ? discount : undefined,
      discountApprovedById: discountApprover?.id,
      discountApprovedByName: discountApprover?.displayName,
      discountApprovedAt: discountApprover ? timestamp : undefined,
      paymentMethod: params.paymentMethod,
      paidNow,
      downPaymentMethod: isCredit ? params.downPaymentMethod || 'cash' : undefined,
      creditRemaining,
      customerId: customer?.id,
      customerName: customer?.name,
      shiftId: state.settings.currentShiftId,
      createdBy: currentUser?.displayName,
      createdById: currentUser?.id,
      voided: false,
      paymentBreakdown: params.paymentBreakdown,
      serviceMode: params.serviceMode,
      tableNumber: params.tableNumber,
      tableBillEditHistory: params.tableBillEditHistory,
    };

    setState((prev) => {
      // Deduct inventory
      let plasticCupsToDeduct = 0;
      const updatedProducts = prev.products.map((prod) => {
        const matchingItems = params.items.filter((i) => i.productId === prod.id);
        if (matchingItems.length === 0) return prod;

        let nextProd = { ...prod };
        for (const item of matchingItems) {
          if (item.mode === 'weight' && item.weightGrams) {
            const kgUsed = (item.weightGrams * item.qty) / 1000;
            nextProd.stockKg = Math.max(
              0,
              Number(((nextProd.stockKg || 0) - kgUsed).toFixed(3))
            );
          } else if (item.mode === 'fridge') {
            if (prod.isIceCup || item.isIceCup) {
              plasticCupsToDeduct += item.qty;
            } else {
              nextProd.stockUnits = Math.max(0, (nextProd.stockUnits || 0) - item.qty);
            }
          }
        }
        return nextProd;
      });

      // Update customer balance & credit transaction if creditRemaining > 0
      let updatedCustomers = prev.customers;
      let updatedCreditTx = prev.creditTransactions;
      if (isCredit && customer && creditRemaining > 0) {
        updatedCustomers = prev.customers.map((c) =>
          c.id === customer.id
            ? { ...c, balance: Number((c.balance + creditRemaining).toFixed(2)) }
            : c
        );
        const itemSummary = params.items
          .map((i) =>
            i.mode === 'weight' && i.weightGrams
              ? `${i.name}${i.roast ? ` (${i.roast})` : ''} (${i.weightGrams}جم)`
              : `${i.name}${i.note ? ` — سكر ${i.note}` : ''} ×${i.qty}`
          )
          .join('، ');
        const tx: CreditTransaction = {
          id: generateId('ctx'),
          customerId: customer.id,
          timestamp,
          type: 'charge',
          amount: creditRemaining,
          note:
            paidNow > 0
              ? `فاتورة #${receiptNo}: ${itemSummary} (مدفوع ${paidNow} ج.م والباقي آجل)`
              : `فاتورة #${receiptNo}: ${itemSummary}`,
          receiptNo,
          shiftId: prev.settings.currentShiftId,
          createdBy: currentUser?.displayName,
      createdById: currentUser?.id,
        };
        updatedCreditTx = [tx, ...prev.creditTransactions];
      }

      return {
        ...prev,
        products: updatedProducts,
        sales: [saleRecord, ...prev.sales],
        customers: updatedCustomers,
        creditTransactions: updatedCreditTx,
        settings: {
          ...prev.settings,
          plasticCupsStock: Math.max(0, prev.settings.plasticCupsStock - plasticCupsToDeduct),
          nextReceiptNo: prev.settings.nextReceiptNo + 1,
        },
      };
    });

    return saleRecord;
  };

  const voidSale = (saleId: string, reason: string): boolean => {
    if (!currentUser?.permissions.canVoidSales || !reason.trim()) return false;
    const target = state.sales.find((sale) => sale.id === saleId);
    if (!target || target.voided) return false;
    const voidedAt = new Date().toISOString();
    setState((prev) => {
      const current = prev.sales.find((sale) => sale.id === saleId);
      if (!current || current.voided) return prev;
      let plasticCupsToRestore = 0;
      const updatedProducts = prev.products.map((prod) => {
        const matchingItems = target.items.filter((item) => item.productId === prod.id);
        if (!matchingItems.length) return prod;
        const next = { ...prod };
        for (const item of matchingItems) {
          if (item.mode === 'weight' && item.weightGrams) next.stockKg = Number(((next.stockKg || 0) + item.weightGrams * item.qty / 1000).toFixed(3));
          else if (item.mode === 'fridge') {
            if (prod.isIceCup || item.isIceCup) plasticCupsToRestore += item.qty;
            else next.stockUnits = (next.stockUnits || 0) + item.qty;
          }
        }
        return next;
      });
      let customers = prev.customers;
      let creditTransactions = prev.creditTransactions;
      if (target.paymentMethod === 'credit' && target.customerId && target.creditRemaining > 0) {
        customers = customers.map((customer) => customer.id === target.customerId ? { ...customer, balance: Math.max(0, Number((customer.balance - target.creditRemaining).toFixed(2))) } : customer);
        creditTransactions = creditTransactions.filter((tx) => !(tx.customerId === target.customerId && tx.receiptNo === target.receiptNo));
      }
      return {
        ...prev,
        products: updatedProducts,
        sales: prev.sales.map((sale) => sale.id === saleId ? { ...sale, voided: true, voidReason: reason.trim(), voidedById: currentUser.id, voidedByName: currentUser.displayName, voidedAt } : sale),
        customers,
        creditTransactions,
        settings: { ...prev.settings, plasticCupsStock: prev.settings.plasticCupsStock + plasticCupsToRestore },
      };
    });
    return true;
  };

  const updateSale = (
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
  ): SaleRecord | null => {
    const existing = state.sales.find((s) => s.id === saleId);
    if (!existing || existing.voided || updates.items.length === 0) return null;

    const subtotal = Number(
      updates.items.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2)
    );
    const cleanDiscount = Math.min(
      subtotal,
      Math.max(0, Number((updates.discount || 0).toFixed(2)))
    );
    const discountPct = subtotal > 0 ? (cleanDiscount / subtotal) * 100 : 0;
    const originalSubtotal = existing.items.reduce((sum, item) => sum + item.lineTotal, 0);
    const originalDiscountPct = originalSubtotal > 0 ? ((existing.discount || 0) / originalSubtotal) * 100 : 0;
    const preservesApprovedDiscount = Boolean(existing.discountApprovedById)
      && cleanDiscount <= (existing.discount || 0)
      && discountPct <= originalDiscountPct;
    if (discountPct > state.settings.cashierDiscountMaxPercent && !currentUser?.isOwner && !preservesApprovedDiscount) return null;
    const total = Number(Math.max(0, subtotal - cleanDiscount).toFixed(2));
    const totalCost = Number(
      updates.items.reduce((sum, item) => sum + item.costTotal, 0).toFixed(2)
    );
    const isCredit = updates.paymentMethod === 'credit';
    const paidNow = isCredit ? Math.min(Math.max(0, updates.paidNow || 0), total) : total;
    const creditRemaining = isCredit ? Number((total - paidNow).toFixed(2)) : 0;
    const newCustomer = isCredit
      ? state.customers.find((c) => c.id === updates.customerId)
      : undefined;

    const updatedSale: SaleRecord = {
      ...existing,
      items: updates.items,
      total,
      totalCost,
      paymentMethod: updates.paymentMethod,
      paidNow,
      downPaymentMethod: isCredit ? updates.downPaymentMethod || 'cash' : undefined,
      creditRemaining,
      customerId: newCustomer?.id,
      customerName: newCustomer?.name,
      discount: cleanDiscount > 0 ? cleanDiscount : undefined,
      note: updates.note?.trim() || undefined,
    };

    setState((prev) => {
      const target = prev.sales.find((s) => s.id === saleId);
      if (!target || target.voided) return prev;

      // 1. Restore old inventory usage, then deduct new inventory usage
      let cupDelta = 0;
      const productKgDelta = new Map<string, number>();
      const productUnitsDelta = new Map<string, number>();

      for (const item of target.items) {
        if (item.mode === 'weight' && item.weightGrams) {
          const kg = (item.weightGrams * item.qty) / 1000;
          productKgDelta.set(item.productId, (productKgDelta.get(item.productId) || 0) + kg);
        } else if (item.mode === 'fridge') {
          if (item.isIceCup) cupDelta += item.qty;
          else
            productUnitsDelta.set(
              item.productId,
              (productUnitsDelta.get(item.productId) || 0) + item.qty
            );
        }
      }

      for (const item of updates.items) {
        if (item.mode === 'weight' && item.weightGrams) {
          const kg = (item.weightGrams * item.qty) / 1000;
          productKgDelta.set(item.productId, (productKgDelta.get(item.productId) || 0) - kg);
        } else if (item.mode === 'fridge') {
          if (item.isIceCup) cupDelta -= item.qty;
          else
            productUnitsDelta.set(
              item.productId,
              (productUnitsDelta.get(item.productId) || 0) - item.qty
            );
        }
      }

      const updatedProducts = prev.products.map((prod) => {
        const kgChange = productKgDelta.get(prod.id) || 0;
        const unitsChange = productUnitsDelta.get(prod.id) || 0;
        if (kgChange === 0 && unitsChange === 0) return prod;
        const nextProd = { ...prod };
        if (kgChange !== 0) {
          nextProd.stockKg = Math.max(0, Number(((nextProd.stockKg || 0) + kgChange).toFixed(3)));
        }
        if (unitsChange !== 0 && !prod.isIceCup) {
          nextProd.stockUnits = Math.max(0, Math.round((nextProd.stockUnits || 0) + unitsChange));
        }
        return nextProd;
      });

      // 2. Reconcile credit balance & transactions
      let updatedCustomers = prev.customers;
      let updatedCreditTx = prev.creditTransactions;

      if (target.paymentMethod === 'credit' && target.customerId && target.creditRemaining > 0) {
        updatedCustomers = updatedCustomers.map((c) =>
          c.id === target.customerId
            ? { ...c, balance: Math.max(0, Number((c.balance - target.creditRemaining).toFixed(2))) }
            : c
        );
        updatedCreditTx = updatedCreditTx.filter(
          (tx) => !(tx.customerId === target.customerId && tx.receiptNo === target.receiptNo)
        );
      }

      if (isCredit && newCustomer && creditRemaining > 0) {
        updatedCustomers = updatedCustomers.map((c) =>
          c.id === newCustomer.id
            ? { ...c, balance: Number((c.balance + creditRemaining).toFixed(2)) }
            : c
        );
        const itemSummary = updates.items
          .map((i) =>
            i.mode === 'weight' && i.weightGrams
              ? `${i.name}${i.roast ? ` (${i.roast})` : ''} (${i.weightGrams}جم)`
              : `${i.name}${i.note ? ` — سكر ${i.note}` : ''} ×${i.qty}`
          )
          .join('، ');
        const tx: CreditTransaction = {
          id: generateId('ctx'),
          customerId: newCustomer.id,
          timestamp: target.timestamp,
          type: 'charge',
          amount: creditRemaining,
          note:
            paidNow > 0
              ? `فاتورة #${target.receiptNo} (معدلة): ${itemSummary} (مدفوع ${paidNow} ج.م والباقي آجل)`
              : `فاتورة #${target.receiptNo} (معدلة): ${itemSummary}`,
          receiptNo: target.receiptNo,
          shiftId: target.shiftId,
        };
        updatedCreditTx = [tx, ...updatedCreditTx];
      }

      return {
        ...prev,
        products: updatedProducts,
        sales: prev.sales.map((s) => (s.id === saleId ? updatedSale : s)),
        customers: updatedCustomers,
        creditTransactions: updatedCreditTx,
        settings: {
          ...prev.settings,
          plasticCupsStock: Math.max(0, prev.settings.plasticCupsStock + cupDelta),
        },
      };
    });

    return updatedSale;
  };

  // --- INVENTORY ---
  const restockCoffeeKg = (productId: string, addKg: number) => {
    if (!Number.isFinite(addKg) || addKg === 0) return;
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId
          ? { ...p, stockKg: Math.max(0, Number(((p.stockKg || 0) + addKg).toFixed(3))) }
          : p
      ),
    }));
  };

  const setCoffeeStockKg = (productId: string, exactKg: number) => {
    if (!Number.isFinite(exactKg) || exactKg < 0) return;
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId ? { ...p, stockKg: Number(exactKg.toFixed(3)) } : p
      ),
    }));
  };

  const restockFridgePacks = (productId: string, packsCount: number) => {
    if (!Number.isFinite(packsCount) || packsCount === 0) return;
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== productId) return p;
        const perPack = p.unitsPerPack || 1;
        const addUnits = Math.round(packsCount * perPack);
        return { ...p, stockUnits: Math.max(0, (p.stockUnits || 0) + addUnits) };
      }),
    }));
  };

  const restockFridgeUnits = (productId: string, unitsCount: number) => {
    if (!Number.isFinite(unitsCount) || unitsCount === 0) return;
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId
          ? { ...p, stockUnits: Math.max(0, (p.stockUnits || 0) + Math.round(unitsCount)) }
          : p
      ),
    }));
  };

  const applyFridgeAudit = (countsByProductId: Record<string, number>) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (countsByProductId[p.id] === undefined) return p;
        return { ...p, stockUnits: Math.max(0, Math.round(countsByProductId[p.id])) };
      }),
    }));
  };

  const adjustPlasticCups = (delta: number) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        plasticCupsStock: Math.max(0, prev.settings.plasticCupsStock + Math.round(delta)),
      },
    }));
  };

  // --- EXPENSES ---
  const addExpense = (category: string, description: string, amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const record: ExpenseRecord = {
      id: generateId('exp'),
      timestamp: new Date().toISOString(),
      category,
      description: description.trim() || category,
      amount: Number(amount.toFixed(2)),
      shiftId: state.settings.currentShiftId,
      createdBy: currentUser?.displayName,
      createdById: currentUser?.id,
    };
    setState((prev) => ({
      ...prev,
      expenses: [record, ...prev.expenses],
    }));
  };

  const deleteExpense = (expenseId: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== expenseId),
    }));
  };

  const addExpenseCategory = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setState((prev) => {
      if (prev.settings.expenseCategories.includes(clean)) return prev;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          expenseCategories: [...prev.settings.expenseCategories, clean],
        },
      };
    });
  };

  const removeExpenseCategory = (name: string) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        expenseCategories: prev.settings.expenseCategories.filter((c) => c !== name),
      },
    }));
  };

  // --- CREDIT LEDGER ---
  const addCustomer = (name: string, phone: string, notes: string): CreditCustomer => {
    const customer: CreditCustomer = {
      id: generateId('cust'),
      name: name.trim(),
      phone: phone.trim(),
      notes: notes.trim(),
      balance: 0,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      customers: [customer, ...prev.customers],
    }));
    return customer;
  };

  const updateCustomer = (id: string, updates: Partial<Pick<CreditCustomer, 'name' | 'phone' | 'notes'>>) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
  };

  const deleteCustomer = (id: string) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== id),
      creditTransactions: prev.creditTransactions.filter((t) => t.customerId !== id),
    }));
  };

  const addManualCreditCharge = (customerId: string, amount: number, note: string) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const tx: CreditTransaction = {
      id: generateId('ctx'),
      customerId,
      timestamp: new Date().toISOString(),
      type: 'charge',
      amount: Number(amount.toFixed(2)),
      note: note.trim() || 'مسحوبات آجلة',
      shiftId: state.settings.currentShiftId,
      createdBy: currentUser?.displayName,
      createdById: currentUser?.id,
    };
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === customerId
          ? { ...c, balance: Number((c.balance + tx.amount).toFixed(2)) }
          : c
      ),
      creditTransactions: [tx, ...prev.creditTransactions],
    }));
  };

  const recordCreditPayment = (
    customerId: string,
    amount: number,
    paymentMethod: 'cash' | 'vodafone' | 'instapay',
    note: string
  ) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const tx: CreditTransaction = {
      id: generateId('ctx'),
      customerId,
      timestamp: new Date().toISOString(),
      type: 'payment',
      amount: Number(amount.toFixed(2)),
      paymentMethod,
      note: note.trim() || 'تحصيل دفعة من الحساب',
      shiftId: state.settings.currentShiftId,
      createdBy: currentUser?.displayName,
      createdById: currentUser?.id,
    };
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === customerId
          ? { ...c, balance: Math.max(0, Number((c.balance - tx.amount).toFixed(2))) }
          : c
      ),
      creditTransactions: [tx, ...prev.creditTransactions],
    }));
  };

  // --- DAY CLOSURE ---
  const setOpeningCash = (amount: number) => {
    if (!Number.isFinite(amount) || amount < 0) return;
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, openingCash: Number(amount.toFixed(2)) },
    }));
  };

  const closeCashDrawer = (countedCash: number, notes?: string): CashDrawerCloseout | null => {
    if (!currentUser || (!currentUser.isOwner && !currentUser.permissions.canCloseShift) || !Number.isFinite(countedCash) || countedCash < 0) return null;
    const closedAt = new Date().toISOString();
    const record: CashDrawerCloseout = {
      id: generateId('drawer-close'),
      shiftId: currentDrawerCashSummary.shiftId,
      attendanceId: currentAttendanceId || undefined,
      openedAt: currentDrawerCashSummary.openedAt,
      closedAt,
      openingCash: currentDrawerCashSummary.openingCash,
      cashSales: Number(currentDrawerCashSummary.cashSales.toFixed(2)),
      creditDownPaymentsCash: Number(currentDrawerCashSummary.creditDownPaymentsCash.toFixed(2)),
      creditCashCollections: Number(currentDrawerCashSummary.creditCashCollections.toFixed(2)),
      expenses: Number(currentDrawerCashSummary.expenses.toFixed(2)),
      expectedCash: currentDrawerCashSummary.expectedCash,
      countedCash: Number(countedCash.toFixed(2)),
      difference: Number((countedCash - currentDrawerCashSummary.expectedCash).toFixed(2)),
      closedById: currentUser.id,
      closedByName: currentUser.displayName,
      notes: notes?.trim() || undefined,
    };
    setState((prev) => ({ ...prev, cashDrawerCloseouts: [record, ...(prev.cashDrawerCloseouts || [])] }));
    return record;
  };

  const closeCurrentDay = (actualDrawerCash: number, nextOpeningCash: number, notes?: string): DayClosure => {
    const summary = computeShiftSummary(state, state.settings.currentShiftId, state.settings.openingCash);
    const nowIso = new Date().toISOString();
    const closure: DayClosure = {
      id: generateId('close'),
      shiftId: state.settings.currentShiftId,
      openedAt: state.settings.currentShiftOpenedAt,
      openedById: state.settings.currentShiftOpenedById,
      openedByName: state.settings.currentShiftOpenedByName,
      closedAt: nowIso,
      closedById: currentUser?.id,
      closedByName: currentUser?.displayName,
      openingCash: summary.openingCash,
      cashSales: summary.cashSales,
      vodafoneSales: summary.vodafoneSales,
      instapaySales: summary.instapaySales,
      creditSalesTotal: summary.creditSalesTotal,
      creditDownPaymentsCash: summary.creditDownPaymentsCash,
      creditDownPaymentsWallet: summary.creditDownPaymentsWallet,
      creditCashCollections: summary.creditCashCollections,
      creditWalletCollections: summary.creditWalletCollections,
      totalExpenses: summary.totalExpenses,
      expectedDrawerCash: summary.expectedDrawerCash,
      actualDrawerCash: Number(actualDrawerCash.toFixed(2)),
      drawerDiff: Number((actualDrawerCash - summary.expectedDrawerCash).toFixed(2)),
      totalSales: summary.totalSales,
      totalCost: summary.totalCost,
      estimatedProfit: summary.estimatedProfit,
      salesCount: summary.salesCount,
      expensesCount: summary.expensesCount,
      categoryBreakdown: summary.categoryBreakdown,
      notes: notes?.trim() || undefined,
      createdBy: currentUser?.displayName,
      createdById: currentUser?.id,
    };

    setState((prev) => ({
      ...prev,
      closures: [closure, ...prev.closures],
      settings: {
        ...prev.settings,
        openingCash: Math.max(0, Number(nextOpeningCash.toFixed(2))),
        currentShiftId: `shift_${Date.now().toString(36)}`,
        currentShiftOpenedAt: nowIso,
        currentShiftOpenedById: currentUser?.id,
        currentShiftOpenedByName: currentUser?.displayName,
      },
    }));

    return closure;
  };

  // --- CATEGORIES & PRODUCTS CRUD ---
  const addCategory = (name: string, mode: Category['mode']): Category => {
    const newCat: Category = {
      id: generateId('cat'),
      name: name.trim(),
      mode,
      order: state.categories.length + 1,
    };
    setState((prev) => ({
      ...prev,
      categories: [...prev.categories, newCat],
    }));
    return newCat;
  };

  const updateCategory = (id: string, updates: Partial<Pick<Category, 'name' | 'mode' | 'order'>>) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
  };

  const moveCategoryOrder = (id: string, direction: 'up' | 'down') => {
    setState((prev) => {
      const sorted = [...prev.categories].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((c) => c.id === id);
      if (idx < 0) return prev;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= sorted.length) return prev;
      const reordered = [...sorted];
      [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
      const normalized = reordered.map((c, i) => ({ ...c, order: i + 1 }));
      return { ...prev, categories: normalized };
    });
  };

  const deleteCategory = (id: string) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== id),
      products: prev.products.filter((p) => p.categoryId !== id),
    }));
  };

  const addProduct = (product: Omit<Product, 'id'>): Product => {
    const sameCatCount = state.products.filter((p) => p.categoryId === product.categoryId).length;
    const created: Product = {
      ...product,
      order: typeof product.order === 'number' ? product.order : sameCatCount + 1,
      id: generateId('prod'),
    };
    setState((prev) => ({
      ...prev,
      products: [...prev.products, created],
    }));
    return created;
  };

  const updateProduct = (id: string, updates: Partial<Omit<Product, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    }));
  };

  const moveProductOrder = (id: string, direction: 'up' | 'down') => {
    setState((prev) => {
      const target = prev.products.find((p) => p.id === id);
      if (!target) return prev;
      const siblings = prev.products
        .filter((p) => p.categoryId === target.categoryId)
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      const idx = siblings.findIndex((p) => p.id === id);
      if (idx < 0) return prev;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= siblings.length) return prev;
      const reordered = [...siblings];
      [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
      const orderMap = new Map<string, number>();
      reordered.forEach((p, i) => orderMap.set(p.id, i + 1));
      return {
        ...prev,
        products: prev.products.map((p) =>
          orderMap.has(p.id) ? { ...p, order: orderMap.get(p.id) } : p
        ),
      };
    });
  };

  const deleteProduct = (id: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
  };

  // --- SETTINGS & ADMIN AUTH ---
  const canAccessAdmin = (permissions: UserPermissions) =>
    permissions.canViewReports || permissions.canInventory || permissions.canManagePrices ||
    permissions.canManageSettings || permissions.canManageUsers || permissions.canVoidSales ||
    permissions.canViewAttendance || permissions.canManageAttendance;

  const loginUser = (username: string, password: string): PosUser | null => {
    const user = state.users.find((candidate) => candidate.active && candidate.loginEnabled !== false &&
      (candidate.username.trim().toLowerCase() === username.trim().toLowerCase() || candidate.email?.trim().toLowerCase() === username.trim().toLowerCase()) &&
      candidate.password === password);
    if (!user) return null;
    if (user.isOwner) {
      setCurrentAttendanceId(null);
    } else {
      const attendanceId = generateId('attendance');
      const loggedInAt = new Date().toISOString();
      setCurrentAttendanceId(attendanceId);
      setState((prev) => ({ ...prev, attendance: [{ id: attendanceId, userId: user.id, userName: user.displayName, loggedInAt, shiftId: prev.settings.currentShiftId, startedById: user.id, startedByName: user.displayName }, ...prev.attendance] }));
    }
    setCurrentUser(user);
    setIsAdminUnlocked(canAccessAdmin(user.permissions));
    return user;
  };

  const logoutUser = () => {
    if (currentAttendanceId && currentUser) {
      const loggedOutAt = new Date().toISOString();
      setState((prev) => ({ ...prev, attendance: prev.attendance.map((record) => record.id === currentAttendanceId ? { ...record, loggedOutAt, closedById: currentUser.id, closedByName: currentUser.displayName } : record) }));
    }
    setCurrentAttendanceId(null);
    setCurrentUser(null);
    setIsAdminUnlocked(false);
  };

  const updateOwnCredentials = (email: string, currentPassword: string, newPassword: string): boolean => {
    if (!currentUser || currentPassword !== currentUser.password) return false;
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return false;
    if (newPassword && newPassword.length < 4) return false;
    if (state.users.some((user) => user.id !== currentUser.id && user.email?.trim().toLowerCase() === normalizedEmail)) return false;
    const nextPassword = newPassword || currentUser.password;
    setState((prev) => ({ ...prev, users: prev.users.map((user) => user.id === currentUser.id ? { ...user, email: normalizedEmail, password: nextPassword } : user), settings: currentUser.isOwner ? { ...prev.settings, adminPassword: nextPassword } : prev.settings }));
    setCurrentUser((user) => user ? { ...user, email: normalizedEmail, password: nextPassword } : user);
    return true;
  };

  const verifyAdminLogin = (username: string, password: string): boolean => {
    const ok = state.users.some((user) => user.active && user.loginEnabled !== false && canAccessAdmin(user.permissions) &&
      (user.username.trim().toLowerCase() === username.trim().toLowerCase() || user.email?.trim().toLowerCase() === username.trim().toLowerCase()) && user.password === password) ||
      (username.trim().toLowerCase() === state.settings.adminUsername.trim().toLowerCase() && password === state.settings.adminPassword);
    if (ok) setIsAdminUnlocked(true);
    return ok;
  };

  const lockAdmin = () => setIsAdminUnlocked(false);

  const addEmployee = (input: { displayName: string; loginEnabled: boolean; username: string; password: string; permissions: UserPermissions }): boolean => {
    if (!currentUser?.isOwner) return false;
    const username = input.username.trim();
    if (!input.displayName.trim()) return false;
    if (input.loginEnabled && ((!input.permissions.canSell && !input.permissions.canCloseShift) || username.length < 3 || input.password.length < 4 ||
      state.users.some((user) => user.loginEnabled !== false && user.username.toLowerCase() === username.toLowerCase()))) return false;
    setState((prev) => ({ ...prev, users: [...prev.users, {
      id: generateId('user'), displayName: input.displayName.trim(), username: input.loginEnabled ? username : '',
      password: input.loginEnabled ? input.password : '', loginEnabled: input.loginEnabled,
      active: true, isOwner: false,
      permissions: input.loginEnabled ? { ...input.permissions } : { ...EMPLOYEE_PERMISSION_DEFAULTS },
      createdAt: new Date().toISOString(),
    }] }));
    return true;
  };

  const canManageAttendance = () => Boolean(currentUser && (currentUser.isOwner || currentUser.permissions.canManageAttendance));

  const manualClockIn = (employeeId: string): boolean => {
    if (!canManageAttendance()) return false;
    const employee = state.users.find((user) => user.id === employeeId && user.active && !user.isOwner && user.loginEnabled === false);
    if (!employee || state.attendance.some((record) => record.userId === employeeId && !record.loggedOutAt)) return false;
    const record: AttendanceRecord = {
      id: generateId('attendance'), userId: employee.id, userName: employee.displayName,
      loggedInAt: new Date().toISOString(), shiftId: state.settings.currentShiftId,
      startedById: currentUser!.id, startedByName: currentUser!.displayName,
    };
    setState((prev) => prev.attendance.some((item) => item.userId === employeeId && !item.loggedOutAt)
      ? prev
      : { ...prev, attendance: [record, ...prev.attendance] });
    return true;
  };

  const manualClockOut = (attendanceId: string): boolean => {
    if (!canManageAttendance()) return false;
    const record = state.attendance.find((item) => item.id === attendanceId && !item.loggedOutAt);
    const employee = record && state.users.find((user) => user.id === record.userId && user.loginEnabled === false && !user.isOwner);
    if (!record || !employee) return false;
    const loggedOutAt = new Date().toISOString();
    setState((prev) => ({ ...prev, attendance: prev.attendance.map((item) => item.id === attendanceId && !item.loggedOutAt
      ? { ...item, loggedOutAt, closedById: currentUser!.id, closedByName: currentUser!.displayName }
      : item) }));
    return true;
  };

  const updateEmployee = (id: string, updates: Partial<Pick<PosUser, 'displayName' | 'username' | 'password' | 'active' | 'permissions'>>): boolean => {
    if (!currentUser?.isOwner) return false;
    const target = state.users.find((user) => user.id === id);
    if (!target || target.isOwner) return false;
    const nextUsername = updates.username?.trim();
    if (nextUsername && (nextUsername.length < 3 || state.users.some((user) => user.id !== id && user.username.toLowerCase() === nextUsername.toLowerCase()))) return false;
    if (updates.password !== undefined && updates.password.length > 0 && updates.password.length < 4) return false;
    const normalized = target.loginEnabled === false
      ? { ...updates, username: '', password: '', permissions: { ...EMPLOYEE_PERMISSION_DEFAULTS } }
      : { ...updates, ...(nextUsername ? { username: nextUsername } : {}) };
    setState((prev) => ({ ...prev, users: prev.users.map((user) => user.id === id ? {
      ...user,
      ...normalized,
      permissions: user.loginEnabled === false
        ? { ...EMPLOYEE_PERMISSION_DEFAULTS }
        : normalized.permissions ? { ...user.permissions, ...normalized.permissions } : user.permissions,
    } : user) }));
    if (currentUser?.id === id && normalized.active === false) logoutUser();
    else if (currentUser?.id === id) setCurrentUser((user) => user ? { ...user, ...normalized, permissions: normalized.permissions ? { ...user.permissions, ...normalized.permissions } : user.permissions } : user);
    return true;
  };

  const deleteEmployee = (id: string): boolean => {
    if (!currentUser?.isOwner) return false;
    const target = state.users.find((user) => user.id === id);
    if (!target || target.isOwner || currentUser?.id === id || state.attendance.some((record) => record.userId === id && !record.loggedOutAt)) return false;
    setState((prev) => ({ ...prev, users: prev.users.filter((user) => user.id !== id) }));
    return true;
  };

  const updateTable = (number: number, updates: Partial<CafeTable>) => {
    if (!currentUser || (!currentUser.isOwner && !currentUser.permissions.canSell)) return;
    setState((prev) => ({ ...prev, tables: prev.tables.map((table) => table.number === number ? { ...table, ...updates } : table) }));
  };

  const updateSettings = (updates: Partial<ShopSettings>) => {
    setState((prev) => {
      const settings = { ...prev.settings, ...updates };
      return {
        ...prev,
        settings,
        users: prev.users.map((user) => user.isOwner ? {
          ...user,
          username: settings.adminUsername,
          password: settings.adminPassword,
        } : user),
      };
    });
  };

  const exportBackupJson = (): string => {
    return JSON.stringify(state, null, 2);
  };

  const importBackupJson = (jsonString: string): boolean => {
    try {
      const parsed = JSON.parse(jsonString) as Partial<PosState>;
      if (!parsed || !Array.isArray(parsed.categories) || !Array.isArray(parsed.products) || !parsed.settings) {
        return false;
      }
      const defaults = createDefaultPosState();
      const importedCategories = parsed.categories.slice();
      const freshJuiceCategory = defaults.categories.find((category) => category.id === 'cat_fresh_juices');
      if (freshJuiceCategory && !importedCategories.some((category) => category.id === freshJuiceCategory.id)) importedCategories.push(freshJuiceCategory);
      setState({
        ...defaults,
        ...parsed,
        users: Array.isArray(parsed.users) && parsed.users.length ? parsed.users.map((user) => normalizeSavedUser(user, defaults.users[0])) : defaults.users,
        categories: importedCategories,
        products: migrateLegacyDrinkServiceModes(parsed.products, importedCategories),
        sales: Array.isArray(parsed.sales) ? parsed.sales : [],
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
        customers: Array.isArray(parsed.customers) ? parsed.customers : defaults.customers,
        creditTransactions: Array.isArray(parsed.creditTransactions) ? parsed.creditTransactions : defaults.creditTransactions,
        closures: Array.isArray(parsed.closures) ? parsed.closures : [],
        attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
        cashDrawerCloseouts: Array.isArray(parsed.cashDrawerCloseouts) ? parsed.cashDrawerCloseouts : [],
        tables: mergeSavedTables(Array.isArray(parsed.tables) ? parsed.tables : undefined, defaults.tables),
        settings: {
          ...defaults.settings,
          ...parsed.settings,
          logoDataUrl: parsed.settings.logoRemoved
            ? ''
            : parsed.settings.logoDataUrl || defaults.settings.logoDataUrl,
          logoRemoved: parsed.settings.logoRemoved ?? false,
        },
      });
      return true;
    } catch {
      return false;
    }
  };

  const resetAllData = () => {
    const fresh = createDefaultPosState();
    fresh.products = migrateLegacyDrinkServiceModes(fresh.products, fresh.categories);
    setState(fresh);
  };

  return {
    state,
    currentUser,
    currentShiftSummary,
    currentDrawerCashSummary,
    isAdminUnlocked,
    verifyAdminLogin,
    loginUser,
    logoutUser,
    updateOwnCredentials,
    addEmployee,
    manualClockIn,
    manualClockOut,
    updateEmployee,
    deleteEmployee,
    updateTable,
    lockAdmin,
    completeSale,
    updateSale,
    voidSale,
    restockCoffeeKg,
    setCoffeeStockKg,
    restockFridgePacks,
    restockFridgeUnits,
    applyFridgeAudit,
    adjustPlasticCups,
    addExpense,
    deleteExpense,
    addExpenseCategory,
    removeExpenseCategory,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    addManualCreditCharge,
    recordCreditPayment,
    setOpeningCash,
    closeCurrentDay,
    closeCashDrawer,
    addCategory,
    updateCategory,
    moveCategoryOrder,
    deleteCategory,
    addProduct,
    updateProduct,
    moveProductOrder,
    deleteProduct,
    updateSettings,
    exportBackupJson,
    importBackupJson,
    resetAllData,
  };
}
