import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  FolderOpen,
  HardDriveDownload,
  Lock,
  Minus,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  MessageCircle,
} from 'lucide-react';
import {
  CartItem,
  Category,
  CategoryMode,
  DayClosure,
  PaymentMethod,
  PosState,
  Product,
  SaleRecord,
  ShopSettings,
  DesktopBackupFile,
  PosUser,
  ServiceMode,
  UserPermissions,
} from '../types';
import {
  formatCurrency,
  formatDateTime,
  formatStockKg,
  formatWeightGrams,
  paymentMethodLabel,
} from '../utils/format';
import { downloadAttendanceCsv, downloadAttendanceXlsx } from '../utils/attendanceExport';
import { getSaleTenderAmounts } from '../utils/salePayments';
import { inferServiceModeFromName, isServiceMode } from '../utils/serviceModes';
import { AppUpdateSection } from './AppUpdateSection';
import { CategoryEditorModal } from './CategoryEditorModal';
import { EditSaleModal } from './EditSaleModal';
import { ReceiptAndBrandingPanel } from './ReceiptAndBrandingPanel';
import { PeriodReportPrintData } from './ReceiptPrintView';
import { SalesTrendCharts } from './SalesTrendCharts';
import { ManualAttendanceControls } from './ManualAttendanceControls';

