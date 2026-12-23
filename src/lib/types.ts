export interface ShopProfile {
  shopName: string;
  ownerName: string;
  phone: string;
  address: string;
  currency: string;
  timezone: string;
  financialYearStart: string;
}

export interface AppState {
  setupComplete: boolean;
  authenticated: boolean;
  shop: ShopProfile | null;
  user: { id: string; username: string; displayName: string; role: string } | null;
  theme: 'light' | 'dark';
  storage: 'sqlite' | 'browser-preview';
}

export interface SetupInput {
  shopName: string;
  ownerName: string;
  phone: string;
  address: string;
  currency: string;
  financialYearStart: string;
  adminUsername: string;
  adminPassword: string;
  openingCashPaisa: number;
  openingBankPaisa: number;
}

export interface DashboardSummary {
  todaySalesPaisa: number;
  todayPurchasesPaisa: number;
  todayGrossProfitPaisa: number;
  todayNetProfitPaisa: number;
  totalExpensesPaisa: number;
  cashInHandPaisa: number;
  bankBalancePaisa: number;
  customerReceivablesPaisa: number;
  supplierPayablesPaisa: number;
  inventory: {
    total: number;
    available: number;
    sold: number;
    reserved: number;
    defective: number;
    purchaseValuePaisa: number;
    estimatedSellingValuePaisa: number;
  };
  monthly: { month: string; salesPaisa: number; purchasesPaisa: number; profitPaisa: number }[];
  expenseBreakdown: { category: string; amountPaisa: number }[];
  bestBrands: { brand: string; units: number }[];
  recentSales: { id: string; invoiceNo: string; customer: string; totalPaisa: number; date: string }[];
  recentPurchases: { id: string; invoiceNo: string; supplier: string; totalPaisa: number; date: string }[];
  lowStock: { product: string; quantity: number }[];
  outstandingCustomers: { customer: string; balancePaisa: number }[];
}

export interface SearchResult {
  kind: 'handset' | 'product' | 'customer' | 'supplier';
  id: string;
  title: string;
  subtitle: string;
}

export interface Brand {
  id: string;
  name: string;
  isActive: boolean;
  productCount: number;
}

export type ProductCategory =
  | 'new_mobile' | 'used_mobile' | 'refurbished_mobile'
  | 'accessory' | 'tablet' | 'feature_phone';

export interface Product {
  id: string;
  brandId: string | null;
  brandName: string;
  name: string;
  model: string;
  category: ProductCategory;
  ram: string;
  storage: string;
  color: string;
  condition: 'new' | 'used' | 'refurbished';
  description: string;
  barcode: string;
  warrantyInfo: string;
  trackImei: boolean;
  quantityOnHand: number;
  reorderLevel: number;
  defaultPurchasePaisa: number;
  defaultSellingPaisa: number;
  avgCostPaisa: number;
  isActive: boolean;
  totalHandsets: number;
  availableHandsets: number;
  soldHandsets: number;
  reservedHandsets: number;
  defectiveHandsets: number;
  stockValuePaisa: number;
  estimatedSellingValuePaisa: number;
}

export interface ProductInput {
  id?: string;
  brandId: string | null;
  name: string;
  model: string;
  category: ProductCategory;
  ram: string;
  storage: string;
  color: string;
  condition: 'new' | 'used' | 'refurbished';
  description: string;
  barcode: string;
  warrantyInfo: string;
  trackImei: boolean;
  openingQuantity: number;
  reorderLevel: number;
  defaultPurchasePaisa: number;
  defaultSellingPaisa: number;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  kind: string;
  quantityDelta: number;
  referenceType: string;
  createdAt: string;
}

export interface InventoryOverview {
  brands: Brand[];
  products: Product[];
  movements: StockMovement[];
  totals: {
    activeBrands: number;
    productCount: number;
    accessoryUnits: number;
    lowStockCount: number;
    stockValuePaisa: number;
    estimatedSellingValuePaisa: number;
    totalHandsets: number;
    availableHandsets: number;
  };
}

export interface StockAdjustmentInput {
  productId: string;
  quantityDelta: number;
  reason: 'opening' | 'correction_in' | 'correction_out' | 'damaged';
  note: string;
}

export type HandsetStatus =
  | 'in_stock' | 'reserved' | 'sold' | 'returned' | 'defective' | 'under_repair';

