export type CategoryMode = 'weight' | 'drink' | 'fridge';

export type RoastLevel = 'فاتح' | 'وسط' | 'غامق';

export type PaymentMethod = 'cash' | 'vodafone' | 'instapay' | 'credit';

export type ActiveTab = 'pos' | 'tables' | 'inventory' | 'expenses' | 'credit' | 'closure' | 'admin';
export type ServiceMode = 'lounge' | 'outdoor' | 'takeaway';
export type ImmediatePaymentMethod = 'cash' | 'vodafone' | 'instapay';

export interface UserPermissions {
  canSell: boolean;
  canInventory: boolean;
  canExpenses: boolean;
  canCredit: boolean;
  canCloseShift: boolean;
  canViewReports: boolean;
  canViewCosts: boolean;
  canManagePrices: boolean;
  canManageSettings: boolean;
  canManageUsers: boolean;
  canVoidSales: boolean;
  canApplyDiscount: boolean;
  canViewAttendance: boolean;
  canManageAttendance: boolean;
}

export interface PosUser {
  id: string;
  displayName: string;
  username: string;
  email?: string;
  password: string;
  /** Existing saved accounts default to login-enabled; manual staff have no credentials. */
  loginEnabled?: boolean;
  active: boolean;
  isOwner?: boolean;
  permissions: UserPermissions;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  mode: CategoryMode;
  order: number;
}

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  /** For mode === 'weight', price is per 1 KG. For drink/fridge, price is per 1 unit. */
  price: number;
  /** Cost price per 1 KG (weight) or per 1 unit (drink/fridge) for profit calculation. */
  costPrice: number;
  /** Optional roast options for weight-based coffee products */
  roastLevels?: RoastLevel[];
  /** Serving areas where a product is available; absent means no area restriction (e.g. non-drinks). */
  serviceModes?: ServiceMode[];
  /** Current stock in kilograms (for mode === 'weight') */
  stockKg?: number;
  /** Minimum stock threshold in kg for low-stock warning */
  minStockKg?: number;
  /** Current stock in single bottles/cans (for mode === 'fridge') */
  stockUnits?: number;
  /** Minimum stock threshold in single units */
  minStockUnits?: number;
  /** Number of units per shrink/carton/pallet (for mode === 'fridge') */
  unitsPerPack?: number;
  /** Arabic label for the bulk pack, e.g. 'شرنك' or 'بالتة' or 'كرتونة' */
  packLabel?: string;
  /** Optional barcode string for USB barcode scanner */
  barcode?: string;
  /** Special flag for the Ice Cup button in Fridge category */
  isIceCup?: boolean;
  /** Display sort order within its category on the POS screen */
  order?: number;
  active: boolean;
}

export interface CartItem {
  id: string;
  productId: string;
  categoryId: string;
  name: string;
  mode: CategoryMode;
  roast?: RoastLevel;
  /** Weight in grams (only for mode === 'weight') */
  weightGrams?: number;
  /** Quantity of items/bags */
  qty: number;
  /** Price per single line unit (for weight: price of the specific weightGrams; for drink/fridge: unit price) */
  unitPrice: number;
  /** Total cost for this line (qty * cost) */
  costTotal: number;
  /** Total revenue for this line */
  lineTotal: number;
  isIceCup?: boolean;
  note?: string;
  grind?: string;
  serviceMode?: ServiceMode;
}

export interface TablePayment {
  id: string;
  amount: number;
  method: ImmediatePaymentMethod;
  paidAt: string;
  paidById?: string;
  paidByName?: string;
  payerName?: string;
}

export interface TableBillShare {
  id: string;
  name: string;
  amount: number;
}

export interface TableBillEdit {
  id: string;
  editedAt: string;
  actorId: string;
  actorName: string;
  action: 'add_item' | 'edit_item' | 'remove_item' | 'split_items';
  itemName: string;
  details: string;
}

export interface TableBill {
  id: string;
  name: string;
  items: CartItem[];
  payments: TablePayment[];
  shares?: TableBillShare[];
  /** Optional for legacy bills; preserved in finalized sale history. */
  editHistory?: TableBillEdit[];
}

export interface TableBillDeletion {
  id: string;
  deletedAt: string;
  deletedById: string;
  deletedByName: string;
  billName: string;
  itemCount: number;
  total: number;
  paidTotal: number;
}