interface Props {
  state: PosState;
  currentUser: PosUser;
  permissions: UserPermissions;
  onAddEmployee: (input: { displayName: string; loginEnabled: boolean; username: string; password: string; permissions: UserPermissions }) => boolean;
  onUpdateEmployee: (id: string, updates: Partial<Pick<PosUser, 'displayName' | 'username' | 'password' | 'active' | 'permissions'>>) => boolean;
  onDeleteEmployee: (id: string) => boolean;
  onManualClockIn: (employeeId: string) => boolean;
  onManualClockOut: (attendanceId: string) => boolean;
  isAdminUnlocked: boolean;
  onVerifyAdmin: (username: string, password: string) => boolean;
  onLockAdmin: () => void;
  onAddCategory: (name: string, mode: CategoryMode) => Category;
  onUpdateCategory: (id: string, updates: Partial<Pick<Category, 'name' | 'mode' | 'order'>>) => void;
  onMoveCategoryOrder: (id: string, direction: 'up' | 'down') => void;
  onDeleteCategory: (id: string) => void;
  onAddProduct: (product: Omit<Product, 'id'>) => void;
  onUpdateProduct: (id: string, updates: Partial<Omit<Product, 'id'>>) => void;
  onMoveProductOrder: (id: string, direction: 'up' | 'down') => void;
  onDeleteProduct: (id: string) => void;
  onRestockCoffeeKg: (productId: string, deltaKg: number) => void;
  onSetCoffeeStockKg: (productId: string, exactKg: number) => void;
  onUpdateSale: (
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
  onVoidSale: (saleId: string, reason: string) => boolean;
  onUpdateSettings: (updates: Partial<ShopSettings>) => void;
  onExportBackup: () => string;
  onImportBackup: (json: string) => boolean;
  onResetAllData: () => void;
  onPrintSale: (sale: SaleRecord) => void;
  onPrintClosure: (closure: DayClosure) => void;
  onPrintPeriodReport: (report: PeriodReportPrintData) => void;
}

type AdminTab =
  | 'reports'
  | 'employee_reports'
  | 'attendance'
  | 'coffee_stock'
  | 'catalog'
  | 'receipt_branding'
  | 'history'
  | 'settings'
  | 'users';
type ReportPeriod = 'daily' | 'weekly' | 'semimonthly' | 'monthly' | 'all';
type SemiMonthMode = 'last15' | 'firstHalf' | 'secondHalf';

const serviceAreaOptions: { mode: ServiceMode; label: string }[] = [
  { mode: 'lounge', label: 'صالة' },
  { mode: 'takeaway', label: 'Take Away' },
  { mode: 'outdoor', label: 'خارجي' },
];

const blankEmployeePermissions = (): UserPermissions => ({
  canSell: false, canInventory: false, canExpenses: false, canCredit: false,
  canCloseShift: false, canViewReports: false, canViewCosts: false,
  canManagePrices: false, canManageSettings: false, canManageUsers: false,
  canVoidSales: false, canApplyDiscount: false, canViewAttendance: false,
  canManageAttendance: false,
});

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toLocalMonthStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export const AdminView: React.FC<Props> = ({
  state,
  currentUser,
  permissions,
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
  onManualClockIn,
  onManualClockOut,
  isAdminUnlocked,
  onVerifyAdmin,
  onLockAdmin,
  onAddCategory,
  onUpdateCategory,
  onMoveCategoryOrder,
  onDeleteCategory,
  onAddProduct,
  onUpdateProduct,
  onMoveProductOrder,
  onDeleteProduct,
  onRestockCoffeeKg,
  onSetCoffeeStockKg,
  onUpdateSale,
  onVoidSale,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onResetAllData,
  onPrintSale,
  onPrintClosure,
  onPrintPeriodReport,
}) => {
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [attendanceClockNow, setAttendanceClockNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setAttendanceClockNow(Date.now()), 30_000); return () => window.clearInterval(timer); }, []);
  const ownerUserIds = new Set(state.users.filter((user) => user.isOwner).map((user) => user.id));
  const employeeAttendance = state.attendance.filter((record) => !ownerUserIds.has(record.userId));
  const activeAttendance = employeeAttendance.filter((record) => !record.loggedOutAt).sort((a, b) => b.loggedInAt.localeCompare(a.loggedInAt));
  const attendanceDuration = (loggedInAt: string, endAt: number | string) => { const elapsed = Math.max(0, Number(endAt) - new Date(loggedInAt).getTime()); const minutes = Math.floor(elapsed / 60_000); return `${Math.floor(minutes / 60)} س ${minutes % 60} د`; };
  const attendanceReports = useMemo(() => {
    const now = attendanceClockNow;
    const today = new Date(now);
    const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 1) % 7), 0, 0, 0, 0).getTime();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1, 0, 0, 0, 0).getTime();
    const staffNames = new Map(state.users.filter((user) => !user.isOwner).map((user) => [user.id, user.displayName]));
    employeeAttendance.forEach((record) => { if (!staffNames.has(record.userId)) staffNames.set(record.userId, record.userName); });
    const summarize = (startMs: number) => {
      const byUser = new Map<string, { attendanceDays: Set<string>; workedMinutes: number; active: boolean }>();
      staffNames.forEach((_name, id) => byUser.set(id, { attendanceDays: new Set(), workedMinutes: 0, active: false }));
      employeeAttendance.forEach((record) => {
        const login = new Date(record.loggedInAt).getTime();
        const end = record.loggedOutAt ? new Date(record.loggedOutAt).getTime() : now;
        const rangeEnd = now;
        const clippedStart = Math.max(login, startMs);
        const clippedEnd = Math.min(end, rangeEnd);
        if (!Number.isFinite(login) || clippedEnd <= clippedStart) return;
        const summary = byUser.get(record.userId) ?? { attendanceDays: new Set<string>(), workedMinutes: 0, active: false };
        byUser.set(record.userId, summary);
        summary.workedMinutes += Math.floor((clippedEnd - clippedStart) / 60_000);
        summary.active ||= !record.loggedOutAt;
        let day = new Date(clippedStart);
        day.setHours(0, 0, 0, 0);
        const lastDay = new Date(clippedEnd - 1);
        lastDay.setHours(0, 0, 0, 0);
        while (day.getTime() <= lastDay.getTime()) {
          summary.attendanceDays.add(toLocalDateStr(day));
          day.setDate(day.getDate() + 1);
        }
      });
      return [...byUser.entries()].map(([id, summary]) => ({
        id,
        name: staffNames.get(id) ?? employeeAttendance.find((record) => record.userId === id)?.userName ?? 'موظف سابق',
        attendanceDays: summary.attendanceDays.size,
        workedMinutes: summary.workedMinutes,
        active: summary.active,
      }));
    };
    return {
      week: { start: weekStart, end: weekStart + 7 * 24 * 60 * 60 * 1000 - 1, employees: summarize(weekStart) },
      month: { start: monthStart, end: now, employees: summarize(monthStart) },
    };
  }, [attendanceClockNow, employeeAttendance, state.users]);
  const formatAttendanceMinutes = (minutes: number) => `${Math.floor(minutes / 60)} س ${minutes % 60} د`;

  const [adminTab, setAdminTab] = useState<AdminTab>(permissions.canViewReports ? 'reports' : permissions.canManageUsers ? 'users' : permissions.canInventory ? 'coffee_stock' : permissions.canManagePrices ? 'catalog' : (permissions.canViewAttendance || permissions.canManageAttendance) ? 'attendance' : permissions.canVoidSales ? 'history' : 'settings');
  const [employeeSelectedId, setEmployeeSelectedId] = useState('all');
  const [employeeReportFrom, setEmployeeReportFrom] = useState(() => `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`);
  const [employeeReportTo, setEmployeeReportTo] = useState(() => toLocalDateStr(new Date()));
  const [employeeName, setEmployeeName] = useState('');
  const [employeeLoginEnabled, setEmployeeLoginEnabled] = useState(true);
  const [employeeUsername, setEmployeeUsername] = useState('');
  const [employeePassword, setEmployeePassword] = useState('');
  const [employeePermissions, setEmployeePermissions] = useState<UserPermissions>(blankEmployeePermissions);
  const permissionFields: { key: keyof UserPermissions; label: string }[] = [
    { key: 'canSell', label: 'البيع والكاشير' }, { key: 'canInventory', label: 'المخزون' },
    { key: 'canExpenses', label: 'المصروفات' }, { key: 'canCredit', label: 'دفتر الآجل' },
    { key: 'canCloseShift', label: 'تقفيل الوردية' }, { key: 'canViewReports', label: 'التقارير' },
    { key: 'canViewCosts', label: 'عرض التكلفة والربح' }, { key: 'canManagePrices', label: 'إدارة الأسعار' },
    { key: 'canManageSettings', label: 'الإعدادات والنسخ الاحتياطي' }, { key: 'canManageUsers', label: 'إدارة الموظفين' },
    { key: 'canVoidSales', label: 'إلغاء الفواتير' }, { key: 'canApplyDiscount', label: 'خصم حتى الحد المحدد' }, { key: 'canViewAttendance', label: 'عرض سجل الحضور' }, { key: 'canManageAttendance', label: 'تسجيل حضور وانصراف الموظفين' },
  ];

  const [period, setPeriod] = useState<ReportPeriod>('daily');
  const [selectedDayStr, setSelectedDayStr] = useState<string>(() => toLocalDateStr(new Date()));
  const [semiMode, setSemiMode] = useState<SemiMonthMode>('last15');
  const [selectedMonthStr, setSelectedMonthStr] = useState<string>(() =>
    toLocalMonthStr(new Date())
  );

  // Catalog drafts (inline price, cost, min stock)
  const [newCatName, setNewCatName] = useState('');
  const [newCatMode, setNewCatMode] = useState<CategoryMode>('drink');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [quickPrices, setQuickPrices] = useState<Record<string, string>>({});
  const [quickCosts, setQuickCosts] = useState<Record<string, string>>({});
  const [quickMinStocks, setQuickMinStocks] = useState<Record<string, string>>({});

  // Coffee stock management drafts
  const [coffeeCostDrafts, setCoffeeCostDrafts] = useState<Record<string, string>>({});
  const [coffeePriceDrafts, setCoffeePriceDrafts] = useState<Record<string, string>>({});
  const [coffeeStockDrafts, setCoffeeStockDrafts] = useState<Record<string, string>>({});
  const [coffeeMinDrafts, setCoffeeMinDrafts] = useState<Record<string, string>>({});
  const [coffeeDeltaInputs, setCoffeeDeltaInputs] = useState<Record<string, string>>({});

  // Quick add coffee bean form
  const weightCategories = useMemo(
    () =>
      state.categories
        .filter((c) => c.mode === 'weight')
        .sort((a, b) => a.order - b.order),
    [state.categories]
  );
  const [newCoffeeCatId, setNewCoffeeCatId] = useState<string>('');
  const [newCoffeeName, setNewCoffeeName] = useState('');
  const [newCoffeeCost, setNewCoffeeCost] = useState('');
  const [newCoffeePrice, setNewCoffeePrice] = useState('');
  const [newCoffeeKg, setNewCoffeeKg] = useState('10');
  const [newCoffeeMinKg, setNewCoffeeMinKg] = useState('3');

  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [historySubTab, setHistorySubTab] = useState<'sales' | 'closures'>('sales');
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [voidingSaleId, setVoidingSaleId] = useState<string | null>(null);
  const [voidReasonDraft, setVoidReasonDraft] = useState('');

  const [shopName, setShopName] = useState(state.settings.shopName);
  const [shopSubtitle, setShopSubtitle] = useState(state.settings.shopSubtitle);
  const [phone, setPhone] = useState(state.settings.phone);
  const [receiptFooter, setReceiptFooter] = useState(state.settings.receiptFooter);
  const [whatsappReportPhone, setWhatsappReportPhone] = useState(state.settings.whatsappReportPhone);
  const [whatsappReportTemplate, setWhatsappReportTemplate] = useState(state.settings.whatsappReportTemplate);
  const [minPlasticCupsStr, setMinPlasticCupsStr] = useState(String(state.settings.minPlasticCups));
  const [discountLimitStr, setDiscountLimitStr] = useState(String(state.settings.cashierDiscountMaxPercent ?? 5));
  const [newAdminUser, setNewAdminUser] = useState(state.settings.adminUsername);
  const [newAdminPass, setNewAdminPass] = useState('');
  const [confirmAdminPass, setConfirmAdminPass] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ text: string; isError?: boolean } | null>(
    null
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [automaticBackups, setAutomaticBackups] = useState<DesktopBackupFile[]>([]);
  const [selectedAutomaticBackup, setSelectedAutomaticBackup] = useState('');
  const [automaticBackupBusy, setAutomaticBackupBusy] = useState(false);

  useEffect(() => {
    const bridge = window.bunnDesktop;
    if (!isAdminUnlocked || !bridge?.listAutomaticBackups) return;
    let active = true;
    bridge.listAutomaticBackups().then((files) => {
      if (!active) return;
      setAutomaticBackups(files);
      setSelectedAutomaticBackup((current) => current || files[0]?.fileName || '');
    });
    return () => { active = false; };
  }, [isAdminUnlocked]);

  const flash = (text: string, isError = false) => {
    setStatusMessage({ text, isError });
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const editEmployee = (employee: PosUser) => {
    const name = window.prompt('اسم الموظف', employee.displayName);
    if (name === null) return;
    if (employee.loginEnabled === false) {
      const ok = onUpdateEmployee(employee.id, { displayName: name });
      flash(ok ? 'تم تحديث اسم الموظف' : 'تعذر تحديث الاسم', !ok);
      return;
    }
    const username = window.prompt('اسم المستخدم', employee.username);
    if (username === null) return;
    const password = window.prompt('كلمة مرور جديدة (اتركها فارغة للإبقاء على الحالية)', '');
    if (password === null) return;
    const ok = onUpdateEmployee(employee.id, { displayName: name, username, ...(password ? { password } : {}) });
    flash(ok ? 'تم تحديث بيانات الموظف' : 'تعذر التحديث؛ تحقق من اسم المستخدم وكلمة المرور', !ok);
  };

  const exportAttendance = (format: 'csv' | 'xlsx') => {
    const headers = ['الموظف', 'تسجيل الدخول', 'تسجيل الخروج', 'الحالة', 'مدة العمل (ساعات)', 'مدة العمل (ساعات ودقائق)', 'رقم الوردية', 'بدأها', 'أغلقها'];
    const rows = employeeAttendance
      .slice()
      .sort((a, b) => a.loggedInAt.localeCompare(b.loggedInAt))
      .map((record) => {
        const endAt = record.loggedOutAt ? new Date(record.loggedOutAt).getTime() : attendanceClockNow;
        const minutes = Math.floor(Math.max(0, endAt - new Date(record.loggedInAt).getTime()) / 60_000);
        return [
          record.userName,
          formatDateTime(record.loggedInAt),
          record.loggedOutAt ? formatDateTime(record.loggedOutAt) : '',
          record.loggedOutAt ? 'انصرف' : 'حاضر الآن',
          Number((minutes / 60).toFixed(2)),
          `${Math.floor(minutes / 60)} س ${minutes % 60} د`,
          record.shiftId,
          record.startedByName,
          record.closedByName || '',
        ];
      });
    const filename = `attendance-${toLocalDateStr(new Date())}.${format === 'csv' ? 'csv' : 'xlsx'}`;
    if (format === 'csv') downloadAttendanceCsv(filename, headers, rows);
    else downloadAttendanceXlsx(filename, headers, rows);
  };

  const confirmVoidSale = () => {
    const reason = voidReasonDraft.trim();
    if (!reason) {
      flash('اكتب سبب إلغاء الفاتورة أولًا', true);
      return;
    }
    if (!voidingSaleId) return;
    const sale = state.sales.find((record) => record.id === voidingSaleId);
    if (!sale) {
      flash('تعذر العثور على الفاتورة', true);
      setVoidingSaleId(null);
      return;
    }
    if (onVoidSale(sale.id, reason)) {
      flash(`تم إلغاء الفاتورة #${sale.receiptNo} وردّ البضاعة للمخزن`);
      setVoidingSaleId(null);
      setVoidReasonDraft('');
    } else {
      flash('تعذر إلغاء الفاتورة: تحقق من الصلاحية أو حالة الفاتورة', true);
    }
  };

  const dateRange = useMemo(() => {
    const now = new Date();
    let start: Date;
    let end: Date;
    let title = '';
    let rangeLabel = '';

    if (period === 'daily') {
      const [y, m, d] = selectedDayStr.split('-').map(Number);
      start = new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
      end = new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);
      title = 'تقرير الحسابات اليومية';
      rangeLabel = selectedDayStr;
    } else if (period === 'weekly') {
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
      title = 'تقرير الحسابات الأسبوعية (آخر 7 أيام)';
      rangeLabel = `${toLocalDateStr(start)} إلى ${toLocalDateStr(end)}`;
    } else if (period === 'semimonthly') {
      if (semiMode === 'firstHalf') {
        start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        end = new Date(now.getFullYear(), now.getMonth(), 15, 23, 59, 59, 999);
        title = 'تقرير النصف الأول من الشهر (1 – 15)';
      } else if (semiMode === 'secondHalf') {
        start = new Date(now.getFullYear(), now.getMonth(), 16, 0, 0, 0, 0);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
        title = 'تقرير النصف الثاني من الشهر (16 – آخر الشهر)';
      } else {
        end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14, 0, 0, 0, 0);
        title = 'تقرير الحسابات النصف شهرية (آخر 15 يوم)';
      }
      rangeLabel = `${toLocalDateStr(start)} إلى ${toLocalDateStr(end)}`;
    } else if (period === 'monthly') {
      const [y, m] = selectedMonthStr.split('-').map(Number);
      start = new Date(y, (m || 1) - 1, 1, 0, 0, 0, 0);
      end = new Date(y, m || 1, 0, 23, 59, 59, 999);
      title = 'تقرير الحسابات الشهرية';
      rangeLabel = `${toLocalDateStr(start)} إلى ${toLocalDateStr(end)}`;
    } else {
      start = new Date(2000, 0, 1);
      end = new Date(2100, 0, 1);
      title = 'التقرير المالي الشامل (كل الفترات)';
      rangeLabel = 'منذ بداية التشغيل';
    }

    return { startMs: start.getTime(), endMs: end.getTime(), title, rangeLabel };
  }, [period, selectedDayStr, semiMode, selectedMonthStr]);

  const employeeReport = useMemo(() => {
    const startMs = new Date(`${employeeReportFrom}T00:00:00`).getTime();
    const endMs = new Date(`${employeeReportTo}T23:59:59.999`).getTime();
    const inRange = (iso: string) => {
      const ms = new Date(iso).getTime();
      return Number.isFinite(ms) && ms >= startMs && ms <= endMs;
    };
    const attributedTo = (record: { createdById?: string; createdBy?: string }, user: PosUser) =>
      record.createdById ? record.createdById === user.id : record.createdBy === user.displayName;
    const rows = state.users.map((user) => {
      const sales = state.sales.filter((sale) => inRange(sale.timestamp) && attributedTo(sale, user));
      const completedSales = sales.filter((sale) => !sale.voided);
      const paymentTotals = { cash: 0, vodafone: 0, instapay: 0, credit: 0, collectionsCash: 0, collectionsWallet: 0 };
      completedSales.forEach((sale) => { const tender = getSaleTenderAmounts(sale); paymentTotals.cash += tender.cash; paymentTotals.vodafone += tender.vodafone; paymentTotals.instapay += tender.instapay; if (sale.paymentMethod === 'credit') paymentTotals.credit += Math.max(0, sale.total - sale.paidNow); });
      const expenses = state.expenses.filter((expense) => inRange(expense.timestamp) && attributedTo(expense, user));
      const transactions = state.creditTransactions.filter((tx) => inRange(tx.timestamp) && attributedTo(tx, user));
      transactions.filter((tx) => tx.type === 'payment').forEach((tx) => { if (tx.paymentMethod === 'cash') paymentTotals.collectionsCash += tx.amount; else paymentTotals.collectionsWallet += tx.amount; });
      const closures = state.closures.filter((closure) => inRange(closure.closedAt) && attributedTo(closure, user));
      const drawerCloseouts = (state.cashDrawerCloseouts || []).filter((record) => inRange(record.closedAt) && (record.closedById ? record.closedById === user.id : record.closedByName === user.displayName));
      const drawerShortage = drawerCloseouts.filter((record) => record.difference < 0).reduce((sum, record) => sum + Math.abs(record.difference), 0);
      const drawerSurplus = drawerCloseouts.filter((record) => record.difference > 0).reduce((sum, record) => sum + record.difference, 0);
      const workedMinutes = state.attendance.filter((record) => record.userId === user.id).reduce((sum, record) => {
        const start = Math.max(new Date(record.loggedInAt).getTime(), startMs);
        const end = Math.min(record.loggedOutAt ? new Date(record.loggedOutAt).getTime() : attendanceClockNow, endMs, attendanceClockNow);
        return Number.isFinite(start) && Number.isFinite(end) && end > start ? sum + Math.floor((end - start) / 60_000) : sum;
      }, 0);
      const shifts = new Set<string>();
      [...sales, ...expenses, ...transactions, ...closures, ...drawerCloseouts].forEach((record) => shifts.add(record.shiftId));
      const totalSales = completedSales.reduce((sum, sale) => sum + sale.total, 0);
      const totalCost = completedSales.reduce((sum, sale) => sum + sale.totalCost, 0);
      const totalExpenses = expenses.reduce((sum, expense) => sum + expense.amount, 0);
      const items = new Map<string, { quantity: number; isWeight: boolean }>();
      completedSales.forEach((sale) => sale.items.forEach((item) => { const prior = items.get(item.name) || { quantity: 0, isWeight: item.mode === 'weight' }; items.set(item.name, { quantity: prior.quantity + (item.mode === 'weight' ? (item.weightGrams || 0) * item.qty : item.qty), isWeight: prior.isWeight }); }));
      const bestSeller = [...items.entries()].sort((a, b) => b[1].quantity - a[1].quantity)[0];
      return { user, sales, completedSales, expenses, transactions, closures, drawerCloseouts, drawerShortage, drawerSurplus, workedMinutes, shifts: [...shifts], paymentTotals, totalSales, totalCost, totalExpenses, averageTicket: completedSales.length ? totalSales / completedSales.length : 0, voidCount: sales.filter((sale) => sale.voided).length, bestSeller: bestSeller ? `${bestSeller[0]} (${bestSeller[1].quantity}${bestSeller[1].isWeight ? ' جم' : ' قطعة'})` : '—' };
    });
    const isAssigned = (record: { createdById?: string; createdBy?: string }) => state.users.some((user) => attributedTo(record, user));
    const unassignedSales = state.sales.filter((sale) => inRange(sale.timestamp) && !isAssigned(sale));
    const shiftMap = new Map<string, { shiftId: string; sales: number; saleCount: number; voidCount: number; expenses: number; totalCost: number; closures: number; lastActivity: string }>();
    const getShift = (shiftId: string, timestamp: string) => {
      const row = shiftMap.get(shiftId) || { shiftId, sales: 0, saleCount: 0, voidCount: 0, expenses: 0, totalCost: 0, closures: 0, lastActivity: timestamp };
      if (timestamp > row.lastActivity) row.lastActivity = timestamp;
      shiftMap.set(shiftId, row);
      return row;
    };
    if (employeeSelectedId !== 'all') {
      const selected = state.users.find((user) => user.id === employeeSelectedId);
      if (selected) {
        state.sales.filter((sale) => inRange(sale.timestamp) && attributedTo(sale, selected)).forEach((sale) => { const row = getShift(sale.shiftId, sale.timestamp); if (sale.voided) row.voidCount++; else { row.sales += sale.total; row.totalCost += sale.totalCost; row.saleCount++; } });
        state.expenses.filter((expense) => inRange(expense.timestamp) && attributedTo(expense, selected)).forEach((expense) => { getShift(expense.shiftId, expense.timestamp).expenses += expense.amount; });
        state.closures.filter((closure) => inRange(closure.closedAt) && attributedTo(closure, selected)).forEach((closure) => { getShift(closure.shiftId, closure.closedAt).closures++; });
        state.creditTransactions.filter((tx) => inRange(tx.timestamp) && attributedTo(tx, selected)).forEach((tx) => { getShift(tx.shiftId, tx.timestamp); });
        (state.cashDrawerCloseouts || []).filter((record) => inRange(record.closedAt) && (record.closedById ? record.closedById === selected.id : record.closedByName === selected.displayName)).forEach((record) => { getShift(record.shiftId, record.closedAt); });
        state.attendance.filter((record) => record.userId === selected.id).forEach((record) => {
          const start = Math.max(new Date(record.loggedInAt).getTime(), startMs);
          const end = Math.min(record.loggedOutAt ? new Date(record.loggedOutAt).getTime() : attendanceClockNow, endMs, attendanceClockNow);
          if (Number.isFinite(start) && Number.isFinite(end) && end > start) getShift(record.shiftId, record.loggedOutAt || record.loggedInAt);
        });
      }
    }
    return { rows, unassignedSales, shiftRows: [...shiftMap.values()].sort((a, b) => b.lastActivity.localeCompare(a.lastActivity)), startMs, endMs };
  }, [state.users, state.sales, state.expenses, state.creditTransactions, state.closures, state.cashDrawerCloseouts, state.attendance, employeeReportFrom, employeeReportTo, employeeSelectedId, attendanceClockNow]);

  const analytics = useMemo(() => {
    const inRange = (iso: string) => {
      const ms = new Date(iso).getTime();
      return ms >= dateRange.startMs && ms <= dateRange.endMs;
    };

    const periodSales = state.sales.filter((s) => !s.voided && inRange(s.timestamp));
    const periodVoidedCount = state.sales.filter((s) => s.voided && inRange(s.timestamp)).length;
    const periodExpenses = state.expenses.filter((e) => inRange(e.timestamp));
    const periodCreditPayments = state.creditTransactions.filter(
      (t) => t.type === 'payment' && inRange(t.timestamp)
    );
    const periodClosures = state.closures.filter((c) => inRange(c.closedAt));

    const serviceAreaStats = new Map<ServiceMode, { revenue: number; receiptIds: Set<string> }>(
      serviceAreaOptions.map(({ mode }) => [mode, { revenue: 0, receiptIds: new Set<string>() }])
    );
    let unassignedServiceRevenue = 0;
    let unassignedServiceReceipts = 0;
    for (const sale of periodSales) {
      if (isServiceMode(sale.serviceMode)) {
        const stats = serviceAreaStats.get(sale.serviceMode)!;
        stats.revenue += sale.total;
        stats.receiptIds.add(sale.id);
        continue;
      }

      const lineSubtotal = sale.items.reduce((sum, item) => sum + Math.max(0, item.lineTotal), 0);
      const netRevenueFactor = lineSubtotal > 0 ? sale.total / lineSubtotal : 0;
      let assignedRevenue = 0;
      for (const item of sale.items) {
        const itemServiceMode = isServiceMode(item.serviceMode)
          ? item.serviceMode
          : item.mode === 'drink'
            ? inferServiceModeFromName(item.name)
            : undefined;
        if (!itemServiceMode) continue;
        const revenue = item.lineTotal * netRevenueFactor;
        const stats = serviceAreaStats.get(itemServiceMode)!;
        stats.revenue += revenue;
        stats.receiptIds.add(sale.id);
        assignedRevenue += revenue;
      }
      const unassignedRevenue = Math.max(0, sale.total - assignedRevenue);
      if (unassignedRevenue > 0.005) {
        unassignedServiceRevenue += unassignedRevenue;
        unassignedServiceReceipts += 1;
      }
    }
    const serviceAreaTotal = [...serviceAreaStats.values()].reduce((sum, row) => sum + row.revenue, 0);
    const serviceAreaRows = serviceAreaOptions.map((area) => {
      const stats = serviceAreaStats.get(area.mode)!;
      return {
        ...area,
        revenue: stats.revenue,
        receiptCount: stats.receiptIds.size,
        sharePct: serviceAreaTotal > 0 ? (stats.revenue / serviceAreaTotal) * 100 : 0,
      };
    });

    let totalSales = 0;
    let totalCost = 0;
    let cashSales = 0;
    let vodafoneSales = 0;
    let instapaySales = 0;
    let creditNew = 0;
    let creditDownCash = 0;
    let creditDownWallet = 0;

    const catStats = new Map<
      string,
      { name: string; mode: CategoryMode; revenue: number; cost: number; grams: number; units: number }
    >();
    const prodStats = new Map<
      string,
      { name: string; mode: CategoryMode; revenue: number; profit: number; grams: number; units: number }
    >();

    const catLookup = new Map<string, Category>();
    state.categories.forEach((c) => catLookup.set(c.id, c));

    for (const sale of periodSales) {
      totalSales += sale.total;
      totalCost += sale.totalCost;

      const tender = getSaleTenderAmounts(sale);
      cashSales += tender.cash;
      vodafoneSales += tender.vodafone;
      instapaySales += tender.instapay;
      if (sale.paymentMethod === 'credit') {
        creditNew += sale.creditRemaining;
        creditDownCash += tender.cash;
        creditDownWallet += tender.vodafone + tender.instapay;
      }

      for (const item of sale.items) {
        const cat = catLookup.get(item.categoryId);
        const catKey = item.categoryId;
        const prevCat = catStats.get(catKey) || {
          name: cat?.name || 'أخرى',
          mode: item.mode,
          revenue: 0,
          cost: 0,
          grams: 0,
          units: 0,
        };
        prevCat.revenue += item.lineTotal;
        prevCat.cost += item.costTotal;
        if (item.mode === 'weight' && item.weightGrams) {
          prevCat.grams += item.weightGrams * item.qty;
        } else {
          prevCat.units += item.qty;
        }
        catStats.set(catKey, prevCat);

        const prevProd = prodStats.get(item.productId) || {
          name: item.name,
          mode: item.mode,
          revenue: 0,
          profit: 0,
          grams: 0,
          units: 0,
        };
        prevProd.revenue += item.lineTotal;
        prevProd.profit += item.lineTotal - item.costTotal;
        if (item.mode === 'weight' && item.weightGrams) {
          prevProd.grams += item.weightGrams * item.qty;
        } else {
          prevProd.units += item.qty;
        }
        prodStats.set(item.productId, prevProd);
      }
    }

    let creditCollectionsCash = 0;
    let creditCollectionsWallet = 0;
    for (const p of periodCreditPayments) {
      if (p.paymentMethod === 'vodafone' || p.paymentMethod === 'instapay') {
        creditCollectionsWallet += p.amount;
      } else {
        creditCollectionsCash += p.amount;
      }
    }

    const totalExpenses = periodExpenses.reduce((sum, e) => sum + e.amount, 0);
    const expenseByCatMap = new Map<string, number>();
    for (const e of periodExpenses) {
      expenseByCatMap.set(e.category, (expenseByCatMap.get(e.category) || 0) + e.amount);
    }
    const expenseRows = Array.from(expenseByCatMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    const grossProfit = totalSales - totalCost;
    const netProfit = grossProfit - totalExpenses;
    const grossMarginPct = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;
    const netMarginPct = totalSales > 0 ? (netProfit / totalSales) * 100 : 0;
    const avgTicket = periodSales.length > 0 ? totalSales / periodSales.length : 0;
    const netCashFlow = cashSales + creditDownCash + creditCollectionsCash - totalExpenses;
    const totalWalletsInflow =
      vodafoneSales + instapaySales + creditDownWallet + creditCollectionsWallet;
    const totalDrawerVariance = periodClosures.reduce((sum, c) => sum + c.drawerDiff, 0);

    const categoryRows = Array.from(catStats.values())
      .map((c) => ({
        name: c.name,
        revenue: c.revenue,
        cost: c.cost,
        profit: c.revenue - c.cost,
        sharePct: totalSales > 0 ? (c.revenue / totalSales) * 100 : 0,
        qtyLabel: c.mode === 'weight' ? formatWeightGrams(c.grams) : `${c.units} قطعة / كوب`,
      }))
      .sort((a, b) => b.revenue - a.revenue);

    const topProducts = Array.from(prodStats.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);

    let coffeeStockCostValue = 0;
    let coffeeStockSaleValue = 0;
    let coffeeTotalKg = 0;
    let fridgeStockCostValue = 0;
    let fridgeStockSaleValue = 0;
    let fridgeTotalUnits = 0;

    for (const p of state.products) {
      const cat = catLookup.get(p.categoryId);
      if (cat?.mode === 'weight') {
        const kg = p.stockKg || 0;
        coffeeTotalKg += kg;
        coffeeStockCostValue += kg * p.costPrice;
        coffeeStockSaleValue += kg * p.price;
      } else if (cat?.mode === 'fridge' && !p.isIceCup) {
        const units = p.stockUnits || 0;
        fridgeTotalUnits += units;
        fridgeStockCostValue += units * p.costPrice;
        fridgeStockSaleValue += units * p.price;
      }
    }

    const totalReceivables = state.customers.reduce((sum, c) => sum + c.balance, 0);

    return {
      salesCount: periodSales.length,
      voidedCount: periodVoidedCount,
      expensesCount: periodExpenses.length,
      closuresCount: periodClosures.length,
      totalSales,
      totalCost,
      grossProfit,
      totalExpenses,
      netProfit,
      grossMarginPct,
      netMarginPct,
      avgTicket,
      serviceAreaRows,
      serviceAreaTotal,
      unassignedServiceRevenue,
      unassignedServiceReceipts,
      cashSales,
      vodafoneSales,
      instapaySales,
      creditNew,
      creditDownCash,
      creditDownWallet,
      creditCollectionsCash,
      creditCollectionsWallet,
      netCashFlow,
      totalWalletsInflow,
      totalDrawerVariance,
      categoryRows,
      expenseRows,
      topProducts,
      coffeeTotalKg,
      coffeeStockCostValue,
      coffeeStockSaleValue,
      fridgeTotalUnits,
      fridgeStockCostValue,
      fridgeStockSaleValue,
      totalInventoryCost: coffeeStockCostValue + fridgeStockCostValue,
      totalInventorySale: coffeeStockSaleValue + fridgeStockSaleValue,
      totalReceivables,
    };
  }, [state, dateRange]);

  const coffeeProducts = useMemo(() => {
    const weightCatOrder = new Map<string, number>();
    weightCategories.forEach((c) => weightCatOrder.set(c.id, c.order));
    return state.products
      .filter((p) => weightCatOrder.has(p.categoryId))
      .sort((a, b) => {
        const catDiff = (weightCatOrder.get(a.categoryId) ?? 999) - (weightCatOrder.get(b.categoryId) ?? 999);
        if (catDiff !== 0) return catDiff;
        return (a.order ?? 999) - (b.order ?? 999);
      });
  }, [state.products, weightCategories]);

  const lowCoffeeCount = useMemo(
    () => coffeeProducts.filter((p) => (p.stockKg ?? 0) <= (p.minStockKg ?? 3)).length,
    [coffeeProducts]
  );

  const filteredSalesHistory = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    if (!q) return state.sales;
    return state.sales.filter(
      (s) =>
        String(s.receiptNo).includes(q) ||
        (s.customerName && s.customerName.toLowerCase().includes(q)) ||
        s.items.some((i) => i.name.toLowerCase().includes(q))
    );
  }, [state.sales, invoiceSearch]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (onVerifyAdmin(loginUser, loginPass)) {
      setLoginError('');
      setLoginUser('');
      setLoginPass('');
    } else {
      setLoginError('اسم المستخدم أو كلمة المرور غير صحيحة');
    }
  };

  if (!isAdminUnlocked) {
    return (
      <div className="max-w-md mx-auto mt-10 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
          <div className="w-10 h-10 rounded-lg bg-stone-900 dark:bg-amber-600 text-amber-400 dark:text-stone-950 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">دخول قسم الإدارة</h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              الحسابات اليومية والأسبوعية والشهرية والتحكم الكامل في الأسعار والفئات
            </p>
          </div>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
              اسم المستخدم
            </label>
            <input
              type="text"
              value={loginUser}
              onChange={(e) => setLoginUser(e.target.value)}
              placeholder="اكتب اسم المستخدم"
              className="w-full h-11 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3.5 text-sm focus:border-amber-600 focus:outline-none"
              autoFocus
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
              كلمة المرور
            </label>
            <input
              type="password"
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
              placeholder="اكتب كلمة المرور"
              className="w-full h-11 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3.5 text-sm focus:border-amber-600 focus:outline-none"
              required
            />
          </div>

          {loginError && <p className="text-xs font-semibold text-red-600 dark:text-red-400">{loginError}</p>}

          <button
            type="submit"
            className="w-full h-11 rounded-lg bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-sm font-bold transition-colors cursor-pointer"
          >
            دخول الإدارة
          </button>
        </form>

        {!state.settings.adminConfigured && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <strong>الدخول لأول مرة:</strong> اسم المستخدم الافتراضي{' '}
            <code className="font-num font-bold">admin</code> وكلمة المرور{' '}
            <code className="font-num font-bold">1234</code>. بعد الدخول يمكنك تغييرهما فوراً إلى
            بياناتك الخاصة من تبويب «الأمان وإعدادات المحل».
          </div>
        )}
      </div>
    );
  }

  const editingCategory = state.categories.find((c) => c.id === editingCategoryId) || null;

  const handleSaveCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminUser.trim() || !newAdminPass) {
      flash('يرجى إدخال اسم المستخدم وكلمة المرور الجديدة', true);
      return;
    }
    if (newAdminPass !== confirmAdminPass) {
      flash('كلمتا المرور غير متطابقتين', true);
      return;
    }
    onUpdateSettings({
      adminUsername: newAdminUser.trim(),
      adminPassword: newAdminPass,
      adminConfigured: true,
    });
    setNewAdminPass('');
    setConfirmAdminPass('');
    flash('تم تحديث اسم المستخدم وكلمة مرور الإدارة بنجاح');
  };

  const handleSaveShopInfo = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMinCups = Math.max(0, Math.round(Number(minPlasticCupsStr) || 0));
    onUpdateSettings({
      shopName: shopName.trim() || state.settings.shopName,
      shopSubtitle: shopSubtitle.trim(),
      phone: phone.trim(),
      receiptFooter: receiptFooter.trim(),
      whatsappReportPhone: whatsappReportPhone.trim(),
      whatsappReportTemplate: whatsappReportTemplate.trim(),
      minPlasticCups: parsedMinCups,
      cashierDiscountMaxPercent: Math.min(100, Math.max(0, Number(discountLimitStr) || 0)),
    });
    flash('تم حفظ بيانات المحل وتنسيق الفاتورة وإعدادات التنبيه');
  };

  const handleDownloadBackup = () => {
    const json = onExportBackup();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bunn-esketto-backup-${toLocalDateStr(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('تم تنزيل ملف النسخة الاحتياطية على جهازك');
  };

  const refreshAutomaticBackups = async () => {
    const bridge = window.bunnDesktop;
    if (!bridge?.listAutomaticBackups) return;
    const files = await bridge.listAutomaticBackups();
    setAutomaticBackups(files);
    setSelectedAutomaticBackup((current) => files.some((file) => file.fileName === current) ? current : (files[0]?.fileName || ''));
  };

  const handleCreateAutomaticBackup = async () => {
    const bridge = window.bunnDesktop;
    if (!bridge?.saveAutomaticBackup) return;
    setAutomaticBackupBusy(true);
    try {
      const result = await bridge.saveAutomaticBackup(onExportBackup());
      if (!result.ok) {
        flash('تعذر إنشاء النسخة التلقائية: ' + (result.error || 'خطأ غير معروف'), true);
        return;
      }
      await refreshAutomaticBackups();
      flash('تم حفظ نسخة احتياطية محلية الآن بنجاح');
    } catch {
      flash('تعذر الوصول إلى مجلد النسخ الاحتياطية', true);
    } finally {
      setAutomaticBackupBusy(false);
    }
  };

  const handleRestoreAutomaticBackup = async () => {
    const bridge = window.bunnDesktop;
    if (!bridge?.readAutomaticBackup || !selectedAutomaticBackup) return;
    if (!window.confirm(`سيتم استبدال بيانات البرنامج بالنسخة المحفوظة بتاريخ ${selectedAutomaticBackup.replace(/^auto-/, '').replace(/\.json$/, '')}. هل تريد المتابعة؟`)) return;
    setAutomaticBackupBusy(true);
    try {
      const result = await bridge.readAutomaticBackup(selectedAutomaticBackup);
      if (!result.ok || !result.content || !onImportBackup(result.content)) {
        flash('تعذرت استعادة النسخة المحددة؛ قد يكون الملف غير صالح', true);
        return;
      }
      await refreshAutomaticBackups();
      flash('تمت استعادة النسخة الاحتياطية بنجاح');
    } catch {
      flash('تعذر قراءة النسخة الاحتياطية المحددة', true);
    } finally {
      setAutomaticBackupBusy(false);
    }
  };

  const handleOpenAutomaticBackupFolder = async () => {
    const bridge = window.bunnDesktop;
    if (!bridge?.openAutomaticBackupFolder) return;
    const result = await bridge.openAutomaticBackupFolder();
    if (!result.ok) flash('تعذر فتح مجلد النسخ الاحتياطية', true);
  };

  const handleUploadBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportBackup(String(reader.result || ''));
      if (ok) flash('تمت استعادة النسخة الاحتياطية بنجاح');
      else flash('ملف النسخة الاحتياطية غير صالح', true);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {permissions.canViewAttendance && <section className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/20 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-bold text-emerald-900 dark:text-emerald-200">الحضور المباشر</h2><p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">الموظفون الذين سجّلوا الدخول ولم يسجلوا الخروج بعد · تتحدث مدة العمل كل 30 ثانية</p></div><span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">{activeAttendance.length} حاضر الآن</span></div>{activeAttendance.length === 0 ? <p className="mt-3 text-sm text-stone-600 dark:text-stone-300">لا يوجد موظفون على رأس العمل حاليًا.</p> : <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">{activeAttendance.map((record) => <div key={record.id} className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-stone-900 p-3"><div className="flex items-center justify-between gap-2"><strong>{record.userName}</strong><span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">حاضر</span></div><div className="mt-1 text-xs text-stone-500 dark:text-stone-400">دخول {formatDateTime(record.loggedInAt)}</div><div className="mt-1 text-sm font-bold font-num">مدة العمل: {attendanceDuration(record.loggedInAt, attendanceClockNow)}</div></div>)}</div>}</section>}
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'reports', label: 'الحسابات والتقارير' },
              { id: 'employee_reports', label: 'أداء الموظفين' },
              { id: 'attendance', label: 'الحضور والورديات' },
              { id: 'coffee_stock', label: 'مخزن البن (الأسعار والكميات)' },
              { id: 'catalog', label: 'إدارة الفئات والأسعار والترتيب' },
              { id: 'receipt_branding', label: 'تخصيص الفاتورة واللوجو' },
              { id: 'history', label: 'سجل الفواتير والتقفيلات' },
              { id: 'settings', label: 'الأمان والتحديث والإعدادات' },
              { id: 'users', label: 'الموظفون والصلاحيات' },
            ] as { id: AdminTab; label: string }[]
          ).filter((t) => {
            if (t.id === 'reports' || t.id === 'employee_reports') return permissions.canViewReports;
            if (t.id === 'history') return permissions.canViewReports || permissions.canVoidSales;
            if (t.id === 'attendance') return permissions.canViewAttendance || permissions.canManageAttendance;
            if (t.id === 'coffee_stock') return (permissions.canInventory || permissions.canManagePrices) && permissions.canViewCosts;
            if (t.id === 'catalog') return permissions.canManagePrices && permissions.canViewCosts;
            if (t.id === 'receipt_branding' || t.id === 'settings') return permissions.canManageSettings;
            if (t.id === 'users') return permissions.canManageUsers;
            return false;
          }).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAdminTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                adminTab === t.id
                  ? 'bg-stone-900 dark:bg-amber-600 text-white dark:text-stone-950'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              <span>{t.label}</span>
              {t.id === 'coffee_stock' && lowCoffeeCount > 0 && (
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    adminTab === 'coffee_stock'
                      ? 'text-red-300 dark:text-red-950'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                />
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onLockAdmin}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-bold hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer whitespace-nowrap"
        >
          <Unlock className="w-3.5 h-3.5" />
          <span>قفل الإدارة الآن</span>
        </button>
      </div>

      {statusMessage && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold ${
            statusMessage.isError
              ? 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
              : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage.text}</span>
        </div>
      )}

      {adminTab === 'users' && permissions.canManageUsers && (
        <div className="space-y-4">
          <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
            <h2 className="font-bold text-stone-900 dark:text-stone-100">إضافة موظف جديد</h2>
            <div className="grid sm:grid-cols-2 gap-2" aria-label="نوع الموظف">
              <button type="button" aria-pressed={!employeeLoginEnabled} onClick={() => setEmployeeLoginEnabled(false)} className={`rounded-lg border p-3 text-right transition-colors ${!employeeLoginEnabled ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/30' : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950'}`}>
                <span className="block text-sm font-bold">موظف حضور وانصراف فقط</span>
                <span className="mt-1 block text-xs text-stone-500 dark:text-stone-400">بدون حساب دخول أو أي صلاحيات تشغيلية</span>
              </button>
              <button type="button" aria-pressed={employeeLoginEnabled} onClick={() => setEmployeeLoginEnabled(true)} className={`rounded-lg border p-3 text-right transition-colors ${employeeLoginEnabled ? 'border-amber-600 bg-amber-50 dark:border-amber-500 dark:bg-amber-950/30' : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950'}`}>
                <span className="block text-sm font-bold">كاشير أو مدير وردية</span>
                <span className="mt-1 block text-xs text-stone-500 dark:text-stone-400">حساب دخول وصلاحيات يحددها المالك</span>
              </button>
            </div>
            <input value={employeeName} onChange={(e) => setEmployeeName(e.target.value)} placeholder="اسم الموظف" className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 p-2.5 text-sm" />
            {employeeLoginEnabled ? <div className="grid sm:grid-cols-2 gap-3">
              <input value={employeeUsername} onChange={(e) => setEmployeeUsername(e.target.value)} placeholder="اسم المستخدم (3 أحرف على الأقل)" className="rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 p-2.5 text-sm" />
              <input type="password" value={employeePassword} onChange={(e) => setEmployeePassword(e.target.value)} placeholder="كلمة المرور (4 أحرف على الأقل)" className="rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 p-2.5 text-sm" />
            </div> : <p className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-900 dark:text-emerald-200">لن يكون لهذا الموظف حساب دخول أو صلاحيات بيع أو إدارة. يسجل المالك أو الموظف المخوّل بالحضور حضوره وانصرافه يدويًا، وتُحسب ساعاته في التقرير.</p>}
            {employeeLoginEnabled && <p className="text-xs text-stone-500">حساب الدخول مخصص للكاشير أو مدير الوردية؛ اختر صلاحية «البيع والكاشير» أو «تقفيل الوردية» على الأقل.</p>}
            {employeeLoginEnabled && <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {permissionFields.map((field) => <label key={field.key} className="flex items-center gap-2 rounded-lg bg-stone-50 dark:bg-stone-800 p-2 text-xs text-stone-700 dark:text-stone-200"><input type="checkbox" checked={employeePermissions[field.key]} onChange={(e) => setEmployeePermissions((p) => ({ ...p, [field.key]: e.target.checked }))} />{field.label}</label>)}
            </div>}
            <button type="button" onClick={() => { const loginEnabled = employeeLoginEnabled; const ok = onAddEmployee({ displayName: employeeName, loginEnabled, username: loginEnabled ? employeeUsername : '', password: loginEnabled ? employeePassword : '', permissions: employeePermissions }); if (!ok) { flash(loginEnabled ? 'راجع البيانات: يلزم اختيار الكاشير أو مدير الوردية، واسم مستخدم فريد (3 أحرف على الأقل) وكلمة مرور (4 أحرف على الأقل)' : 'اكتب اسم الموظف أولًا', true); return; } setEmployeeName(''); setEmployeeUsername(''); setEmployeePassword(''); setEmployeeLoginEnabled(true); setEmployeePermissions(blankEmployeePermissions); flash(loginEnabled ? 'تمت إضافة حساب الموظف' : 'تمت إضافة الموظف حضورًا وانصرافًا فقط دون صلاحيات'); }} className="rounded-lg bg-stone-900 dark:bg-amber-600 px-4 py-2.5 text-sm font-bold text-white dark:text-stone-950">{employeeLoginEnabled ? 'إضافة حساب موظف' : 'إضافة موظف حضور فقط'}</button>
          </section>
          <section className="space-y-3">
            {state.users.map((user) => <article key={user.id} className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><strong className="text-stone-900 dark:text-stone-100">{user.displayName}{user.isOwner ? ' (المالك)' : ''}</strong><div className="text-xs text-stone-500">{user.loginEnabled === false ? 'تسجيل يدوي — بلا حساب دخول' : `اسم الدخول: ${user.username}`} · {user.active ? 'نشط' : 'موقوف'}</div></div>{!user.isOwner && <div className="flex gap-2"><button type="button" onClick={() => editEmployee(user)} className="rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-1.5 text-xs">تعديل</button><button type="button" onClick={() => { onUpdateEmployee(user.id, { active: !user.active }); flash(user.active ? 'تم إيقاف الحساب' : 'تم تفعيل الحساب'); }} className="rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-1.5 text-xs">{user.active ? 'إيقاف' : 'تفعيل'}</button><button type="button" onClick={() => { if (window.confirm(`حذف حساب ${user.displayName}؟`)) { const ok = onDeleteEmployee(user.id); flash(ok ? 'تم حذف الحساب' : 'لا يمكن حذف موظف لديه سجل حضور مفتوح', !ok); } }} className="rounded-lg border border-red-300 px-3 py-1.5 text-xs text-red-700">حذف</button></div>}</div>
              {user.loginEnabled !== false ? <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">{permissionFields.map((field) => <label key={field.key} className="flex items-center gap-2 rounded-lg bg-stone-50 dark:bg-stone-800 p-2 text-xs text-stone-700 dark:text-stone-200"><input type="checkbox" checked={user.permissions[field.key]} disabled={user.isOwner} onChange={(e) => { const ok = onUpdateEmployee(user.id, { permissions: { ...user.permissions, [field.key]: e.target.checked } }); if (!ok) flash('تعذر تحديث الصلاحيات', true); }} />{field.label}</label>)}</div> : <p className="text-xs text-stone-500">حساب يدوي للحضور والانصراف فقط؛ لا توجد بيانات دخول أو صلاحيات تشغيلية.</p>}
            </article>)}
          </section>
        </div>
      )}

      {adminTab === 'employee_reports' && permissions.canViewReports && (
        <div className="space-y-4">
          <section className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-stone-900 p-4">
            <h2 className="font-bold">ساعات حضور الموظفين ضمن فترة التقرير</h2>
            <p className="mt-1 text-xs text-stone-500">من {employeeReportFrom} إلى {employeeReportTo}، محسوبة من سجلات الدخول والانصراف اليدوي أو الوظيفي.</p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {employeeReport.rows.filter((row) => row.user.active || row.workedMinutes > 0).map((row) => <div key={row.user.id} className="flex items-center justify-between gap-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-sm"><span className="font-semibold">{row.user.displayName}</span><strong className="font-num">{formatAttendanceMinutes(row.workedMinutes)}</strong></div>)}
            </div>
          </section>
          <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-4">
            <div><h2 className="font-bold text-stone-900 dark:text-stone-100">مبيعات وأداء كل موظف</h2><p className="mt-1 text-xs text-stone-500 dark:text-stone-400">يعتمد التقرير على الفواتير والمصروفات والتحصيلات والتقفيلات المنسوبة للموظف. عدد الورديات يعني الورديات التي ظهر فيها نشاط مسجل للموظف، وليس سجل حضور مستقلًا.</p></div>
            <div className="grid sm:grid-cols-3 gap-3">
              <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">من تاريخ<input type="date" value={employeeReportFrom} onChange={(e) => setEmployeeReportFrom(e.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 p-2 text-sm text-stone-900 dark:text-stone-100" /></label>
              <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">إلى تاريخ<input type="date" value={employeeReportTo} onChange={(e) => setEmployeeReportTo(e.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 p-2 text-sm text-stone-900 dark:text-stone-100" /></label>
              <label className="text-xs font-semibold text-stone-600 dark:text-stone-300">تفاصيل الورديات لموظف<select value={employeeSelectedId} onChange={(e) => setEmployeeSelectedId(e.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 p-2 text-sm text-stone-900 dark:text-stone-100"><option value="all">كل الموظفين — اختر موظفًا للتفصيل</option>{state.users.map((user) => <option key={user.id} value={user.id}>{user.displayName}</option>)}</select></label>
            </div>
            {employeeReport.endMs < employeeReport.startMs && <p className="text-xs font-semibold text-red-600">تاريخ النهاية يجب أن يساوي أو يأتي بعد تاريخ البداية.</p>}
            <div className="overflow-x-auto rounded-lg border border-stone-200 dark:border-stone-800">
              <table className="w-full min-w-[800px] text-sm">
                <thead className="bg-stone-50 dark:bg-stone-950/60 text-xs text-stone-500"><tr><th className="p-3 text-right">الموظف</th><th className="p-3">الورديات</th><th className="p-3">فواتير مكتملة</th><th className="p-3">إجمالي المبيعات</th><th className="p-3">متوسط الفاتورة</th><th className="p-3">فواتير ملغاة</th><th className="p-3">إقفالات الدرج</th><th className="p-3">عجز الدرج</th><th className="p-3">زيادة الدرج</th><th className="p-3">المصروفات المسجلة</th>{permissions.canViewCosts && <><th className="p-3">التكلفة</th><th className="p-3">الربح بعد المصروفات</th></>}<th className="p-3">الأكثر بيعًا</th></tr></thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">{employeeReport.rows.filter((row) => row.user.active || row.sales.length > 0 || row.expenses.length > 0 || row.transactions.length > 0 || row.closures.length > 0 || row.drawerCloseouts.length > 0).map((row) => <tr key={row.user.id} onClick={() => setEmployeeSelectedId(row.user.id)} className={`cursor-pointer hover:bg-stone-50 dark:hover:bg-stone-800/50 ${employeeSelectedId === row.user.id ? 'bg-amber-50 dark:bg-amber-950/20' : ''}`}><td className="p-3 font-bold text-right">{row.user.displayName}{!row.user.active && <span className="mr-1 text-[10px] text-stone-400">(موقوف)</span>}</td><td className="p-3 text-center">{row.shifts.length}</td><td className="p-3 text-center">{row.completedSales.length}</td><td className="p-3 text-center font-num font-bold">{formatCurrency(row.totalSales)}</td><td className="p-3 text-center font-num">{formatCurrency(row.averageTicket)}</td><td className="p-3 text-center">{row.voidCount}</td><td className="p-3 text-center">{row.drawerCloseouts.length}</td><td className="p-3 text-center font-num text-red-700">{formatCurrency(row.drawerShortage)}</td><td className="p-3 text-center font-num text-amber-700">{formatCurrency(row.drawerSurplus)}</td><td className="p-3 text-center font-num">{formatCurrency(row.totalExpenses)}</td>{permissions.canViewCosts && <><td className="p-3 text-center font-num">{formatCurrency(row.totalCost)}</td><td className="p-3 text-center font-num font-bold">{formatCurrency(row.totalSales - row.totalCost - row.totalExpenses)}</td></>}<td className="p-3 text-center text-xs">{row.bestSeller}</td></tr>)}</tbody>
              </table>
            </div>
            {employeeReport.unassignedSales.length > 0 && <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs text-amber-900 dark:text-amber-200">{employeeReport.unassignedSales.length} فاتورة في الفترة بلا موظف منسوب إليها ({formatCurrency(employeeReport.unassignedSales.filter((sale) => !sale.voided).reduce((sum, sale) => sum + sale.total, 0))} مبيعات). قد تشمل سجلات سابقة لإضافة نظام الموظفين.</div>}
          </section>
          {employeeSelectedId !== 'all' && (() => { const row = employeeReport.rows.find((r) => r.user.id === employeeSelectedId); if (!row) return null; const p = row.paymentTotals; return <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4"><h3 className="font-bold mb-3">تفصيل المبيعات والتحصيلات وتقييم انضباط الدرج — {row.user.displayName}</h3><div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs"><div className="rounded bg-stone-50 dark:bg-stone-950 p-3">نقدي مباشر<br/><b>{formatCurrency(p.cash)}</b></div><div className="rounded bg-stone-50 dark:bg-stone-950 p-3">فودافون كاش<br/><b>{formatCurrency(p.vodafone)}</b></div><div className="rounded bg-stone-50 dark:bg-stone-950 p-3">إنستا باي<br/><b>{formatCurrency(p.instapay)}</b></div><div className="rounded bg-stone-50 dark:bg-stone-950 p-3">رصيد مبيعات آجل<br/><b>{formatCurrency(p.credit)}</b></div><div className="rounded bg-amber-50 dark:bg-amber-950/30 p-3">تحصيل آجل: نقدي {formatCurrency(p.collectionsCash)} · محافظ {formatCurrency(p.collectionsWallet)}</div><div className="rounded bg-indigo-50 dark:bg-indigo-950/30 p-3">إقفالات الدرج: {row.drawerCloseouts.length}<br/>عجز: {formatCurrency(row.drawerShortage)} · زيادة: {formatCurrency(row.drawerSurplus)}</div></div>{row.drawerCloseouts.length>0 && <div className="mt-3 space-y-1 text-xs">{row.drawerCloseouts.map((c)=><div key={c.id} className="flex flex-wrap justify-between gap-2 rounded bg-stone-50 dark:bg-stone-950 p-2"><span>{formatDateTime(c.closedAt)} — المفترض {formatCurrency(c.expectedCash)} / المعدود {formatCurrency(c.countedCash)}</span><strong className={c.difference<0?'text-red-600':c.difference>0?'text-amber-700':'text-emerald-700'}>{c.difference<0?`عجز ${formatCurrency(Math.abs(c.difference))}`:c.difference>0?`زيادة ${formatCurrency(c.difference)}`:'مطابق'}</strong></div>)}</div>}</section>; })()}
          {employeeSelectedId !== 'all' && <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3"><h3 className="font-bold text-stone-900 dark:text-stone-100">تفصيل الورديات — {state.users.find((user) => user.id === employeeSelectedId)?.displayName}</h3>{employeeReport.shiftRows.length === 0 ? <p className="text-xs text-stone-500">لا توجد سجلات لهذا الموظف خلال الفترة المحددة.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-sm"><thead className="bg-stone-50 dark:bg-stone-950/60 text-xs text-stone-500"><tr><th className="p-2.5 text-right">الوردية</th><th className="p-2.5">آخر نشاط مسجل</th><th className="p-2.5">الفواتير</th><th className="p-2.5">المبيعات</th><th className="p-2.5">الإلغاءات</th><th className="p-2.5">المصروفات</th><th className="p-2.5">التقفيلات</th>{permissions.canViewCosts && <th className="p-2.5">الربح التقديري</th>}</tr></thead><tbody className="divide-y divide-stone-100 dark:divide-stone-800">{employeeReport.shiftRows.map((shift) => <tr key={shift.shiftId}><td className="p-2.5 text-right font-mono text-xs">{shift.shiftId.slice(-8)}</td><td className="p-2.5 text-center font-num text-xs">{formatDateTime(shift.lastActivity)}</td><td className="p-2.5 text-center">{shift.saleCount}</td><td className="p-2.5 text-center font-num">{formatCurrency(shift.sales)}</td><td className="p-2.5 text-center">{shift.voidCount}</td><td className="p-2.5 text-center font-num">{formatCurrency(shift.expenses)}</td><td className="p-2.5 text-center">{shift.closures}</td>{permissions.canViewCosts && <td className="p-2.5 text-center font-num">{formatCurrency(shift.sales - shift.totalCost - shift.expenses)}</td>}</tr>)}</tbody></table></div>}</section>}
        </div>
      )}

      {/* TAB 1: FINANCIAL REPORTS */}
      {adminTab === 'reports' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'daily', label: 'حسابات اليوم' },
                  { id: 'weekly', label: 'حسابات الأسبوع' },
                  { id: 'semimonthly', label: 'حسابات نص الشهر (15 يوم)' },
                  { id: 'monthly', label: 'حسابات الشهر' },
                  { id: 'all', label: 'الإجمالي الكلي' },
                ] as { id: ReportPeriod; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                    period === p.id
                      ? 'bg-amber-700 dark:bg-amber-600 border-amber-700 dark:border-amber-600 text-white dark:text-stone-950'
                      : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {period === 'daily' && (
                <input
                  type="date"
                  value={selectedDayStr}
                  onChange={(e) => setSelectedDayStr(e.target.value)}
                  className="rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-1.5 text-xs font-num font-semibold"
                />
              )}
              {period === 'semimonthly' && (
                <select
                  value={semiMode}
                  onChange={(e) => setSemiMode(e.target.value as SemiMonthMode)}
                  className="rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="last15">آخر 15 يوم</option>
                  <option value="firstHalf">النصف الأول (1 – 15)</option>
                  <option value="secondHalf">النصف الثاني (16 – آخر الشهر)</option>
                </select>
              )}
              {period === 'monthly' && (
                <input
                  type="month"
                  value={selectedMonthStr}
                  onChange={(e) => setSelectedMonthStr(e.target.value)}
                  className="rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-1.5 text-xs font-num font-semibold"
                />
              )}

              {permissions.canViewCosts && <button
                type="button"
                onClick={() =>
                  onPrintPeriodReport({
                    title: dateRange.title,
                    rangeLabel: dateRange.rangeLabel,
                    totalSales: analytics.totalSales,
                    salesCount: analytics.salesCount,
                    avgTicket: analytics.avgTicket,
                    totalCost: analytics.totalCost,
                    grossProfit: analytics.grossProfit,
                    totalExpenses: analytics.totalExpenses,
                    netProfit: analytics.netProfit,
                    cashSales: analytics.cashSales,
                    vodafoneSales: analytics.vodafoneSales,
                    instapaySales: analytics.instapaySales,
                    creditNew: analytics.creditNew,
                    creditCollectionsCash: analytics.creditCollectionsCash,
                    creditCollectionsWallet: analytics.creditCollectionsWallet,
                    netCashFlow: analytics.netCashFlow,
                    categoryRows: analytics.categoryRows,
                    expenseRows: analytics.expenseRows,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 text-xs font-bold hover:bg-stone-800 dark:hover:bg-white cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة التقرير</span>
              </button>}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-stone-500 dark:text-stone-400">
            <span className="font-bold text-stone-800 dark:text-stone-100 text-sm">{dateRange.title}</span>
            <span className="font-num">
              النطاق الزمني: {dateRange.rangeLabel} · {analytics.salesCount} فاتورة مكتملة
              {analytics.voidedCount > 0 ? ` · ${analytics.voidedCount} ملغاة` : ''}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">إجمالي المبيعات</div>
              <div className="text-xl font-bold font-num text-stone-900 dark:text-stone-100 mt-1">
                {formatCurrency(analytics.totalSales)}
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400 mt-1 font-num">
                متوسط الفاتورة: {formatCurrency(analytics.avgTicket)}
              </div>
            </div>

            {permissions.canViewCosts && <>
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                تكلفة البضاعة المباعة
              </div>
              <div className="text-xl font-bold font-num text-stone-800 dark:text-stone-200 mt-1">
                {formatCurrency(analytics.totalCost)}
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400 mt-1 font-num">
                تكلفة الخامات والبن والتلاجة
              </div>
            </div>

            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">مجمل الربح</div>
              <div className="text-xl font-bold font-num text-stone-900 dark:text-stone-100 mt-1">
                {formatCurrency(analytics.grossProfit)}
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400 mt-1 font-num">
                هامش الربح: {analytics.grossMarginPct.toFixed(1)}%
              </div>
            </div>

            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">إجمالي المصروفات</div>
              <div className="text-xl font-bold font-num text-red-700 dark:text-red-400 mt-1">
                -{formatCurrency(analytics.totalExpenses)}
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400 mt-1 font-num">
                {analytics.expensesCount} بند مصروفات
              </div>
            </div>

            <div className="bg-stone-900 border border-stone-800 dark:border-emerald-800/70 text-white rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-300">صافي الربح الحقيقي</div>
              <div
                className={`text-xl font-bold font-num mt-1 ${
                  analytics.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {formatCurrency(analytics.netProfit)}
              </div>
              <div className="text-xs text-stone-400 mt-1 font-num">
                نسبة الصافي: {analytics.netMarginPct.toFixed(1)}%
              </div>
            </div>
            </>}
          </div>

          <SalesTrendCharts
            sales={state.sales}
            expenses={state.expenses}
            selectedDayStr={selectedDayStr}
            periodStartMs={dateRange.startMs}
            periodEndMs={dateRange.endMs}
            periodLabel={dateRange.rangeLabel}
          />

          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/80">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">إجمالي المبيعات حسب مكان التقديم</h3>
              <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                يستخدم مكان التقديم المسجل بالفاتورة، ويستنتج المكان للفواتير القديمة من علامات أسماء المشروبات.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-800 text-xs text-stone-500 dark:text-stone-400">
                    <th className="text-right py-2.5 px-4 font-semibold">مكان التقديم</th>
                    <th className="text-left py-2.5 px-4 font-semibold">صافي المبيعات</th>
                    <th className="text-center py-2.5 px-4 font-semibold">الفواتير</th>
                    <th className="text-left py-2.5 px-4 font-semibold">النسبة من مبيعات الأماكن</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {analytics.serviceAreaRows.map((row) => (
                    <tr key={row.mode}>
                      <td className="py-2.5 px-4 font-bold text-stone-900 dark:text-stone-100">{row.label}</td>
                      <td className="py-2.5 px-4 text-left font-num font-bold">{formatCurrency(row.revenue)}</td>
                      <td className="py-2.5 px-4 text-center font-num">{row.receiptCount}</td>
                      <td className="py-2.5 px-4 text-left font-num">{row.sharePct.toFixed(1)}%</td>
                    </tr>
                  ))}
                  <tr className="bg-stone-50 dark:bg-stone-950/50 font-bold">
                    <td className="py-2.5 px-4">إجمالي مبيعات الأماكن</td>
                    <td className="py-2.5 px-4 text-left font-num">{formatCurrency(analytics.serviceAreaTotal)}</td>
                    <td className="py-2.5 px-4 text-center">—</td>
                    <td className="py-2.5 px-4 text-left font-num">{analytics.serviceAreaTotal > 0 ? '100.0%' : '0.0%'}</td>
                  </tr>
                  {analytics.unassignedServiceRevenue > 0.005 && (
                    <tr>
                      <td className="py-2.5 px-4 text-stone-600 dark:text-stone-300">مبيعات بلا مكان محدد</td>
                      <td className="py-2.5 px-4 text-left font-num">{formatCurrency(analytics.unassignedServiceRevenue)}</td>
                      <td className="py-2.5 px-4 text-center font-num">{analytics.unassignedServiceReceipts}</td>
                      <td className="py-2.5 px-4 text-left">—</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="px-4 py-2.5 text-[11px] text-stone-500 dark:text-stone-400">
              لا تشمل الفواتير الملغاة. قد تتوزع الفاتورة القديمة على أكثر من مكان إذا احتوت أصنافًا بعلامات مختلفة؛ وتبقى قيمة الأصناف غير المرتبطة بمكان ظاهرة في «مبيعات بلا مكان محدد».
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 border-b border-stone-200 dark:border-stone-800 pb-2.5">
                التدفقات النقدية وتفصيل طرق التحصيل خلال الفترة
              </h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-stone-600 dark:text-stone-400">مبيعات كاش مباشرة</span>
                  <span className="font-num font-bold text-stone-900 dark:text-stone-100">
                    {formatCurrency(analytics.cashSales)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600 dark:text-stone-400">مبيعات فودافون كاش</span>
                  <span className="font-num font-semibold text-stone-900 dark:text-stone-100">
                    {formatCurrency(analytics.vodafoneSales)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600 dark:text-stone-400">مبيعات إنستا باي</span>
                  <span className="font-num font-semibold text-stone-900 dark:text-stone-100">
                    {formatCurrency(analytics.instapaySales)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600 dark:text-stone-400">
                    مبيعات آجل جديدة (مضافة على العملاء)
                  </span>
                  <span className="font-num font-semibold text-amber-800 dark:text-amber-400">
                    {formatCurrency(analytics.creditNew)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600 dark:text-stone-400">
                    مقدمات آجل + تحصيلات آجل (كاش)
                  </span>
                  <span className="font-num font-semibold text-emerald-700 dark:text-emerald-400">
                    +{formatCurrency(analytics.creditDownCash + analytics.creditCollectionsCash)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600 dark:text-stone-400">
                    مقدمات آجل + تحصيلات آجل (محافظ)
                  </span>
                  <span className="font-num font-semibold text-emerald-700 dark:text-emerald-400">
                    +{formatCurrency(analytics.creditDownWallet + analytics.creditCollectionsWallet)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-red-700 dark:text-red-400">المصروفات النقدية المخصومة</span>
                  <span className="font-num font-bold text-red-700 dark:text-red-400">
                    -{formatCurrency(analytics.totalExpenses)}
                  </span>
                </div>
                <div className="flex justify-between pt-2.5 border-t border-stone-200 dark:border-stone-800 font-bold text-stone-900 dark:text-stone-100">
                  <span>صافي الكاش الداخل للخزينة بعد المصروفات</span>
                  <span className="font-num text-amber-800 dark:text-amber-400">
                    {formatCurrency(analytics.netCashFlow)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-stone-500 dark:text-stone-400">
                  <span>إجمالي الداخل على المحافظ (فودافون + إنستا باي)</span>
                  <span className="font-num font-semibold text-stone-800 dark:text-stone-200">
                    {formatCurrency(analytics.totalWalletsInflow)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-stone-500 dark:text-stone-400">
                  <span>مجموع فروق الجرد في تقفيلات الفترة ({analytics.closuresCount} تقفيلة)</span>
                  <span
                    className={`font-num font-semibold ${
                      analytics.totalDrawerVariance < 0
                        ? 'text-red-600 dark:text-red-400'
                        : analytics.totalDrawerVariance > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {analytics.totalDrawerVariance >= 0
                      ? `+${formatCurrency(analytics.totalDrawerVariance)}`
                      : formatCurrency(analytics.totalDrawerVariance)}
                  </span>
                </div>
              </div>
            </div>

            {permissions.canViewCosts && <div className="lg:col-span-6 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 border-b border-stone-200 dark:border-stone-800 pb-2.5">
                الموقف المالي العام للمحل (قيمة المخزون ورأس المال الآن)
              </h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-stone-600 dark:text-stone-400">
                    مخزون البن الحالي ({formatStockKg(analytics.coffeeTotalKg)}) — بالتكلفة
                  </span>
                  <span className="font-num font-bold text-stone-900 dark:text-stone-100">
                    {formatCurrency(analytics.coffeeStockCostValue)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-stone-500 dark:text-stone-400">
                  <span>القيمة البيعية لمخزون البن</span>
                  <span className="font-num">{formatCurrency(analytics.coffeeStockSaleValue)}</span>
                </div>

                <div className="flex justify-between pt-1">
                  <span className="text-stone-600 dark:text-stone-400">
                    مخزون التلاجة الحالي ({analytics.fridgeTotalUnits} قطعة) — بالتكلفة
                  </span>
                  <span className="font-num font-bold text-stone-900 dark:text-stone-100">
                    {formatCurrency(analytics.fridgeStockCostValue)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-stone-500 dark:text-stone-400">
                  <span>القيمة البيعية لمخزون التلاجة</span>
                  <span className="font-num">{formatCurrency(analytics.fridgeStockSaleValue)}</span>
                </div>

                <div className="flex justify-between pt-2 border-t border-stone-200 dark:border-stone-800 font-bold text-stone-900 dark:text-stone-100">
                  <span>إجمالي رأس المال في البضاعة (بسعر التكلفة)</span>
                  <span className="font-num">{formatCurrency(analytics.totalInventoryCost)}</span>
                </div>
                <div className="flex justify-between text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                  <span>الربح المتوقع من بيع المخزون الحالي بالكامل</span>
                  <span className="font-num">
                    {formatCurrency(analytics.totalInventorySale - analytics.totalInventoryCost)}
                  </span>
                </div>

                <div className="flex justify-between pt-2 border-t border-stone-200 dark:border-stone-800 font-bold">
                  <span className="text-amber-900 dark:text-amber-300">
                    إجمالي الفلوس المستحقة بره (دفتر الآجل)
                  </span>
                  <span className="font-num text-amber-800 dark:text-amber-400">
                    {formatCurrency(analytics.totalReceivables)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-stone-500 dark:text-stone-400">
                  <span>إجمالي الأصول المتداولة (بضاعة بالتكلفة + مستحقات الآجل)</span>
                  <span className="font-num font-bold text-stone-900 dark:text-stone-100">
                    {formatCurrency(analytics.totalInventoryCost + analytics.totalReceivables)}
                  </span>
                </div>
              </div>
            </div>}
          </div>

          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/80">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                أداء المبيعات والأرباح حسب كل فئة
              </h3>
            </div>
            {analytics.categoryRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-stone-400 dark:text-stone-500">
                لا توجد مبيعات مسجلة في هذه الفترة حتى الآن
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 dark:border-stone-800 text-xs text-stone-500 dark:text-stone-400 bg-stone-50/50 dark:bg-stone-950/40">
                      <th className="text-right py-2.5 px-4 font-semibold">الفئة</th>
                      <th className="text-right py-2.5 px-4 font-semibold">الكمية / الوزن المباع</th>
                      <th className="text-left py-2.5 px-4 font-semibold">المبيعات</th>
                      {permissions.canViewCosts && <th className="text-left py-2.5 px-4 font-semibold">التكلفة</th>}
                      {permissions.canViewCosts && <th className="text-left py-2.5 px-4 font-semibold">الربح</th>}
                      {permissions.canViewCosts && <th className="text-left py-2.5 px-4 font-semibold">نسبة المساهمة</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {analytics.categoryRows.map((row) => (
                      <tr key={row.name} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                        <td className="py-2.5 px-4 font-bold text-stone-900 dark:text-stone-100">
                          {row.name}
                        </td>
                        <td className="py-2.5 px-4 text-xs font-num text-stone-600 dark:text-stone-400">
                          {row.qtyLabel}
                        </td>
                        <td className="py-2.5 px-4 text-left font-num font-bold text-stone-900 dark:text-stone-100">
                          {formatCurrency(row.revenue)}
                        </td>
                        {permissions.canViewCosts && <>
                        <td className="py-2.5 px-4 text-left font-num text-stone-600 dark:text-stone-400">
                          {formatCurrency(row.cost)}
                        </td>
                        <td className="py-2.5 px-4 text-left font-num font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(row.profit)}
                        </td></>}
                        {permissions.canViewCosts && <td className="py-2.5 px-4 text-left font-num text-xs text-stone-500 dark:text-stone-400">
                          {row.sharePct.toFixed(1)}%
                        </td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/80">
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  تفصيل المصروفات في هذه الفترة
                </h3>
              </div>
              {analytics.expenseRows.length === 0 ? (
                <div className="py-10 text-center text-xs text-stone-400 dark:text-stone-500">
                  لا توجد مصروفات مسجلة في هذه الفترة
                </div>
              ) : (
                <div className="divide-y divide-stone-100 dark:divide-stone-800">
                  {analytics.expenseRows.map((row) => {
                    const pct =
                      analytics.totalExpenses > 0
                        ? (row.amount / analytics.totalExpenses) * 100
                        : 0;
                    return (
                      <div key={row.category} className="px-4 py-2.5 flex items-center justify-between text-xs">
                        <span className="font-semibold text-stone-800 dark:text-stone-200">
                          {row.category}
                        </span>
                        <div className="flex items-center gap-3 font-num">
                          <span className="text-stone-400 dark:text-stone-500">{pct.toFixed(0)}%</span>
                          <span className="font-bold text-red-700 dark:text-red-400">
                            {formatCurrency(row.amount)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/80">
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  الأصناف الأكثر مبيعاً في الفترة
                </h3>
              </div>
              {analytics.topProducts.length === 0 ? (
                <div className="py-10 text-center text-xs text-stone-400 dark:text-stone-500">
                  لا توجد مبيعات أصناف بعد
                </div>
              ) : (
                <div className="divide-y divide-stone-100 dark:divide-stone-800">
                  {analytics.topProducts.map((p, idx) => (
                    <div key={p.name} className="px-4 py-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-num text-stone-400 dark:text-stone-500 w-4">{idx + 1}.</span>
                        <span className="font-bold text-stone-900 dark:text-stone-100">{p.name}</span>
                        <span className="text-stone-500 dark:text-stone-400 font-num">
                          · {p.mode === 'weight' ? formatWeightGrams(p.grams) : `${p.units}×`}
                        </span>
                      </div>
                      <div className="font-num font-bold text-stone-900 dark:text-stone-100">
                        {formatCurrency(p.revenue)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: COFFEE BEAN STOCK MANAGEMENT (EXCLUSIVE TO ADMIN) */}
      {adminTab === 'coffee_stock' && (
        <div className="space-y-4">
          {/* Coffee KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                إجمالي مخزون البن
              </div>
              <div className="text-xl font-bold font-num text-stone-900 dark:text-stone-100 mt-1">
                {formatStockKg(analytics.coffeeTotalKg)}
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400 mt-1 font-num">
                {coffeeProducts.length} صنف بن
              </div>
            </div>

            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                قيمة المخزون بسعر التكلفة
              </div>
              <div className="text-xl font-bold font-num text-stone-900 dark:text-stone-100 mt-1">
                {formatCurrency(analytics.coffeeStockCostValue)}
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                رأس المال الفعلي في المطحنة
              </div>
            </div>

            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
              <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                القيمة البيعية لمخزون البن
              </div>
              <div className="text-xl font-bold font-num text-amber-800 dark:text-amber-400 mt-1">
                {formatCurrency(analytics.coffeeStockSaleValue)}
              </div>
              <div className="text-xs text-emerald-700 dark:text-emerald-400 font-num font-semibold mt-1">
                ربح متوقع: {formatCurrency(analytics.coffeeStockSaleValue - analytics.coffeeStockCostValue)}
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 ${
                lowCoffeeCount > 0
                  ? 'border-red-300 dark:border-red-800/80 bg-red-50/70 dark:bg-red-950/35'
                  : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800'
              }`}
            >
              <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                أصناف بن قاربت على النفاد
              </div>
              <div
                className={`text-xl font-bold font-num mt-1 ${
                  lowCoffeeCount > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {lowCoffeeCount} صنف
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                تظهر باللون الأحمر تلقائياً في شاشة البيع
              </div>
            </div>
          </div>

          {/* Quick Add New Coffee Bean Form */}
          {weightCategories.length > 0 && (
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 mb-3">
                إضافة صنف بن جديد للمخزن وشاشة البيع
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const catId = newCoffeeCatId || weightCategories[0]?.id;
                  const cleanName = newCoffeeName.trim();
                  const pCost = Number(newCoffeeCost || 0);
                  const pPrice = Number(newCoffeePrice);
                  const pKg = Math.max(0, Number(newCoffeeKg) || 0);
                  const pMin = Math.max(0, Number(newCoffeeMinKg) || 0);
                  if (!catId || !cleanName || !Number.isFinite(pPrice) || pPrice < 0) return;

                  onAddProduct({
                    categoryId: catId,
                    name: cleanName,
                    costPrice: Number((Number.isFinite(pCost) && pCost >= 0 ? pCost : 0).toFixed(2)),
                    price: Number(pPrice.toFixed(2)),
                    stockKg: pKg,
                    minStockKg: pMin,
                    roastLevels: ['فاتح', 'وسط', 'غامق'],
                    active: true,
                  });
                  setNewCoffeeName('');
                  setNewCoffeeCost('');
                  setNewCoffeePrice('');
                  setNewCoffeeKg('10');
                  setNewCoffeeMinKg('3');
                  flash(`تمت إضافة صنف البن «${cleanName}» بنجاح`);
                }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 items-end"
              >
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    فئة البن
                  </label>
                  <select
                    value={newCoffeeCatId || weightCategories[0]?.id || ''}
                    onChange={(e) => setNewCoffeeCatId(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2.5 py-2 text-xs font-semibold"
                  >
                    {weightCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    اسم الصنف
                  </label>
                  <input
                    type="text"
                    value={newCoffeeName}
                    onChange={(e) => setNewCoffeeName(e.target.value)}
                    placeholder="مثال: بن كولومبي مخصوص"
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    سعر التكلفة / كجم
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={newCoffeeCost}
                    onChange={(e) => setNewCoffeeCost(e.target.value)}
                    placeholder="380"
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2.5 py-2 text-xs font-num"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                    سعر البيع / كجم
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={newCoffeePrice}
                    onChange={(e) => setNewCoffeePrice(e.target.value)}
                    placeholder="520"
                    className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2.5 py-2 text-xs font-num"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                      الكمية (كجم)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={newCoffeeKg}
                      onChange={(e) => setNewCoffeeKg(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2 py-2 text-xs font-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                      حد التنبيه
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={newCoffeeMinKg}
                      onChange={(e) => setNewCoffeeMinKg(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2 py-2 text-xs font-num"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-xs font-bold cursor-pointer whitespace-nowrap px-3"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة الصنف</span>
                </button>
              </form>
            </div>
          )}

          {/* Complete Coffee Stock Table */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/80 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                التحكم الكامل في مخزن البن (سعر التكلفة · سعر البيع · الكمية · حد التنبيه)
              </h3>
              <span className="text-xs text-stone-500 dark:text-stone-400">
                الخصم من الرصيد يتم تلقائياً بالجرام عند كل عملية بيع
              </span>
            </div>

            {coffeeProducts.length === 0 ? (
              <div className="py-12 text-center text-sm text-stone-500 dark:text-stone-400">
                لا توجد أصناف بن مسجلة حالياً
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/40 text-xs text-stone-500 dark:text-stone-400">
                      <th className="text-right py-3 px-4 font-semibold">الصنف والفئة</th>
                      <th className="text-center py-3 px-2.5 font-semibold">سعر التكلفة / كجم</th>
                      <th className="text-center py-3 px-2.5 font-semibold">سعر البيع / كجم</th>
                      <th className="text-center py-3 px-2.5 font-semibold">الربح / كجم</th>
                      <th className="text-center py-3 px-2.5 font-semibold">الكمية الحالية (كجم)</th>
                      <th className="text-center py-3 px-2.5 font-semibold">حد التنبيه (كجم)</th>
                      <th className="text-right py-3 px-3 font-semibold">توريد / خصم سريع</th>
                      <th className="text-center py-3 px-3 font-semibold">حفظ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {coffeeProducts.map((prod) => {
                      const cat = state.categories.find((c) => c.id === prod.categoryId);
                      const currentStock = prod.stockKg ?? 0;
                      const currentMin = prod.minStockKg ?? 3;
                      const isLow = currentStock <= currentMin;
                      const isOut = currentStock <= 0;

                      const costDraft = coffeeCostDrafts[prod.id] ?? String(prod.costPrice);
                      const priceDraft = coffeePriceDrafts[prod.id] ?? String(prod.price);
                      const stockDraft = coffeeStockDrafts[prod.id] ?? String(currentStock);
                      const minDraft = coffeeMinDrafts[prod.id] ?? String(currentMin);
                      const deltaDraft = coffeeDeltaInputs[prod.id] ?? '';

                      const parsedCost = Number(costDraft);
                      const parsedPrice = Number(priceDraft);
                      const parsedStock = Number(stockDraft);
                      const parsedMin = Number(minDraft);

                      const profitPerKg =
                        (Number.isFinite(parsedPrice) ? parsedPrice : prod.price) -
                        (Number.isFinite(parsedCost) ? parsedCost : prod.costPrice);

                      const hasEdits =
                        (costDraft !== '' && parsedCost !== prod.costPrice) ||
                        (priceDraft !== '' && parsedPrice !== prod.price) ||
                        (stockDraft !== '' && parsedStock !== currentStock) ||
                        (minDraft !== '' && parsedMin !== currentMin);

                      return (
                        <tr
                          key={prod.id}
                          className={
                            isLow
                              ? 'bg-red-50/50 dark:bg-red-950/25 hover:bg-red-50/80 dark:hover:bg-red-950/35'
                              : 'hover:bg-stone-50 dark:hover:bg-stone-800/40'
                          }
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              {isLow && (
                                <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                              )}
                              <span className="font-bold text-stone-900 dark:text-stone-100">
                                {prod.name}
                              </span>
                            </div>
                            <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 flex items-center gap-1.5">
                              <span>{cat?.name}</span>
                              {isLow && (
                                <span className="text-red-600 dark:text-red-400 font-bold">
                                  · {isOut ? 'نفد المخزون' : 'قارب على النفاد'}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-2.5 text-center">
                            <input
                              type="number"
                              step="1"
                              min="0"
                              value={costDraft}
                              onChange={(e) =>
                                setCoffeeCostDrafts((prev) => ({
                                  ...prev,
                                  [prod.id]: e.target.value,
                                }))
                              }
                              className="w-24 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2 py-1.5 text-xs font-num font-semibold text-center focus:border-amber-600 focus:outline-none"
                            />
                          </td>

                          <td className="py-3 px-2.5 text-center">
                            <input
                              type="number"
                              step="1"
                              min="0"
                              value={priceDraft}
                              onChange={(e) =>
                                setCoffeePriceDrafts((prev) => ({
                                  ...prev,
                                  [prod.id]: e.target.value,
                                }))
                              }
                              className="w-24 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-amber-800 dark:text-amber-400 px-2 py-1.5 text-xs font-num font-bold text-center focus:border-amber-600 focus:outline-none"
                            />
                          </td>

                          <td className="py-3 px-2.5 text-center font-num text-xs font-bold whitespace-nowrap">
                            <span
                              className={
                                profitPerKg >= 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                              }
                            >
                              {formatCurrency(profitPerKg)}
                            </span>
                          </td>

                          <td className="py-3 px-2.5 text-center">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              value={stockDraft}
                              onChange={(e) =>
                                setCoffeeStockDrafts((prev) => ({
                                  ...prev,
                                  [prod.id]: e.target.value,
                                }))
                              }
                              className={`w-24 rounded-lg border px-2 py-1.5 text-xs font-num font-bold text-center focus:outline-none ${
                                isLow
                                  ? 'border-red-400 dark:border-red-700 bg-white dark:bg-stone-950 text-red-600 dark:text-red-400'
                                  : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 focus:border-amber-600'
                              }`}
                            />
                          </td>

                          <td className="py-3 px-2.5 text-center">
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              value={minDraft}
                              onChange={(e) =>
                                setCoffeeMinDrafts((prev) => ({
                                  ...prev,
                                  [prod.id]: e.target.value,
                                }))
                              }
                              className="w-20 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2 py-1.5 text-xs font-num text-center focus:border-amber-600 focus:outline-none"
                            />
                          </td>

                          <td className="py-3 px-3">
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onRestockCoffeeKg(prod.id, 5);
                                  setCoffeeStockDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[prod.id];
                                    return next;
                                  });
                                  flash(`تمت إضافة 5 كجم إلى ${prod.name}`);
                                }}
                                className="px-2 py-1 rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-[11px] font-num font-bold text-stone-800 dark:text-stone-100 cursor-pointer"
                              >
                                +5 كجم
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onRestockCoffeeKg(prod.id, 10);
                                  setCoffeeStockDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[prod.id];
                                    return next;
                                  });
                                  flash(`تمت إضافة 10 كجم إلى ${prod.name}`);
                                }}
                                className="px-2 py-1 rounded border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-[11px] font-num font-bold text-stone-800 dark:text-stone-100 cursor-pointer"
                              >
                                +10 كجم
                              </button>
                              <input
                                type="number"
                                step="0.5"
                                min="0"
                                value={deltaDraft}
                                onChange={(e) =>
                                  setCoffeeDeltaInputs((prev) => ({
                                    ...prev,
                                    [prod.id]: e.target.value,
                                  }))
                                }
                                placeholder="كمية"
                                className="w-16 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-1.5 py-1 text-[11px] font-num text-center"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const kg = Number(deltaDraft);
                                  if (!Number.isFinite(kg) || kg <= 0) return;
                                  onRestockCoffeeKg(prod.id, kg);
                                  setCoffeeDeltaInputs((prev) => ({ ...prev, [prod.id]: '' }));
                                  setCoffeeStockDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[prod.id];
                                    return next;
                                  });
                                  flash(`تمت إضافة ${kg} كجم إلى ${prod.name}`);
                                }}
                                className="p-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                                title="إضافة للمخزن"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const kg = Number(deltaDraft);
                                  if (!Number.isFinite(kg) || kg <= 0) return;
                                  onRestockCoffeeKg(prod.id, -kg);
                                  setCoffeeDeltaInputs((prev) => ({ ...prev, [prod.id]: '' }));
                                  setCoffeeStockDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[prod.id];
                                    return next;
                                  });
                                  flash(`تم خصم ${kg} كجم من ${prod.name}`);
                                }}
                                className="p-1 rounded bg-stone-700 dark:bg-stone-600 hover:bg-stone-800 text-white cursor-pointer"
                                title="خصم من المخزن"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>

                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              disabled={!hasEdits}
                              onClick={() => {
                                const updates: Partial<Omit<Product, 'id'>> = {};
                                if (Number.isFinite(parsedCost) && parsedCost >= 0) {
                                  updates.costPrice = Number(parsedCost.toFixed(2));
                                }
                                if (Number.isFinite(parsedPrice) && parsedPrice >= 0) {
                                  updates.price = Number(parsedPrice.toFixed(2));
                                }
                                if (Number.isFinite(parsedMin) && parsedMin >= 0) {
                                  updates.minStockKg = parsedMin;
                                }
                                onUpdateProduct(prod.id, updates);
                                if (
                                  Number.isFinite(parsedStock) &&
                                  parsedStock >= 0 &&
                                  parsedStock !== currentStock
                                ) {
                                  onSetCoffeeStockKg(prod.id, parsedStock);
                                }
                                setCoffeeCostDrafts((prev) => {
                                  const n = { ...prev };
                                  delete n[prod.id];
                                  return n;
                                });
                                setCoffeePriceDrafts((prev) => {
                                  const n = { ...prev };
                                  delete n[prod.id];
                                  return n;
                                });
                                setCoffeeStockDrafts((prev) => {
                                  const n = { ...prev };
                                  delete n[prod.id];
                                  return n;
                                });
                                setCoffeeMinDrafts((prev) => {
                                  const n = { ...prev };
                                  delete n[prod.id];
                                  return n;
                                });
                                flash(`تم حفظ بيانات ومخزون ${prod.name}`);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-30 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              حفظ
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CATALOG MANAGEMENT (PRICES, COSTS, DISPLAY ORDER) */}
      {adminTab === 'catalog' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                إضافة فئة جديدة في شاشة الكاشير
              </h3>
              <span className="text-xs text-stone-500 dark:text-stone-400">
                التحكم في أسعار كل الأصناف وترتيب ظهور الفئات والأزرار حصري من هنا
              </span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCatName.trim()) return;
                onAddCategory(newCatName, newCatMode);
                setNewCatName('');
                flash('تمت إضافة الفئة الجديدة بنجاح');
              }}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  اسم الفئة
                </label>
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="مثال: حلويات ومعجنات، مستلزمات قهوة، شاي خام..."
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
                  required
                />
              </div>
              <div className="w-56">
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                  نظام البيع والمخزن
                </label>
                <select
                  value={newCatMode}
                  onChange={(e) => setNewCatMode(e.target.value as CategoryMode)}
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm font-semibold"
                >
                  <option value="drink">مشروبات / أصناف بالقطعة</option>
                  <option value="weight">بن / بيع بالوزن والمبلغ</option>
                  <option value="fridge">تلاجة (شرنك / باركود / عدد)</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة الفئة</span>
              </button>
            </form>
          </div>

          <div className="space-y-3">
            {[...state.categories]
              .sort((a, b) => a.order - b.order)
              .map((cat, catIdx, allCats) => {
                const catProducts = state.products
                  .filter((p) => p.categoryId === cat.id)
                  .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
                const modeLabel =
                  cat.mode === 'weight'
                    ? 'بالوزن والمبلغ (كجم)'
                    : cat.mode === 'fridge'
                      ? 'تلاجة (شرنك وباركود)'
                      : 'مشروبات وأصناف';
                return (
                  <div
                    key={cat.id}
                    className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-stone-50 dark:bg-stone-900/80 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-num font-bold text-stone-500 dark:text-stone-400">
                            ترتيب #{catIdx + 1}
                          </span>
                          <button
                            type="button"
                            disabled={catIdx === 0}
                            onClick={() => onMoveCategoryOrder(cat.id, 'up')}
                            className="p-1 rounded border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                            title="تقديم الفئة في شاشة البيع"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={catIdx === allCats.length - 1}
                            onClick={() => onMoveCategoryOrder(cat.id, 'down')}
                            className="p-1 rounded border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                            title="تأخير الفئة في شاشة البيع"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div>
                          <span className="text-sm font-bold text-stone-900 dark:text-stone-100">
                            {cat.name}
                          </span>
                          <span className="text-xs text-stone-500 dark:text-stone-400 mr-2">
                            · {modeLabel} · {catProducts.length} زر
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingCategoryId(cat.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-amber-600 text-white dark:text-stone-950 text-xs font-semibold hover:bg-stone-800 dark:hover:bg-amber-500 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>إضافة / تعديل الأزرار</span>
                        </button>
                        {state.categories.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteCategory(cat.id);
                              flash(`تم حذف فئة ${cat.name}`);
                            }}
                            className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            title="حذف الفئة بالكامل"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {catProducts.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-px bg-stone-200 dark:bg-stone-800">
                        {catProducts.map((p, pIdx) => {
                          const priceDraft = quickPrices[p.id] ?? String(p.price);
                          const costDraft = quickCosts[p.id] ?? String(p.costPrice);
                          const hasMinStock =
                            cat.mode === 'weight' || (cat.mode === 'fridge' && !p.isIceCup);
                          const currentMin =
                            cat.mode === 'weight' ? (p.minStockKg ?? 3) : (p.minStockUnits ?? 8);
                          const minDraft = quickMinStocks[p.id] ?? String(currentMin);

                          const priceChanged =
                            priceDraft !== '' && Number(priceDraft) !== p.price;
                          const costChanged =
                            costDraft !== '' && Number(costDraft) !== p.costPrice;
                          const minChanged =
                            hasMinStock && minDraft !== '' && Number(minDraft) !== currentMin;
                          const changed = priceChanged || costChanged || minChanged;

                          return (
                            <div
                              key={p.id}
                              className="bg-white dark:bg-stone-900 px-3.5 py-3 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[11px] font-num font-bold text-stone-400 dark:text-stone-500 shrink-0">
                                    #{pIdx + 1}
                                  </span>
                                  <span className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                                    {p.name}
                                  </span>
                                  {!p.active && (
                                    <span className="text-[11px] text-stone-400 shrink-0">· مخفي</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={pIdx === 0}
                                    onClick={() => onMoveProductOrder(p.id, 'up')}
                                    className="p-1 rounded border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                    title="تقديم الزر"
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={pIdx === catProducts.length - 1}
                                    onClick={() => onMoveProductOrder(p.id, 'down')}
                                    className="p-1 rounded border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                    title="تأخير الزر"
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-end gap-2">
                                <div className="flex-1 min-w-[76px]">
                                  <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 mb-0.5">
                                    البيع {cat.mode === 'weight' ? '(كجم)' : '(ج.م)'}
                                  </label>
                                  <input
                                    type="number"
                                    step="0.5"
                                    min="0"
                                    value={priceDraft}
                                    onChange={(e) =>
                                      setQuickPrices((prev) => ({
                                        ...prev,
                                        [p.id]: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-amber-800 dark:text-amber-400 px-2 py-1 text-xs font-num font-bold text-center"
                                  />
                                </div>

                                <div className="flex-1 min-w-[76px]">
                                  <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 mb-0.5">
                                    التكلفة
                                  </label>
                                  <input
                                    type="number"
                                    step="0.5"
                                    min="0"
                                    value={costDraft}
                                    onChange={(e) =>
                                      setQuickCosts((prev) => ({
                                        ...prev,
                                        [p.id]: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-2 py-1 text-xs font-num text-center"
                                  />
                                </div>

                                {hasMinStock && (
                                  <div className="w-16">
                                    <label className="block text-[10px] font-semibold text-stone-500 dark:text-stone-400 mb-0.5">
                                      حد التنبيه
                                    </label>
                                    <input
                                      type="number"
                                      step={cat.mode === 'weight' ? '0.5' : '1'}
                                      min="0"
                                      value={minDraft}
                                      onChange={(e) =>
                                        setQuickMinStocks((prev) => ({
                                          ...prev,
                                          [p.id]: e.target.value,
                                        }))
                                      }
                                      className="w-full rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-1.5 py-1 text-xs font-num text-center"
                                    />
                                  </div>
                                )}

                                {changed && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const valPrice = Number(priceDraft);
                                      const valCost = Number(costDraft);
                                      const valMin = Number(minDraft);
                                      const updates: Partial<Omit<Product, 'id'>> = {};
                                      if (Number.isFinite(valPrice) && valPrice >= 0) {
                                        updates.price = Number(valPrice.toFixed(2));
                                      }
                                      if (Number.isFinite(valCost) && valCost >= 0) {
                                        updates.costPrice = Number(valCost.toFixed(2));
                                      }
                                      if (hasMinStock && Number.isFinite(valMin) && valMin >= 0) {
                                        if (cat.mode === 'weight') updates.minStockKg = valMin;
                                        else updates.minStockUnits = Math.round(valMin);
                                      }
                                      onUpdateProduct(p.id, updates);
                                      flash(`تم تحديث تسعير وبيانات ${p.name}`);
                                    }}
                                    className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer h-[26px]"
                                  >
                                    حفظ
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB: RECEIPT CUSTOMIZATION & CUSTOM BACKGROUND LOGO */}
      {adminTab === 'receipt_branding' && (
        <ReceiptAndBrandingPanel
          settings={state.settings}
          onUpdateSettings={onUpdateSettings}
          onPrintTestReceipt={onPrintSale}
          onNotify={flash}
        />
      )}

      {adminTab === 'attendance' && (permissions.canViewAttendance || permissions.canManageAttendance) && <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold">سجل الحضور والورديات</h2><div className="flex flex-wrap gap-2"><button type="button" onClick={() => exportAttendance('csv')} className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer"><Download className="h-3.5 w-3.5" />تصدير CSV</button><button type="button" onClick={() => exportAttendance('xlsx')} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"><Download className="h-3.5 w-3.5" />تصدير Excel</button></div></div>
        {(currentUser.isOwner || permissions.canManageAttendance) && <ManualAttendanceControls staff={state.users} records={employeeAttendance} onClockIn={onManualClockIn} onClockOut={onManualClockOut} />}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">{([{ title: 'تقرير الأسبوع الحالي (السبت – الجمعة)', report: attendanceReports.week }, { title: 'تقرير الشهر الحالي', report: attendanceReports.month }] as const).map(({ title, report }) => <div key={title} className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/40 p-3"><h3 className="font-bold">{title}</h3><p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{toLocalDateStr(new Date(report.start))} – {toLocalDateStr(new Date(report.end))}</p><div className="mt-2 overflow-x-auto"><table className="w-full min-w-[420px] text-sm"><thead><tr className="border-b border-stone-200 dark:border-stone-700 text-xs text-stone-500"><th className="p-2 text-right">الموظف</th><th className="p-2 text-center">أيام الحضور</th><th className="p-2 text-center">إجمالي ساعات العمل</th><th className="p-2 text-center">الحالة</th></tr></thead><tbody>{report.employees.map((employee) => <tr key={employee.id} className="border-b border-stone-100 dark:border-stone-800"><td className="p-2 font-semibold">{employee.name}</td><td className="p-2 text-center">{employee.attendanceDays}</td><td className="p-2 text-center font-num">{formatAttendanceMinutes(employee.workedMinutes)}</td><td className="p-2 text-center">{employee.active ? <span className="font-bold text-emerald-700 dark:text-emerald-300">نشط الآن</span> : '—'}</td></tr>)}</tbody></table>{report.employees.length === 0 && <p className="p-3 text-center text-sm text-stone-500">لا يوجد موظفون.</p>}</div></div>)}</div>
        <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead><tr className="text-xs text-stone-500 border-b"><th className="p-2 text-right">الموظف</th><th>تسجيل الدخول</th><th>تسجيل الخروج</th><th>المدة</th><th>الوردية</th><th>سجل الحضور بواسطة</th><th>سجل الانصراف بواسطة</th></tr></thead><tbody>{employeeAttendance.slice().sort((a,b)=>b.loggedInAt.localeCompare(a.loggedInAt)).map((r)=><tr key={r.id} className="border-b border-stone-100 dark:border-stone-800"><td className="p-2 font-semibold">{r.userName}</td><td className="text-center text-xs">{formatDateTime(r.loggedInAt)}</td><td className="text-center text-xs">{r.loggedOutAt ? formatDateTime(r.loggedOutAt) : <span className="font-bold text-emerald-700 dark:text-emerald-300">حاضر الآن</span>}</td><td className="text-center">{attendanceDuration(r.loggedInAt, r.loggedOutAt ? new Date(r.loggedOutAt).getTime() : attendanceClockNow)}</td><td className="text-center text-xs">{r.shiftId.slice(-8)}</td><td className="text-center">{r.startedByName}</td><td className="text-center">{r.closedByName||'—'}</td></tr>)}</tbody></table></div>
        <h3 className="pt-3 font-bold">فتح وإغلاق الوردية</h3><div className="space-y-2">{state.closures.slice().sort((a,b)=>b.openedAt.localeCompare(a.openedAt)).map(c=><div key={c.id} className="rounded-lg bg-stone-50 dark:bg-stone-950 p-3 text-xs">{c.shiftId.slice(-8)} · فتح: {formatDateTime(c.openedAt)} بواسطة {c.openedByName||'—'} · إغلاق: {formatDateTime(c.closedAt)} بواسطة {c.closedByName||c.createdBy||'—'}</div>)}</div>
      </section>}

      {/* TAB: HISTORY */}
      {adminTab === 'history' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setHistorySubTab('sales')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  historySubTab === 'sales'
                    ? 'bg-stone-900 dark:bg-amber-600 text-white dark:text-stone-950'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200'
                }`}
              >
                سجل الفواتير ({state.sales.length})
              </button>
              {permissions.canViewReports && <button
                type="button"
                onClick={() => setHistorySubTab('closures')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  historySubTab === 'closures'
                    ? 'bg-stone-900 dark:bg-amber-600 text-white dark:text-stone-950'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200'
                }`}
              >
                سجل تقفيلات الأيام ({state.closures.length})
              </button>}
            </div>

            {historySubTab === 'sales' && (
              <input
                type="text"
                value={invoiceSearch}
                onChange={(e) => setInvoiceSearch(e.target.value)}
                placeholder="بحث برقم الفاتورة أو الصنف أو العميل..."
                className="w-64 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-1.5 text-xs"
              />
            )}
          </div>

          {historySubTab === 'sales' ? (
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
              {filteredSalesHistory.length === 0 ? (
                <div className="py-12 text-center text-xs text-stone-400 dark:text-stone-500">
                  لا توجد فواتير مطابقة
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/40 text-xs text-stone-500 dark:text-stone-400">
                        <th className="text-right py-3 px-4 font-semibold">رقم الفاتورة</th>
                        <th className="text-right py-3 px-4 font-semibold">الأصناف</th>
                        <th className="text-right py-3 px-4 font-semibold">الدفع</th>
                        <th className="text-right py-3 px-4 font-semibold">التاريخ</th>
                        <th className="text-left py-3 px-4 font-semibold">الإجمالي</th>
                        <th className="text-left py-3 px-4 font-semibold">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                      {filteredSalesHistory.slice(0, 100).map((sale) => (
                        <tr
                          key={sale.id}
                          className={
                            sale.voided
                              ? 'bg-red-50/40 dark:bg-red-950/20 text-stone-400 dark:text-stone-500 line-through'
                              : 'hover:bg-stone-50 dark:hover:bg-stone-800/40'
                          }
                        >
                          <td className="py-2.5 px-4 font-num font-bold text-stone-900 dark:text-stone-100">
                            #{sale.receiptNo}
                            {sale.voided && (
                              <span className="text-[11px] text-red-600 dark:text-red-400 font-sans mr-1.5 no-underline">
                                ملغاة
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-xs text-stone-700 dark:text-stone-300 max-w-xs truncate">
                            {sale.items
                              .map((i) =>
                                i.mode === 'weight' && i.weightGrams
                                  ? `${i.name}${i.roast ? ` (${i.roast})` : ''} ${formatWeightGrams(i.weightGrams)}`
                                  : `${i.name}${i.note ? ` (سكر ${i.note})` : ''} ×${i.qty}`
                              )
                              .join('، ')}
                            {sale.customerName ? ` — ${sale.customerName}` : ''}
                            {!!sale.tableBillEditHistory?.length && <details className="mt-1 not-italic"><summary className="cursor-pointer text-[10px] font-semibold text-amber-800 dark:text-amber-300">سجل تعديلات فاتورة الترابيزة ({sale.tableBillEditHistory.length})</summary><ol className="mt-1 space-y-0.5 whitespace-normal text-[10px] text-stone-500">{sale.tableBillEditHistory.map((edit) => <li key={edit.id}>{formatDateTime(edit.editedAt)} — <b>{edit.actorName}</b>: {edit.details}</li>)}</ol></details>}
                          </td>
                          <td className="py-2.5 px-4 text-xs font-semibold text-stone-800 dark:text-stone-200">
                            {sale.paymentBreakdown ? (['cash', 'vodafone', 'instapay'] as const).filter((method) => getSaleTenderAmounts(sale)[method] > 0).map((method) => `${paymentMethodLabel(method)} ${formatCurrency(getSaleTenderAmounts(sale)[method])}`).join(' · ') : paymentMethodLabel(sale.paymentMethod)}
                          </td>
                          <td className="py-2.5 px-4 text-xs font-num text-stone-500 dark:text-stone-400 whitespace-nowrap">
                            {formatDateTime(sale.timestamp)}
                          </td>
                          <td className="py-2.5 px-4 text-left font-num font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">
                            {formatCurrency(sale.total)}
                          </td>
                          <td className="py-2.5 px-4 text-left whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onPrintSale(sale)}
                                className="p-1.5 rounded border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                                title="إعادة طباعة الفاتورة"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {sale.voided && <div className="mt-1 max-w-xs text-[10px] text-red-700 dark:text-red-300 no-underline">سبب: {sale.voidReason || 'غير مسجل'} · بواسطة {sale.voidedByName || 'غير معروف'} · {sale.voidedAt ? formatDateTime(sale.voidedAt) : ''}</div>}
                              {permissions.canVoidSales && !sale.voided && (
                                <button
                                  type="button"
                                  onClick={() => setEditingSaleId(sale.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 text-[11px] font-semibold cursor-pointer"
                                  title="تعديل أصناف وأسعار الفاتورة"
                                >
                                  <Pencil className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                                  <span>تعديل</span>
                                </button>
                              )}
                              {permissions.canVoidSales && !sale.voided && (
                                <button
                                  type="button"
                                  onClick={() => { setVoidingSaleId(sale.id); setVoidReasonDraft(''); }}
                                  className="px-2 py-1 rounded border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-[11px] font-semibold cursor-pointer"
                                  title="سيطلب منك النظام تسجيل سبب الإلغاء"
                                >
                                  إلغاء ومرتجع
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
              {state.closures.length === 0 ? (
                <div className="py-12 text-center text-xs text-stone-400 dark:text-stone-500">
                  لم يتم تسجيل أي تقفيل يومي بعد
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/40 text-xs text-stone-500 dark:text-stone-400">
                        <th className="text-right py-3 px-4 font-semibold">تاريخ التقفيل</th>
                        <th className="text-left py-3 px-4 font-semibold">المبيعات</th>
                        <th className="text-left py-3 px-4 font-semibold">المصروفات</th>
                        <th className="text-left py-3 px-4 font-semibold">صافي الدرج</th>
                        <th className="text-left py-3 px-4 font-semibold">الفرق</th>
                        <th className="text-left py-3 px-4 font-semibold">صافي الربح</th>
                        <th className="text-center py-3 px-3 font-semibold">طباعة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                      {state.closures.map((c) => (
                        <tr key={c.id} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                          <td className="py-2.5 px-4 text-xs font-num text-stone-700 dark:text-stone-300">
                            {formatDateTime(c.closedAt)}
                          </td>
                          <td className="py-2.5 px-4 text-left font-num font-bold text-stone-900 dark:text-stone-100">
                            {formatCurrency(c.totalSales)}
                          </td>
                          <td className="py-2.5 px-4 text-left font-num text-red-700 dark:text-red-400">
                            -{formatCurrency(c.totalExpenses)}
                          </td>
                          <td className="py-2.5 px-4 text-left font-num font-semibold text-stone-900 dark:text-stone-100">
                            {formatCurrency(c.actualDrawerCash)}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-left font-num font-bold ${
                              c.drawerDiff < 0
                                ? 'text-red-600 dark:text-red-400'
                                : c.drawerDiff > 0
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {c.drawerDiff >= 0
                              ? `+${formatCurrency(c.drawerDiff)}`
                              : formatCurrency(c.drawerDiff)}
                          </td>
                          <td className="py-2.5 px-4 text-left font-num font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(c.estimatedProfit)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => onPrintClosure(c)}
                              className="p-1.5 rounded border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SECURITY, SHOP INFO & BACKUP */}
      {adminTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={handleSaveCredentials}
            className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
              <ShieldCheck className="w-5 h-5 text-amber-700 dark:text-amber-400" />
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  اسم المستخدم وكلمة مرور الإدارة
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  حدد بيانات الدخول الخاصة بك لحماية الأسعار والتقارير
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                اسم المستخدم الجديد
              </label>
              <input
                type="text"
                value={newAdminUser}
                onChange={(e) => setNewAdminUser(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  كلمة المرور الجديدة
                </label>
                <input
                  type="password"
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  placeholder="اكتب كلمة المرور"
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  تأكيد كلمة المرور
                </label>
                <input
                  type="password"
                  value={confirmAdminPass}
                  onChange={(e) => setConfirmAdminPass(e.target.value)}
                  placeholder="أعد كتابة كلمة المرور"
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-sm font-bold cursor-pointer"
            >
              حفظ بيانات الدخول الجديدة
            </button>
          </form>

          <form
            onSubmit={handleSaveShopInfo}
            className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-3.5"
          >
            <div className="border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                بيانات المحل والفاتورة المطبوعة
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                تظهر أعلى وأسفل بون الكاشير وورقة تقفيل اليوم
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                اسم المحل
              </label>
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  الوصف المختصر
                </label>
                <input
                  type="text"
                  value={shopSubtitle}
                  onChange={(e) => setShopSubtitle(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  رقم تليفون المحل
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm font-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  جملة أسفل الفاتورة
                </label>
                <input
                  type="text"
                  value={receiptFooter}
                  onChange={(e) => setReceiptFooter(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2">حد الخصم المسموح للكاشير (%)<input type="number" min="0" max="100" step="0.5" value={discountLimitStr} onChange={(e)=>setDiscountLimitStr(e.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 p-2 text-sm" /></label><label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  حد تنبيه أكواب الثلج
                </label>
                <input
                  type="number"
                  min="0"
                  value={minPlasticCupsStr}
                  onChange={(e) => setMinPlasticCupsStr(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm font-num"
                />
              </div>
            </div>

            <div className="border-t border-stone-200 dark:border-stone-800 pt-3 space-y-3">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-600" />
                <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100">تقرير تقفيل اليوم على واتساب</h4>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">رقم واتساب المستلم</label>
                <input type="tel" dir="ltr" value={whatsappReportPhone} onChange={(e) => setWhatsappReportPhone(e.target.value)} placeholder="01149026976" className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm font-num" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">قالب الرسالة</label>
                <textarea rows={7} value={whatsappReportTemplate} onChange={(e) => setWhatsappReportTemplate(e.target.value)} className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-stone-900 dark:text-stone-100 px-3 py-2 text-sm" />
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">المتغيرات المتاحة: {'{{shopName}} {{date}} {{salesCount}} {{totalSales}} {{cashSales}} {{vodafoneSales}} {{instapaySales}} {{creditSales}} {{expenses}} {{expectedCash}} {{actualCash}} {{drawerDiff}} {{profit}} {{notes}}'}</p>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-amber-700 dark:bg-amber-600 hover:bg-amber-800 dark:hover:bg-amber-500 text-white dark:text-stone-950 text-sm font-bold cursor-pointer"
            >
              حفظ بيانات المحل
            </button>
          </form>

          <section className="lg:col-span-2 bg-white dark:bg-stone-900 border border-emerald-200 dark:border-emerald-900 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">نسخ احتياطي تلقائي يومي على هذا الجهاز</h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                  يحفظ البرنامج نسخة محلية عند تشغيله وبعد كل فاتورة فور إتمامها، وكذلك بعد تغييرات البيانات. يحتفظ بآخر 30 يوماً ولا يحتاج إنترنت.
                </p>
              </div>
              {window.bunnDesktop?.isDesktop && (
                <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                  {automaticBackups.length ? `آخر نسخة: ${automaticBackups[0].fileName.replace(/^auto-/, '').replace(/\.json$/, '')}` : 'سيتم حفظ أول نسخة تلقائياً'}
                </span>
              )}
            </div>

            {window.bunnDesktop?.isDesktop ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={automaticBackupBusy} onClick={() => void handleCreateAutomaticBackup()} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed">
                    <HardDriveDownload className="w-4 h-4" />
                    <span>حفظ نسخة الآن</span>
                  </button>
                  <button type="button" onClick={() => void handleOpenAutomaticBackupFolder()} className="inline-flex items-center gap-2 rounded-lg border border-stone-300 dark:border-stone-700 px-3.5 py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer">
                    <FolderOpen className="w-4 h-4" />
                    <span>فتح مجلد النسخ</span>
                  </button>
                  <button type="button" onClick={() => void refreshAutomaticBackups()} className="rounded-lg border border-stone-300 dark:border-stone-700 px-3.5 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer">تحديث القائمة</button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select value={selectedAutomaticBackup} onChange={(e) => setSelectedAutomaticBackup(e.target.value)} disabled={!automaticBackups.length} className="min-w-[230px] flex-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-xs text-stone-800 dark:text-stone-100">
                    {automaticBackups.length ? automaticBackups.map((backup) => (
                      <option key={backup.fileName} value={backup.fileName}>
                        {backup.fileName.replace(/^auto-/, '').replace(/\.json$/, '')} — {(backup.sizeBytes / 1024).toFixed(0)} KB
                      </option>
                    )) : <option value="">لا توجد نسخ تلقائية بعد</option>}
                  </select>
                  <button type="button" disabled={!selectedAutomaticBackup || automaticBackupBusy} onClick={() => void handleRestoreAutomaticBackup()} className="inline-flex items-center gap-2 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed">
                    <Upload className="w-4 h-4" />
                    <span>استعادة النسخة المختارة</span>
                  </button>
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">النسخ محفوظة محلياً داخل مجلد بيانات التطبيق على قرص النظام. استعادة نسخة تستبدل البيانات الحالية، وسيظهر تأكيد قبل الاستبدال.</p>
              </div>
            ) : (
              <p className="rounded-lg bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-200">
                النسخ التلقائي إلى مجلد Windows يعمل داخل نسخة التطبيق المثبتة فقط. في المتصفح استخدم أزرار التصدير والاستعادة اليدوية أدناه.
              </p>
            )}
          </section>

          <div className="lg:col-span-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                النسخ الاحتياطي واستعادة البيانات
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                احفظ نسخة من كل الأصناف والمخزن والحسابات على جهازك، أو استرجعها في أي وقت.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 text-white dark:text-stone-950 text-xs font-bold hover:bg-stone-800 dark:hover:bg-amber-500 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>تصدير نسخة احتياطية</span>
              </button>

              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 text-xs font-bold cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>استعادة نسخة</span>
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleUploadBackup}
                  className="hidden"
                />
              </label>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>ضبط المصنع</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onResetAllData();
                      setConfirmReset(false);
                      flash('تمت إعادة ضبط النظام للبيانات الافتراضية');
                    }}
                    className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                  >
                    تأكيد المسح والضبط
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              )}
            </div>
          </div>

          <AppUpdateSection
            settings={state.settings}
            onUpdateSettings={onUpdateSettings}
            onExportBackup={handleDownloadBackup}
            onUploadBackup={handleUploadBackup}
            onNotify={flash}
          />
        </div>
      )}

      {editingCategory && (
        <CategoryEditorModal
          category={editingCategory}
          products={state.products}
          isAdminUnlocked={isAdminUnlocked}
          onVerifyAdmin={onVerifyAdmin}
          onUpdateCategory={onUpdateCategory}
          onAddProduct={onAddProduct}
          onUpdateProduct={onUpdateProduct}
          onMoveProductOrder={onMoveProductOrder}
          onDeleteProduct={onDeleteProduct}
          onClose={() => setEditingCategoryId(null)}
        />
      )}

      {voidingSaleId && (() => {
        const saleToVoid = state.sales.find((sale) => sale.id === voidingSaleId);
        if (!saleToVoid) return null;
        return <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="void-sale-title"><div className="w-full max-w-md rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-5 shadow-xl space-y-4"><div><h3 id="void-sale-title" className="text-base font-bold text-red-700 dark:text-red-300">إلغاء الفاتورة #{saleToVoid.receiptNo}</h3><p className="mt-1 text-xs text-stone-500 dark:text-stone-400">سبب الإلغاء إلزامي، وسيُحفظ في سجل الفاتورة ويظهر عند طباعتها.</p></div><label className="block text-xs font-semibold text-stone-700 dark:text-stone-200">سبب الإلغاء<textarea autoFocus value={voidReasonDraft} onChange={(event) => setVoidReasonDraft(event.target.value)} rows={3} maxLength={500} placeholder="اكتب سبب إلغاء الفاتورة..." className="mt-1.5 w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm text-stone-900 dark:text-stone-100" /></label><div className="flex justify-end gap-2"><button type="button" onClick={() => { setVoidingSaleId(null); setVoidReasonDraft(''); }} className="rounded-lg border border-stone-300 dark:border-stone-700 px-4 py-2 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-stone-800">رجوع</button><button type="button" disabled={!voidReasonDraft.trim()} onClick={confirmVoidSale} className="rounded-lg bg-red-700 px-4 py-2 text-xs font-bold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40">تأكيد الإلغاء وردّ المخزون</button></div></div></div>;
      })()}

      {editingSaleId &&
        (() => {
          const targetSale = state.sales.find((s) => s.id === editingSaleId);
          if (!targetSale) return null;
          return (
            <EditSaleModal
              sale={targetSale}
              categories={state.categories}
              products={state.products}
              customers={state.customers}
              onSave={(id, updates) => {
                const updated = onUpdateSale(id, updates);
                if (updated) {
                  flash(`تم تعديل الفاتورة #${updated.receiptNo} وتسوية المخزون بنجاح`);
                }
                return updated;
              }}
              onPrintSale={onPrintSale}
              onClose={() => setEditingSaleId(null)}
            />
          );
        })()}
    </div>
  );
};