export interface Handset {
  id: string;
  productId: string;
  productName: string;
  brandName: string;
  variant: string;
  imei1: string;
  imei2: string;
  serialNumber: string;
  status: HandsetStatus;
  purchasePricePaisa: number;
  additionalCostPaisa: number;
  totalCostPaisa: number;
  sellingPricePaisa: number;
  expectedProfitPaisa: number;
  supplierId: string | null;
  supplierName: string;
  purchaseId: string | null;
  purchaseDate: string;
  saleId: string | null;
  warrantyExpiry: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface HandsetInput {
  id?: string;
  productId: string;
  imei1: string;
  imei2: string;
  serialNumber: string;
  status: HandsetStatus;
  purchasePricePaisa: number;
  additionalCostPaisa: number;
  sellingPricePaisa: number;
  purchaseDate: string;
  warrantyExpiry: string;
  notes: string;
}

export interface HandsetHistoryEvent {
  id: string;
  kind: string;
  title: string;
  description: string;
  date: string;
}

export interface HandsetDetail {
  handset: Handset;
  history: HandsetHistoryEvent[];
}

export interface HandsetOverview {
  handsets: Handset[];
  products: Product[];
  totals: {
    total: number;
    inStock: number;
    reserved: number;
    sold: number;
    returned: number;
    defective: number;
    underRepair: number;
    stockValuePaisa: number;
    estimatedSellingValuePaisa: number;
  };
}

export type PaymentMethod = 'cash' | 'bank' | 'easypaisa' | 'jazzcash';

export interface Supplier {
  id: string;
  name: string;
  company: string;
  phone: string;
  address: string;
  openingBalancePaisa: number;
  balancePaisa: number;
  totalPurchasesPaisa: number;
  totalPaidPaisa: number;
  notes: string;
  isActive: boolean;
}

export interface SupplierInput {
  id?: string;
  name: string;
  company: string;
  phone: string;
  address: string;
  openingBalancePaisa: number;
  notes: string;
}

export interface SupplierLedgerEntry {
  id: string;
  date: string;
  kind: 'opening' | 'purchase' | 'payment';
  reference: string;
  description: string;
  debitPaisa: number;
  creditPaisa: number;
  balancePaisa: number;
}

export interface SupplierDetail {
  supplier: Supplier;
  ledger: SupplierLedgerEntry[];
  purchases: Purchase[];
}

export interface PurchaseItem {
  id: string;
  productId: string;
  productName: string;
  handsetId: string | null;
  imei1: string;
  imei2: string;
  serialNumber: string;
  quantity: number;
  unitPricePaisa: number;
  lineTotalPaisa: number;
}

export interface Purchase {
  id: string;
  invoiceNo: string;
  supplierInvoiceNo: string;
  supplierId: string;
  supplierName: string;
  date: string;
  subtotalPaisa: number;
  discountPaisa: number;
  additionalCostPaisa: number;
  taxPaisa: number;
  totalPaisa: number;
  paidPaisa: number;
  balancePaisa: number;
  status: string;
  notes: string;
  itemCount: number;
  handsetCount: number;
}

export interface PurchaseDetail {
  purchase: Purchase;
  items: PurchaseItem[];
}

export interface PurchaseLineInput {
  productId: string;
  quantity: number;
  unitPricePaisa: number;
  imei1: string;
  imei2: string;
  serialNumber: string;
  additionalCostPaisa: number;
  sellingPricePaisa: number;
}

export interface PurchaseInput {
  supplierId: string;
  supplierInvoiceNo: string;
  date: string;
  discountPaisa: number;
  additionalCostPaisa: number;
  taxPaisa: number;
  paidPaisa: number;
  paymentMethod: PaymentMethod;
  notes: string;
  lines: PurchaseLineInput[];
}

export interface PurchaseOverview {
  suppliers: Supplier[];
  purchases: Purchase[];
  products: Product[];
  totals: {
    purchaseCount: number;
    totalPurchasesPaisa: number;
    totalPaidPaisa: number;
    totalPayablePaisa: number;
    supplierCount: number;
  };
}

export interface SupplierPaymentInput {
  supplierId: string;
  purchaseId?: string;
  amountPaisa: number;
  method: PaymentMethod;
  date: string;
  reference: string;
  notes: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  cnic: string;
  address: string;
  openingBalancePaisa: number;
  balancePaisa: number;
  totalSalesPaisa: number;
  totalPaidPaisa: number;
  notes: string;
  isActive: boolean;
}

export interface CustomerInput {
  id?: string;
  name: string;
  phone: string;
  cnic: string;
  address: string;
  openingBalancePaisa: number;
  notes: string;
}

export interface CustomerLedgerEntry {
  id: string;
  date: string;
  kind: 'opening' | 'sale' | 'payment';
  reference: string;
  description: string;
  debitPaisa: number;
  creditPaisa: number;
  balancePaisa: number;
}

export interface CustomerDetail {
  customer: Customer;
  ledger: CustomerLedgerEntry[];
  sales: Sale[];
}

export interface SaleItem {
  id: string;
  productId: string;
  productName: string;
  handsetId: string | null;
  imei1: string;
  imei2: string;
  serialNumber: string;
  quantity: number;
  unitPricePaisa: number;
  unitCostPaisa: number;
  lineTotalPaisa: number;
  lineProfitPaisa: number;
}

export interface Sale {
  id: string;
  invoiceNo: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  date: string;
  subtotalPaisa: number;
  discountPaisa: number;
  taxPaisa: number;
  totalPaisa: number;
  costPaisa: number;
  grossProfitPaisa: number;
  paidPaisa: number;
  balancePaisa: number;
  status: string;
  notes: string;
  itemCount: number;
  handsetCount: number;
}

export interface SaleDetail {
  sale: Sale;
  items: SaleItem[];
  shop: ShopProfile | null;
}

export interface SaleLineInput {
  productId: string;
  handsetId?: string;
  quantity: number;
  unitPricePaisa: number;
}

export interface SaleInput {
  customerId: string | null;
  date: string;
  discountPaisa: number;
  taxPaisa: number;
  paidPaisa: number;
  paymentMethod: PaymentMethod;
  notes: string;
  lines: SaleLineInput[];
}

export interface SaleOverview {
  customers: Customer[];
  sales: Sale[];
  handsets: Handset[];
  products: Product[];
  totals: {
    saleCount: number;
    totalSalesPaisa: number;
    totalProfitPaisa: number;
    totalReceivablePaisa: number;
    customerCount: number;
  };
}

export interface CustomerPaymentInput {
  customerId: string;
  saleId?: string;
  amountPaisa: number;
  method: PaymentMethod;
  date: string;
  reference: string;
  notes: string;
}

export interface MoneyAccount {
  method: PaymentMethod;
  code: string;
  name: string;
  balancePaisa: number;
  totalInPaisa: number;
  totalOutPaisa: number;
}

export interface AccountLedgerEntry {
  id: string;
  date: string;
  voucherNo: string;
  sourceType: string;
  description: string;
  debitPaisa: number;
  creditPaisa: number;
  balancePaisa: number;
}

export interface PaymentRecord {
  id: string;
  direction: 'in' | 'out';
  partyType: string;
  partyId: string | null;
  partyName: string;
  saleId: string | null;
  purchaseId: string | null;
  invoiceNo: string;
  method: PaymentMethod;
  amountPaisa: number;
  date: string;
  reference: string;
  notes: string;
  createdAt: string;
}

export interface PaymentOverview {
  accounts: MoneyAccount[];
  payments: PaymentRecord[];
  customers: Customer[];
  suppliers: Supplier[];
  totals: {
    totalMoneyPaisa: number;
    totalInPaisa: number;
    totalOutPaisa: number;
    receivablePaisa: number;
    payablePaisa: number;
  };
}

export interface MoneyTransferInput {
  fromMethod: PaymentMethod;
  toMethod: PaymentMethod;
  amountPaisa: number;
  date: string;
  reference: string;
  notes: string;
}

export interface OwnerCapitalInput {
  kind: 'deposit' | 'withdrawal';
  method: PaymentMethod;
  amountPaisa: number;
  date: string;
  reference: string;
  notes: string;
}

export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';

export interface ChartAccount {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  isSystem: boolean;
  isActive: boolean;
  debitPaisa: number;
  creditPaisa: number;
  balancePaisa: number;
}

export interface AccountInput {
  code: string;
  name: string;
  type: AccountType;
}

export interface JournalLine {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  debitPaisa: number;
  creditPaisa: number;
  memo: string;
}

export interface JournalEntrySummary {
  id: string;
  voucherNo: string;
  date: string;
  sourceType: string;
  sourceId: string | null;
  description: string;
  status: string;
  reversalOfId: string | null;
  reversedById: string | null;
  totalDebitPaisa: number;
  totalCreditPaisa: number;
  lineCount: number;
  createdAt: string;
}

export interface JournalEntryDetail {
  entry: JournalEntrySummary;
  lines: JournalLine[];
}

export interface ManualJournalInput {
  date: string;
  description: string;
  lines: { accountCode: string; debitPaisa: number; creditPaisa: number; memo: string }[];
}

export interface StatementLine {
  code: string;
  name: string;
  amountPaisa: number;
}

export interface AccountingOverview {
  fromDate: string;
  toDate: string;
  accounts: ChartAccount[];
  journals: JournalEntrySummary[];
  trialBalance: {
    lines: (StatementLine & { debitPaisa: number; creditPaisa: number })[];
    totalDebitPaisa: number;
    totalCreditPaisa: number;
    differencePaisa: number;
  };
  profitAndLoss: {
    income: StatementLine[];
    expenses: StatementLine[];
    totalIncomePaisa: number;
    totalExpensesPaisa: number;
    netProfitPaisa: number;
  };
  balanceSheet: {
    assets: StatementLine[];
    liabilities: StatementLine[];
    equity: StatementLine[];
    totalAssetsPaisa: number;
    totalLiabilitiesPaisa: number;
    totalEquityPaisa: number;
    retainedEarningsPaisa: number;
    totalLiabilitiesAndEquityPaisa: number;
    differencePaisa: number;
  };
}

export interface ExpenseCategory {
  id: string;
  name: string;
  accountCode: string;
  isActive: boolean;
  totalPaisa: number;
}

export interface Expense {
  id: string;
  categoryId: string;
  categoryName: string;
  date: string;
  amountPaisa: number;
  method: PaymentMethod;
  description: string;
  status: string;
  createdAt: string;
}

export interface ExpenseInput {
  categoryId: string;
  date: string;
  amountPaisa: number;
  method: PaymentMethod;
  description: string;
}

export interface ExpenseOverview {
  categories: ExpenseCategory[];
  expenses: Expense[];
  totals: {
    totalPaisa: number;
    thisMonthPaisa: number;
    todayPaisa: number;
    count: number;
  };
}

export type ReturnCondition = 'returned' | 'defective' | 'in_stock';

export interface ReturnItem {
  id: string;
  productId: string;
  productName: string;
  handsetId: string | null;
  imei1: string;
  quantity: number;
  unitValuePaisa: number;
  unitCostPaisa: number;
  condition: string;
}

export interface ReturnRecord {
  id: string;
  returnNo: string;
  kind: 'sale_return' | 'purchase_return' | 'exchange';
  saleId: string | null;
  purchaseId: string | null;
  customerId: string | null;
  supplierId: string | null;
  partyName: string;
  invoiceNo: string;
  date: string;
  totalPaisa: number;
  refundPaisa: number;
  method: PaymentMethod;
  exchangeHandsetId: string | null;
  exchangeImei: string;
  exchangeProductName: string;
  exchangeNewPricePaisa: number;
  exchangePaidPaisa: number;
  status: string;
  notes: string;
  items: ReturnItem[];
}

export interface ReturnLineInput {
  productId: string;
  handsetId?: string;
  quantity: number;
  unitValuePaisa: number;
  condition: ReturnCondition;
}

export interface SaleReturnInput {
  saleId: string;
  date: string;
  refundPaisa: number;
  method: PaymentMethod;
  inspectionNote: string;
  notes: string;
  lines: ReturnLineInput[];
}

export interface PurchaseReturnInput {
  purchaseId: string;
  date: string;
  refundReceivedPaisa: number;
  method: PaymentMethod;
  notes: string;
  lines: ReturnLineInput[];
}

export interface ExchangeInput {
  saleId: string;
  oldHandsetId: string;
  newHandsetId: string;
  oldValuePaisa: number;
  newPricePaisa: number;
  paidPaisa: number;
  refundPaisa: number;
  method: PaymentMethod;
  condition: ReturnCondition;
  inspectionNote: string;
  date: string;
  notes: string;
}

export interface ReturnOverview {
  returns: ReturnRecord[];
  sales: Sale[];
  purchases: Purchase[];
  availableHandsets: Handset[];
  totals: {
    returnCount: number;
    saleReturnsPaisa: number;
    purchaseReturnsPaisa: number;
    exchanges: number;
    refundsPaisa: number;
  };
}

export interface ReportRow {
  label: string;
  sublabel: string;
  quantity: number;
  amountPaisa: number;
  profitPaisa: number;
}

export interface ReportOverview {
  fromDate: string;
  toDate: string;
  totals: {
    salesPaisa: number;
    purchasesPaisa: number;
    grossProfitPaisa: number;
    expensesPaisa: number;
    netProfitPaisa: number;
    saleCount: number;
    purchaseCount: number;
    returnsPaisa: number;
    inventoryValuePaisa: number;
    receivablePaisa: number;
    payablePaisa: number;
  };
  daily: { date: string; salesPaisa: number; purchasesPaisa: number; expensesPaisa: number }[];
  brandSales: ReportRow[];
  productSales: ReportRow[];
  customerBalances: ReportRow[];
  supplierBalances: ReportRow[];
  lowStock: ReportRow[];
  paymentMethods: ReportRow[];
  expenseCategories: ReportRow[];
}

export type WarrantyStatus = 'active' | 'claimed' | 'expired' | 'void';

export interface Warranty {
  id: string;
  handsetId: string | null;
  imei: string;
  productName: string;
  customerId: string | null;
  customerName: string;
  provider: string;
  startDate: string;
  expiryDate: string;
  status: WarrantyStatus;
  notes: string;
  daysRemaining: number;
}

export interface WarrantyInput {
  handsetId?: string;
  imei: string;
  customerId?: string;
  provider: string;
  startDate: string;
  expiryDate: string;
  notes: string;
}

export type RepairStatus = 'received' | 'in_progress' | 'waiting_parts' | 'ready' | 'delivered' | 'cancelled';

export interface Repair {
  id: string;
  jobNo: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  handsetId: string | null;
  imei: string;
  device: string;
  problem: string;
  technician: string;
  estimatedCostPaisa: number;
  costPaisa: number;
  paidPaisa: number;
  balancePaisa: number;
  method: PaymentMethod;
  receivedDate: string;
  deliveryDate: string;
  status: RepairStatus;
  notes: string;
}

export interface RepairInput {
  customerId?: string;
  customerName: string;
  customerPhone: string;
  handsetId?: string;
  imei: string;
  device: string;
  problem: string;
  technician: string;
  estimatedCostPaisa: number;
  advancePaisa: number;
  method: PaymentMethod;
  receivedDate: string;
  deliveryDate: string;
  notes: string;
}

export interface RepairUpdateInput {
  status: RepairStatus;
  technician: string;
  finalCostPaisa: number;
  additionalPaidPaisa: number;
  method: PaymentMethod;
  deliveryDate: string;
  notes: string;
}

export interface WarrantyRepairOverview {
  warranties: Warranty[];
  repairs: Repair[];
  handsets: Handset[];
  customers: Customer[];
  totals: {
    activeWarranties: number;
    expiringSoon: number;
    openRepairs: number;
    readyRepairs: number;
    repairIncomePaisa: number;
    repairBalancePaisa: number;
  };
}

export type UserRole = 'admin' | 'manager' | 'cashier';

export interface AppUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  permissions: string[];
  isActive: boolean;
  lastLoginAt: string;
  createdAt: string;
}