export interface CafeTable {
  id: string;
  number: number;
  status: 'available' | 'active' | 'reserved' | 'cleaning';
  serviceMode?: 'lounge' | 'outdoor';
  guestCount?: number;
  customerName?: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  openedAt?: string;
  bills: TableBill[];
  /** Minimal local audit trail; deleted bill contents are not retained. */
  billDeletionHistory?: TableBillDeletion[];
}

export interface CompleteSaleInput {
  items: CartItem[];
  paymentMethod: PaymentMethod;
  customerId?: string;
  tableBillEditHistory?: TableBillEdit[];
  paidNow?: number;
  downPaymentMethod?: ImmediatePaymentMethod;
  discount?: number;
  discountApproverUsername?: string;
  discountApproverPassword?: string;
  paymentBreakdown?: Partial<Record<ImmediatePaymentMethod, number>>;
  serviceMode?: ServiceMode;
  tableNumber?: number;
}

export interface SaleRecord {
  id: string;
  receiptNo: number;
  timestamp: string;
  items: CartItem[];
  tableBillEditHistory?: TableBillEdit[];
  total: number;
  totalCost: number;
  paymentMethod: PaymentMethod;
  /** Amount paid immediately (for non-credit = total; for credit = partial down payment or 0) */
  paidNow: number;
  /** Payment method of the partial down payment on a credit sale */
  downPaymentMethod?: 'cash' | 'vodafone' | 'instapay';
  /** Remaining credit added to customer balance */
  creditRemaining: number;
  customerId?: string;
  customerName?: string;
  discount?: number;
  discountApprovedById?: string;
  discountApprovedByName?: string;
  discountApprovedAt?: string;
  voidReason?: string;
  voidedById?: string;
  voidedByName?: string;
  voidedAt?: string;
  note?: string;
  shiftId: string;
  voided?: boolean;
  createdBy?: string;
  createdById?: string;
  paymentBreakdown?: Partial<Record<ImmediatePaymentMethod, number>>;
  serviceMode?: ServiceMode;
  tableNumber?: number;
}

export interface ExpenseRecord {
  id: string;
  timestamp: string;
  category: string;
  description: string;
  amount: number;
  shiftId: string;
  createdBy?: string;
  createdById?: string;
}

export interface CreditCustomer {
  id: string;
  name: string;
  phone: string;
  notes: string;
  balance: number;
  createdAt: string;
}

export interface CreditTransaction {
  id: string;
  customerId: string;
  timestamp: string;
  type: 'charge' | 'payment';
  amount: number;
  paymentMethod?: 'cash' | 'vodafone' | 'instapay';
  note: string;
  receiptNo?: number;
  shiftId: string;
  createdBy?: string;
  createdById?: string;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  revenue: number;
  count: number;
}

export interface CashDrawerCloseout {
  id: string;
  shiftId: string;
  attendanceId?: string;
  openedAt: string;
  closedAt: string;
  openingCash: number;
  cashSales: number;
  creditDownPaymentsCash: number;
  creditCashCollections: number;
  expenses: number;
  expectedCash: number;
  countedCash: number;
  difference: number;
  closedById: string;
  closedByName: string;
  notes?: string;
}

export interface DayClosure {
  id: string;
  shiftId: string;
  openedAt: string;
  closedAt: string;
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
  actualDrawerCash: number;
  drawerDiff: number;
  totalSales: number;
  totalCost: number;
  estimatedProfit: number;
  salesCount: number;
  expensesCount: number;
  categoryBreakdown: CategoryBreakdownItem[];
  notes?: string;
  createdBy?: string;
  createdById?: string;
  openedById?: string;
  openedByName?: string;
  closedById?: string;
  closedByName?: string;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  userName: string;
  loggedInAt: string;
  loggedOutAt?: string;
  shiftId: string;
  startedById: string;
  startedByName: string;
  closedById?: string;
  closedByName?: string;
}

