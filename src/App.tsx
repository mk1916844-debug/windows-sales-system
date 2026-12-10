import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Coffee,
  Lock,
  LogOut,
  Menu,
  Moon,
  Package,
  Receipt,
  ShieldCheck,
  Store,
  Sun,
  Table2,
  UserRoundCog,
  X,
} from 'lucide-react';
import { ActiveTab, DayClosure, SaleRecord, UserPermissions } from './types';
import { usePosStore } from './store/usePosStore';
import { formatCurrency } from './utils/format';
import { PosScreen } from './components/PosScreen';
import { TablesView } from './components/TablesView';
import { InventoryView } from './components/InventoryView';
import { ExpensesView } from './components/ExpensesView';
import { CreditLedgerView } from './components/CreditLedgerView';
import { DayClosureView } from './components/DayClosureView';
import { AdminView } from './components/AdminView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  PeriodReportPrintData,
  PrintDocument,
  ReceiptPrintView,
} from './components/ReceiptPrintView';
import {
  renderClosureReceiptImage,
  renderSaleReceiptImage,
} from './utils/receiptCanvas';
import { printThermalReceiptImage } from './utils/thermalPrint';

interface NavItem {
  id: ActiveTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'pos', label: 'شاشة البيع', icon: Store },
  { id: 'tables', label: 'الترابيزات', icon: Table2 },
  { id: 'inventory', label: 'التلاجة والجرد', icon: Package },
  { id: 'expenses', label: 'المصروفات', icon: Receipt },
  { id: 'credit', label: 'حساب الآجل', icon: BookOpen },
  { id: 'closure', label: 'تقفيل اليوم', icon: Calculator },
  { id: 'admin', label: 'الإدارة', icon: ShieldCheck },
];

const THEME_STORAGE_KEY = 'bunn_esketto_theme';

function loadInitialDark(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light') return false;
    if (saved === 'dark') return true;
  } catch {
    // ignore
  }
  return true;
}