export interface UserInput {
  id?: string;
  username: string;
  displayName: string;
  role: UserRole;
  password: string;
  permissions: string[];
  isActive: boolean;
}

export interface AuditEntry {
  id: string;
  userName: string;
  action: string;
  entityType: string;
  details: string;
  createdAt: string;
}

export interface BackupRecord {
  id: string;
  path: string;
  fileName: string;
  kind: string;
  sizeBytes: number;
  validated: boolean;
  createdAt: string;
}

export interface BackupOverview {
  databasePath: string;
  databaseSizeBytes: number;
  autoBackup: boolean;
  lastBackupAt: string;
  backups: BackupRecord[];
}

export interface AdminOverview {
  users: AppUser[];
  audit: AuditEntry[];
  currentUser: AppState['user'];
}

export interface MobileLedgerApi {
  getState(): Promise<AppState>;
  completeSetup(input: SetupInput): Promise<AppState>;
  login(username: string, password: string): Promise<AppState>;
  logout(): Promise<AppState>;
  getDashboard(range: string): Promise<DashboardSummary>;
  globalSearch(query: string): Promise<SearchResult[]>;
  setTheme(theme: 'light' | 'dark'): Promise<AppState>;
  getInventoryOverview(): Promise<InventoryOverview>;
  saveBrand(input: { id?: string; name: string }): Promise<Brand>;
  setBrandActive(id: string, isActive: boolean): Promise<Brand>;
  saveProduct(input: ProductInput): Promise<Product>;
  setProductActive(id: string, isActive: boolean): Promise<Product>;
  adjustStock(input: StockAdjustmentInput): Promise<Product>;
  getHandsetOverview(): Promise<HandsetOverview>;
  saveHandset(input: HandsetInput): Promise<Handset>;
  setHandsetStatus(input: { id: string; status: HandsetStatus; note: string }): Promise<Handset>;
  getHandsetDetail(query: string): Promise<HandsetDetail | null>;
  getPurchaseOverview(): Promise<PurchaseOverview>;
  saveSupplier(input: SupplierInput): Promise<Supplier>;
  setSupplierActive(id: string, isActive: boolean): Promise<Supplier>;
  getSupplierDetail(id: string): Promise<SupplierDetail>;
  createPurchase(input: PurchaseInput): Promise<PurchaseDetail>;
  getPurchaseDetail(id: string): Promise<PurchaseDetail>;
  paySupplier(input: SupplierPaymentInput): Promise<Supplier>;
  getSaleOverview(): Promise<SaleOverview>;
  saveCustomer(input: CustomerInput): Promise<Customer>;
  setCustomerActive(id: string, isActive: boolean): Promise<Customer>;
  getCustomerDetail(id: string): Promise<CustomerDetail>;
  createSale(input: SaleInput): Promise<SaleDetail>;
  getSaleDetail(id: string): Promise<SaleDetail>;
  receiveCustomerPayment(input: CustomerPaymentInput): Promise<Customer>;
  getPaymentOverview(): Promise<PaymentOverview>;
  getAccountLedger(method: PaymentMethod): Promise<AccountLedgerEntry[]>;
  transferMoney(input: MoneyTransferInput): Promise<PaymentOverview>;
  recordOwnerCapital(input: OwnerCapitalInput): Promise<PaymentOverview>;
  getAccountingOverview(fromDate?: string, toDate?: string): Promise<AccountingOverview>;
  saveAccount(input: AccountInput): Promise<ChartAccount>;
  createManualJournal(input: ManualJournalInput): Promise<JournalEntryDetail>;
  getJournalDetail(id: string): Promise<JournalEntryDetail>;
  reverseJournal(id: string, date: string, reason: string): Promise<JournalEntryDetail>;
  getExpenseOverview(): Promise<ExpenseOverview>;
  saveExpenseCategory(name: string): Promise<ExpenseCategory>;
  createExpense(input: ExpenseInput): Promise<Expense>;
  voidExpense(id: string, reason: string): Promise<Expense>;
  getReturnOverview(): Promise<ReturnOverview>;
  createSaleReturn(input: SaleReturnInput): Promise<ReturnRecord>;
  createPurchaseReturn(input: PurchaseReturnInput): Promise<ReturnRecord>;
  createExchange(input: ExchangeInput): Promise<ReturnRecord>;
  getReportOverview(fromDate: string, toDate: string): Promise<ReportOverview>;
  getWarrantyRepairOverview(): Promise<WarrantyRepairOverview>;
  createWarranty(input: WarrantyInput): Promise<Warranty>;
  setWarrantyStatus(id: string, status: WarrantyStatus): Promise<Warranty>;
  createRepair(input: RepairInput): Promise<Repair>;
  updateRepair(id: string, input: RepairUpdateInput): Promise<Repair>;
  getAdminOverview(): Promise<AdminOverview>;
  saveUser(input: UserInput): Promise<AppUser>;
  resetUserPassword(id: string, password: string): Promise<AppUser>;
  updateShopProfile(profile: ShopProfile): Promise<AppState>;
  changeOwnPassword(currentPassword: string, newPassword: string): Promise<AppState>;
  getBackupOverview(): Promise<BackupOverview>;
  createBackup(): Promise<BackupRecord | null>;
  restoreBackup(): Promise<AppState | null>;
  setAutoBackup(enabled: boolean): Promise<BackupOverview>;
}

declare global {
  interface Window {
    mobileLedger?: MobileLedgerApi;
  }
}