export interface ShopSettings {
  shopName: string;
  shopSubtitle: string;
  address?: string;
  phone: string;
  receiptHeaderNote?: string;
  receiptFooter: string;
  receiptWidth?: '80mm' | '58mm';
  receiptShowPhone?: boolean;
  receiptShowAddress?: boolean;
  receiptShowShopSubtitle?: boolean;
  receiptShowInvoiceNo?: boolean;
  receiptShowDate?: boolean;
  receiptShowPaymentMethod?: boolean;
  receiptShowCustomer?: boolean;
  receiptShowUnitPrices?: boolean;
  receiptShowRoastAndNotes?: boolean;
  receiptShowDiscount?: boolean;
  receiptShowFooter?: boolean;
  receiptInvoiceTitle?: string;
  receiptFontFamily?: 'Tahoma' | 'IBM Plex Sans Arabic' | 'Cairo' | 'Tajawal' | 'Segoe UI' | 'Arial' | 'Courier New';
  receiptFontWeight?: 'normal' | 'bold';
  receiptFontScale?: number;
  receiptTitleSize?: number;
  receiptBodySize?: number;
  receiptTotalSize?: number;
  receiptMetaSize?: number;
  receiptLineHeight?: number;
  receiptPaddingX?: number;
  receiptDividerStyle?: 'dashed' | 'solid' | 'dotted';
  receiptHeaderAlign?: 'center' | 'right';
  receiptLogoHeight?: number;
  receiptBottomFeed?: number;
  logoDataUrl?: string;
  logoRemoved?: boolean;
  logoInAppBg?: boolean;
  logoBgOpacity?: number;
  logoBgSize?: number;
  logoInReceiptHeader?: boolean;
  logoInReceiptBg?: boolean;
  logoReceiptBgOpacity?: number;
  /** Render thermal receipts as high-DPI monochrome image to prevent Arabic '????' on thermal drivers */
  printAsImage?: boolean;
  /** Print immediately without Windows print dialog when running inside the Windows .exe app */
  silentPrint?: boolean;
  /** Selected Windows printer name (empty = Windows default printer) */
  printerName?: string;
  /** Number of receipt copies to print (1 or 2) */
  receiptCopies?: number;
  /** Optional direct download URL for the latest Windows .exe installer */
  exeDownloadUrl?: string;
  adminUsername: string;
  adminPassword: string;
  adminConfigured: boolean;
  plasticCupsStock: number;
  minPlasticCups: number;
  openingCash: number;
  currentShiftId: string;
  currentShiftOpenedAt: string;
  currentShiftOpenedById?: string;
  currentShiftOpenedByName?: string;
  cashierDiscountMaxPercent: number;
  nextReceiptNo: number;
  expenseCategories: string[];
  whatsappReportPhone: string;
  whatsappReportTemplate: string;
}

export interface DesktopPrinterInfo {
  name: string;
  displayName: string;
  isDefault: boolean;
}

export interface DesktopPrintOptions {
  silent: boolean;
  deviceName?: string;
  copies?: number;
}

export interface DesktopImagePrintOptions {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
  silent: boolean;
  deviceName?: string;
  copies?: number;
}

export interface DesktopBackupFile {
  fileName: string;
  modifiedAt: string;
  sizeBytes: number;
}

export interface DesktopBackupResult {
  ok: boolean;
  error?: string;
  fileName?: string;
}

export interface BunnDesktopBridge {
  isDesktop: boolean;
  getPrinters: () => Promise<DesktopPrinterInfo[]>;
  printReceipt: (options: DesktopPrintOptions) => Promise<{ ok: boolean; error?: string }>;
  printReceiptImage: (options: DesktopImagePrintOptions) => Promise<{ ok: boolean; error?: string }>;
  saveAutomaticBackup: (json: string) => Promise<DesktopBackupResult>;
  listAutomaticBackups: () => Promise<DesktopBackupFile[]>;
  readAutomaticBackup: (fileName: string) => Promise<{ ok: boolean; content?: string; error?: string }>;
  openAutomaticBackupFolder: () => Promise<{ ok: boolean; error?: string }>;
}

declare global {
  interface Window {
    bunnDesktop?: BunnDesktopBridge;
  }
}

export interface PosState {
  users: PosUser[];
  categories: Category[];
  products: Product[];
  sales: SaleRecord[];
  expenses: ExpenseRecord[];
  customers: CreditCustomer[];
  creditTransactions: CreditTransaction[];
  closures: DayClosure[];
  attendance: AttendanceRecord[];
  cashDrawerCloseouts: CashDrawerCloseout[];
  tables: CafeTable[];
  settings: ShopSettings;
}