export default function App() {
  const store = usePosStore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('pos');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [printDoc, setPrintDoc] = useState<PrintDocument>(null);
  const [printRasterUrl, setPrintRasterUrl] = useState<string | null>(null);
  const [isDark, setIsDark] = useState<boolean>(loadInitialDark);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showAccountDialog, setShowAccountDialog] = useState(false);
  const [accountEmail, setAccountEmail] = useState('');
  const [accountCurrentPassword, setAccountCurrentPassword] = useState('');
  const [accountNewPassword, setAccountNewPassword] = useState('');
  const [accountMessage, setAccountMessage] = useState('');

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  const shiftExpenses = useMemo(
    () =>
      store.state.expenses.filter(
        (e) => e.shiftId === store.state.settings.currentShiftId
      ),
    [store.state.expenses, store.state.settings.currentShiftId]
  );

  const triggerPrint = async (doc: PrintDocument) => {
    if (!doc) return;
    const settings = store.state.settings;
    const useRaster =
      settings.printAsImage !== false &&
      (doc.type === 'sale' || doc.type === 'closure');

    // Primary thermal path: isolated decoded PNG image (zero text nodes -> zero '????' on thermal printers)
    if (useRaster) {
      try {
        const rendered =
          doc.type === 'sale'
            ? await renderSaleReceiptImage(doc.sale, settings)
            : await renderClosureReceiptImage(doc.closure, settings);

        if (rendered.dataUrl) {
          const copies =
            doc.type === 'sale' ? Math.max(1, Math.min(2, settings.receiptCopies || 1)) : 1;
          const ok = await printThermalReceiptImage(rendered, {
            silent: settings.silentPrint !== false,
            deviceName: settings.printerName || '',
            copies,
          });
          if (ok) return;
        }
      } catch {
        // Fall through to HTML print fallback below
      }
    }

    // Fallback HTML print (used for A4 period reports or when raster mode is explicitly disabled)
    setPrintRasterUrl(null);
    setPrintDoc(doc);

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        setTimeout(resolve, 120);
      });
    });

    if (window.bunnDesktop?.printReceipt) {
      const copies =
        doc.type === 'sale' ? Math.max(1, Math.min(2, settings.receiptCopies || 1)) : 1;
      const result = await window.bunnDesktop.printReceipt({
        silent: settings.silentPrint !== false,
        deviceName: settings.printerName || '',
        copies,
      });
      if (!result.ok) {
        window.print();
      }
    } else {
      window.print();
    }
  };

  const handlePrintSale = (sale: SaleRecord) => triggerPrint({ type: 'sale', sale });
  const handlePrintClosure = (closure: DayClosure) =>
    triggerPrint({ type: 'closure', closure });
  const handlePrintPeriodReport = (report: PeriodReportPrintData) =>
    triggerPrint({ type: 'period_report', report });

  const activeUser = store.currentUser;
  const permissions: UserPermissions = activeUser?.isOwner ? activeUser.permissions : { ...(activeUser?.permissions ?? { canSell: false, canInventory: false, canExpenses: false, canCredit: false, canCloseShift: false, canViewReports: false, canViewCosts: false, canManagePrices: false, canManageSettings: false, canManageUsers: false, canVoidSales: false, canApplyDiscount: false, canViewAttendance: false, canManageAttendance: false }), canManageUsers: false };
  const attendanceOnly = Boolean(activeUser && !activeUser.isOwner && !permissions.canSell && !permissions.canInventory && !permissions.canExpenses && !permissions.canCredit && !permissions.canCloseShift && !permissions.canViewReports && !permissions.canManagePrices && !permissions.canManageSettings && !permissions.canManageUsers && !permissions.canVoidSales && !permissions.canViewAttendance && !permissions.canManageAttendance);
  const canOpenAdmin = Boolean(permissions && (
    permissions.canViewReports || permissions.canInventory || permissions.canManagePrices ||
    permissions.canManageSettings || permissions.canManageUsers || permissions.canVoidSales || permissions.canViewAttendance || permissions.canManageAttendance
  ));
  const visibleNavItems = activeUser ? NAV_ITEMS.filter((item) => {
    if (item.id === 'admin') return canOpenAdmin;
    if (item.id === 'pos') return permissions?.canSell;
    if (item.id === 'tables') return Boolean(activeUser?.isOwner || permissions?.canSell);
    if (item.id === 'inventory') return permissions?.canInventory;
    if (item.id === 'expenses') return permissions?.canExpenses;
    if (item.id === 'credit') return permissions?.canCredit;
    if (item.id === 'closure') return permissions?.canCloseShift;
    return false;
  }) : [];
  const activeNav = visibleNavItems.find((n) => n.id === activeTab) || visibleNavItems[0] || NAV_ITEMS[0];

  const handleEmployeeLogin = (event: React.FormEvent) => {
    event.preventDefault();
    const user = store.loginUser(loginUsername, loginPassword);
    if (!user) {
      setLoginError('اسم المستخدم أو كلمة المرور غير صحيحة، أو الحساب موقوف');
      return;
    }
    setLoginError('');
    setLoginPassword('');
    const p = user.permissions;
    setActiveTab(p.canSell ? 'pos' : p.canInventory ? 'inventory' : p.canExpenses ? 'expenses' : p.canCredit ? 'credit' : p.canCloseShift ? 'closure' : 'admin');
  };

  if (!activeUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F5] dark:bg-stone-950 p-4" dir="rtl">
        <form onSubmit={handleEmployeeLogin} className="w-full max-w-sm rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 shadow-xl space-y-4">
          <div className="text-center space-y-1">
            <div className="mx-auto w-12 h-12 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 flex items-center justify-center overflow-hidden p-1">{store.state.settings.logoDataUrl ? <img src={store.state.settings.logoDataUrl} alt={store.state.settings.shopName} className="h-full w-full object-contain" /> : <Coffee className="w-6 h-6 text-amber-600" />}</div>
            <h1 className="text-lg font-bold text-stone-900 dark:text-stone-100">بن اسكتو</h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">سجّل الدخول بحسابك الوظيفي للمتابعة</p>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5 text-stone-700 dark:text-stone-300">اسم المستخدم</label>
            <input autoFocus value={loginUsername} onChange={(e) => setLoginUsername(e.target.value)} className="w-full h-11 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100" autoComplete="username" placeholder="اسم المستخدم أو البريد الإلكتروني" required />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5 text-stone-700 dark:text-stone-300">كلمة المرور</label>
            <input type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} className="w-full h-11 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 text-sm text-stone-900 dark:text-stone-100" autoComplete="current-password" required />
          </div>
          {loginError && <p className="text-xs font-semibold text-red-600 dark:text-red-400">{loginError}</p>}
          <button type="submit" className="w-full h-11 rounded-lg bg-stone-900 dark:bg-amber-600 text-white dark:text-stone-950 text-sm font-bold hover:opacity-90 cursor-pointer">دخول</button>
          <p className="text-[11px] text-center text-stone-500 dark:text-stone-400">الدخول الأول: admin / 1234 — يمكنك تغيير البريد وكلمة المرور من «حسابي» بعد الدخول.</p>
        </form>
      </div>
    );
  }

  if (attendanceOnly) {
    const activeRecord = [...store.state.attendance].reverse().find((record) => record.userId === activeUser.id && !record.loggedOutAt);
    return <div dir="rtl" className="min-h-screen flex items-center justify-center bg-[#F7F7F5] dark:bg-stone-950 p-4"><section className="w-full max-w-md space-y-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 text-center shadow-xl"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"><Coffee className="h-7 w-7" /></div><h1 className="text-xl font-bold">تسجيل الحضور والانصراف</h1><p className="text-sm text-stone-500">أهلًا {activeUser.displayName}، تم تسجيل حضورك عند الدخول.</p><p className="rounded-lg bg-stone-50 p-3 text-sm dark:bg-stone-950">وقت الحضور: {activeRecord ? new Date(activeRecord.loggedInAt).toLocaleString('ar-EG') : 'لا توجد جلسة حضور مفتوحة'}</p><button type="button" onClick={store.logoutUser} className="w-full rounded-lg bg-stone-900 px-4 py-3 font-bold text-white dark:bg-amber-600 dark:text-stone-950">تسجيل الانصراف والخروج</button></section></div>;
  }

  return (
    <>
      <div className="no-print min-h-screen flex bg-[#F7F7F5] dark:bg-stone-950 text-stone-900 dark:text-stone-100 transition-colors">
        {/* DESKTOP SIDEBAR (RTL Right Side) */}
        <aside className="hidden md:flex w-[228px] shrink-0 flex-col border-l border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900">
          <div className="px-4 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center gap-2.5">
            {store.state.settings.logoDataUrl ? (
              <div className="w-9 h-9 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 flex items-center justify-center overflow-hidden shrink-0 p-1">
                <img
                  src={store.state.settings.logoDataUrl}
                  alt={store.state.settings.shopName}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-lg bg-stone-900 dark:bg-amber-600 text-amber-400 dark:text-stone-950 flex items-center justify-center shrink-0">
                <Coffee className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                {store.state.settings.shopName}
              </div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                نظام الكاشير والمطحنة
              </div>
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-stone-900 dark:bg-amber-600 text-white dark:text-stone-950'
                      : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive
                          ? 'text-amber-400 dark:text-stone-950'
                          : 'text-stone-500 dark:text-stone-400'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'admin' && !store.isAdminUnlocked && (
                    <Lock className="w-3.5 h-3.5 opacity-60 shrink-0" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Shift Quick Readout + Theme Switch + Install Button */}
          <div className="p-3 border-t border-stone-200 dark:border-stone-800 space-y-2.5 bg-stone-50/70 dark:bg-stone-900/80">
            <div className="px-1 space-y-1 text-xs">
              <div className="flex justify-between text-stone-500 dark:text-stone-400">
                <span>مبيعات اليوم</span>
                <span className="font-num font-bold text-stone-900 dark:text-stone-100">
                  {formatCurrency(store.currentShiftSummary.totalSales)}
                </span>
              </div>
              <div className="flex justify-between text-stone-500 dark:text-stone-400">
                <span>صافي الدرج</span>
                <span className="font-num font-bold text-amber-800 dark:text-amber-400">
                  {formatCurrency(store.currentShiftSummary.expectedDrawerCash)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsDark((v) => !v)}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>الوضع النهاري</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                  <span>الوضع الليلي</span>
                </>
              )}
            </button>

            <PWAInstallButton />
          </div>
        </aside>

        {/* MOBILE DRAWER */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div className="w-64 bg-white dark:bg-stone-900 border-l border-stone-200 dark:border-stone-800 flex flex-col shadow-xl">
              <div className="px-4 py-3.5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
                <span className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  {store.state.settings.shopName}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-1 text-stone-500 dark:text-stone-400 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold cursor-pointer ${
                        isActive
                          ? 'bg-stone-900 dark:bg-amber-600 text-white dark:text-stone-950'
                          : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'admin' && !store.isAdminUnlocked && (
                        <Lock className="w-3.5 h-3.5 opacity-60" />
                      )}
                    </button>
                  );
                })}
              </nav>
              <div className="p-3 border-t border-stone-200 dark:border-stone-800 space-y-2">
                <button
                  type="button"
                  onClick={() => setIsDark((v) => !v)}
                  className="w-full flex items-center justify-center gap-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 cursor-pointer"
                >
                  {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{isDark ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
                </button>
                <PWAInstallButton />
              </div>
            </div>
            <div
              className="flex-1 bg-black/50"
              onClick={() => setMobileNavOpen(false)}
            />
          </div>
        )}

        {/* MAIN CONTENT VIEWPORT */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Clean Single-Row Top Bar */}
          <header className="h-14 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="md:hidden p-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 cursor-pointer"
                aria-label="القائمة"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="text-base font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap truncate">
                {activeNav.label}
              </h1>
            </div>

            <div className="hidden sm:flex items-center gap-3 text-xs text-stone-500 dark:text-stone-400 whitespace-nowrap">
              <span className="font-num">
                فواتير اليوم:{' '}
                <strong className="text-stone-900 dark:text-stone-100">
                  {store.currentShiftSummary.salesCount}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-num">
                المصروفات:{' '}
                <strong className="text-red-700 dark:text-red-400">
                  {formatCurrency(store.currentShiftSummary.totalExpenses)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-num">
                الخزينة:{' '}
                <strong className="text-amber-800 dark:text-amber-400">
                  {formatCurrency(store.currentShiftSummary.expectedDrawerCash)}
                </strong>
              </span>
            </div>

            <div className="shrink-0 flex items-center gap-2">
              <button type="button" onClick={() => { setAccountEmail(activeUser.email || ''); setAccountCurrentPassword(''); setAccountNewPassword(''); setAccountMessage(''); setShowAccountDialog(true); }} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"><UserRoundCog className="w-3.5 h-3.5" /><span>حسابي</span></button>
              <span className="hidden lg:inline text-xs text-stone-500 dark:text-stone-400">{activeUser.displayName}</span>
              <button type="button" onClick={store.logoutUser} className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-2.5 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"><LogOut className="w-3.5 h-3.5" /><span>خروج</span></button>
              {permissions?.canCloseShift && activeTab !== 'closure' ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('closure')}
                  className="px-3.5 py-1.5 rounded-lg bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  تقفيل اليوم
                </button>
              ) : activeTab === 'closure' ? (
                <button
                  type="button"
                  onClick={() => setActiveTab(permissions?.canSell ? 'pos' : (visibleNavItems[0]?.id || 'pos'))}
                  className="px-3.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-900 dark:text-stone-100 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  العودة للكاشير
                </button>
              ) : null}
            </div>
          </header>

          {/* Active Workspace Body */}
          <main className="flex-1 p-4 lg:p-5 overflow-y-auto">
            {activeTab === 'pos' && permissions.canSell && (
              <PosScreen
                categories={store.state.categories}
                products={store.state.products}
                customers={store.state.customers}
                plasticCupsStock={store.state.settings.plasticCupsStock}
                minPlasticCups={store.state.settings.minPlasticCups}
                onAddCustomer={store.addCustomer}
                onCompleteSale={store.completeSale}
                canApplyDiscount={permissions.canApplyDiscount}
                isOwner={!!activeUser?.isOwner}
                discountMaxPercent={store.state.settings.cashierDiscountMaxPercent}
                ownerUsername={store.state.users.find((user) => user.isOwner)?.username || ''}
                onPrintSale={handlePrintSale}
              />
            )}

            {activeTab === 'tables' && (activeUser.isOwner || permissions.canSell) && <TablesView tables={store.state.tables} categories={store.state.categories} products={store.state.products} staff={store.state.users} currentUser={activeUser} onUpdateTable={store.updateTable} onCompleteSale={store.completeSale} onPrintSale={handlePrintSale} />}

            {activeTab === 'inventory' && permissions.canInventory && (
              <InventoryView
                categories={store.state.categories}
                products={store.state.products}
                plasticCupsStock={store.state.settings.plasticCupsStock}
                minPlasticCups={store.state.settings.minPlasticCups}
                onRestockFridgePacks={store.restockFridgePacks}
                onRestockFridgeUnits={store.restockFridgeUnits}
                onApplyFridgeAudit={store.applyFridgeAudit}
                onAdjustPlasticCups={store.adjustPlasticCups}
              />
            )}

            {activeTab === 'expenses' && permissions.canExpenses && (
              <ExpensesView
                expenses={store.state.expenses}
                currentShiftId={store.state.settings.currentShiftId}
                expenseCategories={store.state.settings.expenseCategories}
                onAddExpense={store.addExpense}
                onDeleteExpense={store.deleteExpense}
                onAddExpenseCategory={store.addExpenseCategory}
              />
            )}

            {activeTab === 'credit' && permissions.canCredit && (
              <CreditLedgerView
                customers={store.state.customers}
                transactions={store.state.creditTransactions}
                currentShiftId={store.state.settings.currentShiftId}
                onAddCustomer={store.addCustomer}
                onUpdateCustomer={store.updateCustomer}
                onDeleteCustomer={store.deleteCustomer}
                onAddManualCharge={store.addManualCreditCharge}
                onRecordPayment={store.recordCreditPayment}
              />
            )}

            {activeTab === 'closure' && permissions.canCloseShift && (
              <DayClosureView
                summary={store.currentShiftSummary}
                openedAt={store.state.settings.currentShiftOpenedAt}
                shiftExpenses={shiftExpenses}
                pastClosures={store.state.closures}
                cashDrawerCloseouts={store.state.cashDrawerCloseouts}
                drawerExpectedCash={store.currentDrawerCashSummary.expectedCash}
                drawerOpenedAt={store.currentDrawerCashSummary.openedAt}
                onCloseCashDrawer={store.closeCashDrawer}
                onSetOpeningCash={store.setOpeningCash}
                onCloseDay={store.closeCurrentDay}
                onPrintClosure={handlePrintClosure}
                whatsappPhone={store.state.settings.whatsappReportPhone}
                whatsappTemplate={store.state.settings.whatsappReportTemplate}
                shopName={store.state.settings.shopName}
                canViewProfit={permissions.canViewCosts}
                canPrintClosure={permissions.canViewCosts}
              />
            )}

            {activeTab === 'admin' && canOpenAdmin && (
              <AdminView
                state={store.state}
                currentUser={activeUser}
                permissions={permissions}
                isAdminUnlocked={store.isAdminUnlocked}
                onVerifyAdmin={store.verifyAdminLogin}
                onLockAdmin={store.lockAdmin}
                onAddCategory={store.addCategory}
                onUpdateCategory={store.updateCategory}
                onMoveCategoryOrder={store.moveCategoryOrder}
                onDeleteCategory={store.deleteCategory}
                onAddProduct={store.addProduct}
                onUpdateProduct={store.updateProduct}
                onMoveProductOrder={store.moveProductOrder}
                onDeleteProduct={store.deleteProduct}
                onRestockCoffeeKg={store.restockCoffeeKg}
                onSetCoffeeStockKg={store.setCoffeeStockKg}
                onUpdateSale={store.updateSale}
                onVoidSale={store.voidSale}
                onUpdateSettings={store.updateSettings}
                onExportBackup={store.exportBackupJson}
                onImportBackup={store.importBackupJson}
                onResetAllData={store.resetAllData}
                onAddEmployee={store.addEmployee}
                onUpdateEmployee={store.updateEmployee}
                onDeleteEmployee={store.deleteEmployee}
                onManualClockIn={store.manualClockIn}
                onManualClockOut={store.manualClockOut}
                onPrintSale={handlePrintSale}
                onPrintClosure={handlePrintClosure}
                onPrintPeriodReport={handlePrintPeriodReport}
              />
            )}
          </main>
        </div>

        {/* Custom User-Selected Background Logo Watermark */}
        {store.state.settings.logoDataUrl && store.state.settings.logoInAppBg && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 md:right-[228px] z-30 flex items-center justify-center overflow-hidden select-none"
          >
            <img
              src={store.state.settings.logoDataUrl}
              alt=""
              style={{
                opacity: store.state.settings.logoBgOpacity ?? 0.08,
                width: `${store.state.settings.logoBgSize ?? 320}px`,
              }}
              className="max-w-[70vw] max-h-[70vh] object-contain"
            />
          </div>
        )}
      </div>

      {showAccountDialog && activeUser && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" dir="rtl">
          <form onSubmit={(event) => { event.preventDefault(); const ok = store.updateOwnCredentials(accountEmail, accountCurrentPassword, accountNewPassword); setAccountMessage(ok ? 'تم تحديث البريد وكلمة المرور بنجاح' : 'تعذر التحديث: تحقق من كلمة المرور الحالية، وصحة البريد، أو جرّب كلمة مرور من 4 أحرف على الأقل'); if (ok) { setAccountCurrentPassword(''); setAccountNewPassword(''); } }} className="w-full max-w-md space-y-4 rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between"><h2 className="text-base font-bold text-stone-900 dark:text-stone-100">حسابي — {activeUser.displayName}</h2><button type="button" onClick={() => setShowAccountDialog(false)} className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800" aria-label="إغلاق"><X className="w-4 h-4" /></button></div>
            <p className="text-xs text-stone-500 dark:text-stone-400">يمكنك تحديث بيانات الدخول بنفسك في أي وقت، دون فتح الإدارة. أدخل كلمة المرور الحالية للتأكيد.</p>
            <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">البريد الإلكتروني<input type="email" required value={accountEmail} onChange={(e) => setAccountEmail(e.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 p-2.5 text-sm text-stone-900 dark:text-stone-100" autoComplete="email" /></label>
            <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">كلمة المرور الحالية<input type="password" required value={accountCurrentPassword} onChange={(e) => setAccountCurrentPassword(e.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 p-2.5 text-sm text-stone-900 dark:text-stone-100" autoComplete="current-password" /></label>
            <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">كلمة المرور الجديدة (اختياري)<input type="password" minLength={4} value={accountNewPassword} onChange={(e) => setAccountNewPassword(e.target.value)} className="mt-1.5 w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 p-2.5 text-sm text-stone-900 dark:text-stone-100" autoComplete="new-password" placeholder="اتركها فارغة إذا كنت تريد تغيير البريد فقط" /></label>
            {accountMessage && <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">{accountMessage}</p>}
            <button type="submit" className="w-full rounded-lg bg-stone-900 dark:bg-amber-600 py-2.5 text-sm font-bold text-white dark:text-stone-950">حفظ بيانات الحساب</button>
          </form>
        </div>
      )}

      {/* Thermal Receipt / Closure / Financial Report Print Layer */}
      <ReceiptPrintView
        doc={printDoc}
        settings={store.state.settings}
        rasterDataUrl={printRasterUrl}
      />

      {/* Offline Notification Banner */}
      <OfflineIndicator />
    </>
  );
}
