import type {
  AppState, Brand, DashboardSummary, Handset, HandsetHistoryEvent, HandsetOverview,
  HandsetStatus, InventoryOverview, MobileLedgerApi, Product, Purchase, PurchaseDetail,
  PurchaseItem, PurchaseOverview, Supplier, SupplierDetail, Customer, CustomerDetail,
  Sale, SaleDetail, SaleItem, SaleOverview, AccountLedgerEntry, PaymentOverview, PaymentRecord,
  AccountingOverview, ChartAccount, JournalEntryDetail, Expense, ExpenseCategory,
  ExpenseOverview, ReturnOverview, ReturnRecord, ReportOverview,
  Repair, Warranty, WarrantyRepairOverview, AdminOverview, AppUser,
  BackupOverview, BackupRecord,
  SearchResult, SetupInput, StockMovement,
} from './types';

const KEY = 'mobileledger-pro-preview-v1';

interface PreviewData {
  state: AppState;
  username: string;
  passwordHash: string;
  openingCashPaisa: number;
  openingBankPaisa: number;
  brands?: Brand[];
  products?: Product[];
  movements?: StockMovement[];
  handsets?: Handset[];
  handsetEvents?: Record<string, HandsetHistoryEvent[]>;
  suppliers?: Supplier[];
  purchases?: Purchase[];
  purchaseItems?: Record<string, PurchaseItem[]>;
  supplierPayments?: { id: string; supplierId: string; purchaseId?: string; amountPaisa: number; method: string; date: string; reference: string; notes: string; createdAt: string }[];
  customers?: Customer[];
  sales?: Sale[];
  saleItems?: Record<string, SaleItem[]>;
  customerPayments?: { id: string; customerId: string; saleId?: string; amountPaisa: number; method: string; date: string; reference: string; notes: string; createdAt: string }[];
  moneyPayments?: PaymentRecord[];
  customAccounts?: ChartAccount[];
  manualJournals?: JournalEntryDetail[];
  expenseCategories?: ExpenseCategory[];
  expenses?: Expense[];
  returns?: ReturnRecord[];
  warranties?: Warranty[];
  repairs?: Repair[];
  users?: AppUser[];
  backups?: BackupRecord[];
  autoBackup?: boolean;
}

const PREVIEW_BRANDS = ['Apple', 'Samsung', 'Xiaomi', 'Redmi', 'Vivo', 'Oppo', 'Realme', 'Infinix', 'Tecno', 'Google Pixel', 'OnePlus'];

function ensureCatalogue(data: PreviewData): Required<Pick<PreviewData, 'brands' | 'products' | 'movements' | 'handsets' | 'handsetEvents' | 'suppliers' | 'purchases' | 'purchaseItems' | 'supplierPayments' | 'customers' | 'sales' | 'saleItems' | 'customerPayments' | 'moneyPayments' | 'customAccounts' | 'manualJournals' | 'expenseCategories' | 'expenses' | 'returns' | 'warranties' | 'repairs' | 'users' | 'backups'>> {
  if (!data.brands) {
    data.brands = PREVIEW_BRANDS.map((name) => ({
      id: `preview-brand-${name.toLowerCase().replaceAll(' ', '-')}`, name, isActive: true, productCount: 0,
    }));
  }
  data.products ??= [];
  data.movements ??= [];
  data.handsets ??= [];
  data.handsetEvents ??= {};
  data.suppliers ??= [];
  data.purchases ??= [];
  data.purchaseItems ??= {};
  data.supplierPayments ??= [];
  data.customers ??= [];
  data.sales ??= [];
  data.saleItems ??= {};
  data.customerPayments ??= [];
  data.moneyPayments ??= [];
  data.customAccounts ??= [];
  data.manualJournals ??= [];
  data.expenseCategories ??= [
    ['Shop Rent', '6100'], ['Electricity', '6110'], ['Internet', '6120'],
    ['Employee Salary', '6130'], ['Transportation', '6140'], ['Repairing', '6150'],
    ['Food', '6160'], ['Other Expenses', '6190'],
  ].map(([name, accountCode]) => ({
    id: `preview-expense-${accountCode}`, name, accountCode, isActive: true, totalPaisa: 0,
  }));
  data.expenses ??= [];
  data.returns ??= [];
  data.warranties ??= [];
  data.repairs ??= [];
  data.users ??= [{
    id: data.state.user?.id ?? 'preview-admin',
    username: data.username || 'admin',
    displayName: data.state.user?.displayName ?? 'Admin',
    role: 'admin', permissions: ['all'], isActive: true,
    lastLoginAt: new Date().toISOString(), createdAt: new Date().toISOString(),
  }];
  data.backups ??= [];
  data.autoBackup ??= false;
  for (const category of data.expenseCategories) {
    category.totalPaisa = data.expenses
      .filter((expense) => expense.categoryId === category.id && expense.status === 'posted')
      .reduce((sum, expense) => sum + expense.amountPaisa, 0);
  }
  for (const customer of data.customers) {
    customer.totalSalesPaisa = data.sales.filter((sale) => sale.customerId === customer.id)
      .reduce((sum, sale) => sum + sale.totalPaisa, 0);
    customer.totalPaidPaisa = data.customerPayments.filter((payment) => payment.customerId === customer.id)
      .reduce((sum, payment) => sum + payment.amountPaisa, 0);
    customer.balancePaisa = customer.openingBalancePaisa + customer.totalSalesPaisa - customer.totalPaidPaisa
      - (data.returns ?? []).filter((item) => item.customerId === customer.id)
        .reduce((sum, item) => sum + (item.kind === 'sale_return'
          ? item.totalPaisa - item.refundPaisa
          : item.totalPaisa - item.exchangeNewPricePaisa - item.refundPaisa), 0);
  }
  for (const supplier of data.suppliers) {
    supplier.totalPurchasesPaisa = data.purchases.filter((purchase) => purchase.supplierId === supplier.id)
      .reduce((sum, purchase) => sum + purchase.totalPaisa, 0);
    supplier.totalPaidPaisa = data.supplierPayments.filter((payment) => payment.supplierId === supplier.id)
      .reduce((sum, payment) => sum + payment.amountPaisa, 0);
    supplier.balancePaisa = supplier.openingBalancePaisa + supplier.totalPurchasesPaisa - supplier.totalPaidPaisa
      - (data.returns ?? []).filter((item) => item.supplierId === supplier.id && item.kind === 'purchase_return')
        .reduce((sum, item) => sum + item.totalPaisa - item.refundPaisa, 0);
  }
  for (const brand of data.brands) {
    brand.productCount = data.products.filter((product) => product.brandId === brand.id).length;
  }
  for (const product of data.products) refreshProduct(product, data.brands, data.handsets);
  return {
    brands: data.brands, products: data.products, movements: data.movements,
    handsets: data.handsets, handsetEvents: data.handsetEvents,
    suppliers: data.suppliers, purchases: data.purchases,
    purchaseItems: data.purchaseItems, supplierPayments: data.supplierPayments,
    customers: data.customers, sales: data.sales,
    saleItems: data.saleItems, customerPayments: data.customerPayments, moneyPayments: data.moneyPayments,
    customAccounts: data.customAccounts, manualJournals: data.manualJournals,
    expenseCategories: data.expenseCategories, expenses: data.expenses, returns: data.returns,
    warranties: data.warranties, repairs: data.repairs,
    users: data.users, backups: data.backups,
  };
}

function refreshProduct(product: Product, brands: Brand[], handsets: Handset[] = []): Product {
  product.brandName = brands.find((brand) => brand.id === product.brandId)?.name ?? 'No Brand';
  if (!product.trackImei) {
    product.avgCostPaisa = product.avgCostPaisa > 0 ? product.avgCostPaisa : product.defaultPurchasePaisa;
    product.stockValuePaisa = product.quantityOnHand * product.avgCostPaisa;
    product.estimatedSellingValuePaisa = product.quantityOnHand * product.defaultSellingPaisa;
  } else {
    const own = handsets.filter((handset) => handset.productId === product.id);
    product.totalHandsets = own.length;
    product.availableHandsets = own.filter((handset) => handset.status === 'in_stock').length;
    product.soldHandsets = own.filter((handset) => handset.status === 'sold').length;
    product.reservedHandsets = own.filter((handset) => handset.status === 'reserved').length;
    product.defectiveHandsets = own.filter((handset) => handset.status === 'defective').length;
    const sellable = own.filter((handset) => handset.status === 'in_stock' || handset.status === 'reserved');
    product.stockValuePaisa = sellable.reduce((sum, handset) => sum + handset.totalCostPaisa, 0);
    product.estimatedSellingValuePaisa = sellable.reduce((sum, handset) => sum + handset.sellingPricePaisa, 0);
  }
  return product;
}

function normalizePreviewImei(value: string, label: string, required: boolean): string {
  const imei = value.replace(/[\s-]/g, '').trim();
  if (!imei && required) throw new Error(`${label} is required.`);
  if (imei && !/^\d{14,17}$/.test(imei)) throw new Error(`${label} must be 14 to 17 digits.`);
  return imei;
}

function assertPreviewTransition(from: HandsetStatus, to: HandsetStatus, note: string) {
  if (from === to) return;
  const allowed: Record<HandsetStatus, HandsetStatus[]> = {
    in_stock: ['reserved', 'defective', 'under_repair'],
    reserved: ['in_stock', 'defective', 'under_repair'],
    sold: [],
    returned: ['in_stock', 'defective', 'under_repair'],
    defective: ['in_stock', 'under_repair'],
    under_repair: ['in_stock', 'defective'],
  };
  if (!allowed[from].includes(to)) {
    throw new Error(to === 'sold'
      ? 'A handset becomes sold only through Sales & POS, never by manual status change.'
      : `Status cannot change from ${from.replaceAll('_', ' ')} to ${to.replaceAll('_', ' ')}.`);
  }
  if (to === 'in_stock' && (from === 'defective' || from === 'returned') && note.trim().length < 3) {
    throw new Error('Add an inspection note before returning this handset to sellable stock.');
  }
}

function emptyDashboard(openingCashPaisa = 0, openingBankPaisa = 0): DashboardSummary {
  const months: DashboardSummary['monthly'] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ month: d.toISOString().slice(0, 7), salesPaisa: 0, purchasesPaisa: 0, profitPaisa: 0 });
  }
  return {
    todaySalesPaisa: 0, todayPurchasesPaisa: 0, todayGrossProfitPaisa: 0, todayNetProfitPaisa: 0,
    totalExpensesPaisa: 0, cashInHandPaisa: openingCashPaisa, bankBalancePaisa: openingBankPaisa,
    customerReceivablesPaisa: 0, supplierPayablesPaisa: 0,
    inventory: { total: 0, available: 0, sold: 0, reserved: 0, defective: 0, purchaseValuePaisa: 0, estimatedSellingValuePaisa: 0 },
    monthly: months, expenseBreakdown: [], bestBrands: [], recentSales: [], recentPurchases: [],
    lowStock: [], outstandingCustomers: [],
  };
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function loadPreview(): PreviewData | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as PreviewData) : null;
  } catch { return null; }
}

function savePreview(data: PreviewData) { localStorage.setItem(KEY, JSON.stringify(data)); }

function buildPaymentOverview(data: PreviewData): PaymentOverview {
  const {
    customers, suppliers, sales, purchases, customerPayments, supplierPayments, moneyPayments,
  } = ensureCatalogue(data);
  const payments: PaymentRecord[] = [
    ...customerPayments.map((payment): PaymentRecord => ({
      id: payment.id, direction: 'in', partyType: 'customer',
      partyId: payment.customerId || null,
      partyName: customers.find((customer) => customer.id === payment.customerId)?.name ?? 'Walk-in Customer',
      saleId: payment.saleId ?? null, purchaseId: null,
      invoiceNo: sales.find((sale) => sale.id === payment.saleId)?.invoiceNo ?? '',
      method: payment.method as PaymentRecord['method'], amountPaisa: payment.amountPaisa,
      date: payment.date, reference: payment.reference, notes: payment.notes, createdAt: payment.createdAt,
    })),
    ...supplierPayments.map((payment): PaymentRecord => ({
      id: payment.id, direction: 'out', partyType: 'supplier',
      partyId: payment.supplierId,
      partyName: suppliers.find((supplier) => supplier.id === payment.supplierId)?.name ?? 'Supplier',
      saleId: null, purchaseId: payment.purchaseId ?? null,
      invoiceNo: purchases.find((purchase) => purchase.id === payment.purchaseId)?.invoiceNo ?? '',
      method: payment.method as PaymentRecord['method'], amountPaisa: payment.amountPaisa,
      date: payment.date, reference: payment.reference, notes: payment.notes, createdAt: payment.createdAt,
    })),
    ...moneyPayments,
  ].sort((a, b) => `${b.date} ${b.createdAt}`.localeCompare(`${a.date} ${a.createdAt}`));

  const definitions = [
    { method: 'cash' as const, code: '1000', name: 'Cash in Hand', opening: data.openingCashPaisa },
    { method: 'bank' as const, code: '1010', name: 'Bank Account', opening: data.openingBankPaisa },
    { method: 'easypaisa' as const, code: '1020', name: 'Easypaisa', opening: 0 },
    { method: 'jazzcash' as const, code: '1030', name: 'JazzCash', opening: 0 },
  ];
  const accounts = definitions.map((definition) => {
    const accountPayments = payments.filter((payment) => payment.method === definition.method);
    const totalInPaisa = definition.opening + accountPayments
      .filter((payment) => payment.direction === 'in')
      .reduce((sum, payment) => sum + payment.amountPaisa, 0);
    const totalOutPaisa = accountPayments
      .filter((payment) => payment.direction === 'out')
      .reduce((sum, payment) => sum + payment.amountPaisa, 0);
    return {
      method: definition.method, code: definition.code, name: definition.name,
      balancePaisa: totalInPaisa - totalOutPaisa, totalInPaisa, totalOutPaisa,
    };
  });

  return {
    accounts,
    payments,
    customers: [...customers],
    suppliers: [...suppliers],
    totals: {
      totalMoneyPaisa: accounts.reduce((sum, account) => sum + account.balancePaisa, 0),
      totalInPaisa: payments.filter((payment) => payment.direction === 'in' && payment.partyType !== 'transfer')
        .reduce((sum, payment) => sum + payment.amountPaisa, 0),
      totalOutPaisa: payments.filter((payment) => payment.direction === 'out' && payment.partyType !== 'transfer')
        .reduce((sum, payment) => sum + payment.amountPaisa, 0),
      receivablePaisa: customers.reduce((sum, customer) => sum + Math.max(0, customer.balancePaisa), 0),
      payablePaisa: suppliers.reduce((sum, supplier) => sum + Math.max(0, supplier.balancePaisa), 0),
    },
  };
}

function buildAccountingOverview(
  data: PreviewData,
  fromDate = '0000-01-01',
  toDate = '9999-12-31',
): AccountingOverview {
  const {
    products, handsets, customers, suppliers, sales, customAccounts, manualJournals,
  } = ensureCatalogue(data);
  const paymentOverview = buildPaymentOverview(data);
  const money = Object.fromEntries(paymentOverview.accounts.map((account) => [account.method, account.balancePaisa]));
  const receivable = customers.reduce((sum, customer) => sum + customer.balancePaisa, 0);
  const payable = suppliers.reduce((sum, supplier) => sum + supplier.balancePaisa, 0);
  const inventory = products.filter((product) => !product.trackImei)
    .reduce((sum, product) => sum + product.quantityOnHand * (product.avgCostPaisa || product.defaultPurchasePaisa), 0)
    + handsets.filter((handset) => handset.status !== 'sold')
      .reduce((sum, handset) => sum + handset.totalCostPaisa, 0);
  const taxPayable = sales.reduce((sum, sale) => sum + sale.taxPaisa, 0);
  const revenue = sales.reduce((sum, sale) => sum + sale.subtotalPaisa - sale.discountPaisa, 0);
  const cogs = sales.reduce((sum, sale) => sum + sale.costPaisa, 0);

  const base: [string, string, ChartAccount['type'], number][] = [
    ['1000', 'Cash in Hand', 'asset', money.cash ?? 0],
    ['1010', 'Bank', 'asset', money.bank ?? 0],
    ['1020', 'Easypaisa', 'asset', money.easypaisa ?? 0],
    ['1030', 'JazzCash', 'asset', money.jazzcash ?? 0],
    ['1100', 'Accounts Receivable', 'asset', receivable],
    ['1200', 'Inventory', 'asset', inventory],
    ['2000', 'Accounts Payable', 'liability', -payable],
    ['2100', 'Tax Payable', 'liability', -taxPayable],
    ['4000', 'Sales Revenue', 'income', -revenue],
    ['5000', 'Cost of Goods Sold', 'expense', cogs],
    ['6100', 'Shop Rent Expense', 'expense', 0],
    ['6110', 'Electricity Expense', 'expense', 0],
    ['6120', 'Internet Expense', 'expense', 0],
    ['6130', 'Employee Salary Expense', 'expense', 0],
    ['6140', 'Transportation Expense', 'expense', 0],
    ['6150', 'Repairing Expense', 'expense', 0],
    ['6160', 'Food Expense', 'expense', 0],
    ['6190', 'Other Expenses Expense', 'expense', 0],
  ];
  const ownerCapital = -base.reduce((sum, account) => sum + account[3], 0);
  base.splice(8, 0, ['3000', 'Owner Capital', 'equity', ownerCapital]);

  const accounts: ChartAccount[] = base.map(([code, name, type, balancePaisa]) => ({
    id: `preview-account-${code}`, code, name, type, isSystem: true, isActive: true,
    debitPaisa: balancePaisa > 0 ? balancePaisa : 0,
    creditPaisa: balancePaisa < 0 ? -balancePaisa : 0,
    balancePaisa,
  }));
  for (const custom of customAccounts) {
    if (!accounts.some((account) => account.code === custom.code)) accounts.push({ ...custom });
  }
  for (const journal of manualJournals) {
    if (journal.entry.date > toDate) continue;
    for (const line of journal.lines) {
      const account = accounts.find((item) => item.code === line.accountCode);
      if (!account) continue;
      account.debitPaisa += line.debitPaisa;
      account.creditPaisa += line.creditPaisa;
      account.balancePaisa += line.debitPaisa - line.creditPaisa;
    }
  }
  accounts.sort((a, b) => a.code.localeCompare(b.code));

  const trialLines = accounts.filter((account) => account.balancePaisa !== 0).map((account) => ({
    code: account.code, name: account.name, amountPaisa: Math.abs(account.balancePaisa),
    debitPaisa: account.balancePaisa > 0 ? account.balancePaisa : 0,
    creditPaisa: account.balancePaisa < 0 ? -account.balancePaisa : 0,
  }));
  const totalDebitPaisa = trialLines.reduce((sum, line) => sum + line.debitPaisa, 0);
  const totalCreditPaisa = trialLines.reduce((sum, line) => sum + line.creditPaisa, 0);

  const periodSales = sales.filter((sale) => sale.date >= fromDate && sale.date <= toDate);
  const periodRevenue = periodSales.reduce((sum, sale) => sum + sale.subtotalPaisa - sale.discountPaisa, 0);
  const periodCogs = periodSales.reduce((sum, sale) => sum + sale.costPaisa, 0);
  const income = periodRevenue ? [{ code: '4000', name: 'Sales Revenue', amountPaisa: periodRevenue }] : [];
  const expenses = periodCogs ? [{ code: '5000', name: 'Cost of Goods Sold', amountPaisa: periodCogs }] : [];
  for (const journal of manualJournals) {
    if (journal.entry.date < fromDate || journal.entry.date > toDate) continue;
    for (const line of journal.lines) {
      const account = accounts.find((item) => item.code === line.accountCode);
      if (!account || (account.type !== 'income' && account.type !== 'expense')) continue;
      const amount = account.type === 'income'
        ? line.creditPaisa - line.debitPaisa
        : line.debitPaisa - line.creditPaisa;
      const list = account.type === 'income' ? income : expenses;
      const existing = list.find((item) => item.code === account.code);
      if (existing) existing.amountPaisa += amount;
      else list.push({ code: account.code, name: account.name, amountPaisa: amount });
    }
  }
  const totalIncomePaisa = income.reduce((sum, line) => sum + line.amountPaisa, 0);
  const totalExpensesPaisa = expenses.reduce((sum, line) => sum + line.amountPaisa, 0);

  const statementLines = (type: ChartAccount['type'], sign: 1 | -1) => accounts
    .filter((account) => account.type === type && account.balancePaisa !== 0)
    .map((account) => ({ code: account.code, name: account.name, amountPaisa: sign * account.balancePaisa }));
  const assets = statementLines('asset', 1);
  const liabilities = statementLines('liability', -1);
  const equity = statementLines('equity', -1);
  const totalAssetsPaisa = assets.reduce((sum, line) => sum + line.amountPaisa, 0);
  const totalLiabilitiesPaisa = liabilities.reduce((sum, line) => sum + line.amountPaisa, 0);
  const totalEquityPaisa = equity.reduce((sum, line) => sum + line.amountPaisa, 0);
  const retainedEarningsPaisa = accounts
    .filter((account) => account.type === 'income' || account.type === 'expense')
    .reduce((sum, account) => sum - account.balancePaisa, 0);
  const totalLiabilitiesAndEquityPaisa = totalLiabilitiesPaisa + totalEquityPaisa + retainedEarningsPaisa;

  return {
    fromDate, toDate, accounts,
    journals: manualJournals
      .filter((journal) => journal.entry.date >= fromDate && journal.entry.date <= toDate)
      .map((journal) => ({ ...journal.entry }))
      .sort((a, b) => `${b.date} ${b.createdAt}`.localeCompare(`${a.date} ${a.createdAt}`)),
    trialBalance: {
      lines: trialLines, totalDebitPaisa, totalCreditPaisa,
      differencePaisa: totalDebitPaisa - totalCreditPaisa,
    },
    profitAndLoss: {
      income, expenses, totalIncomePaisa, totalExpensesPaisa,
      netProfitPaisa: totalIncomePaisa - totalExpensesPaisa,
    },
    balanceSheet: {
      assets, liabilities, equity, totalAssetsPaisa, totalLiabilitiesPaisa,
      totalEquityPaisa, retainedEarningsPaisa, totalLiabilitiesAndEquityPaisa,
      differencePaisa: totalAssetsPaisa - totalLiabilitiesAndEquityPaisa,
    },
  };
}

const previewApi: MobileLedgerApi = {
  async getState() {
    const data = loadPreview();
    if (!data) return { setupComplete: false, authenticated: false, shop: null, user: null, theme: 'light', storage: 'browser-preview' };
    return { ...data.state, authenticated: false, user: null };
  },
  async completeSetup(input: SetupInput) {
    const state: AppState = {
      setupComplete: true, authenticated: true,
      shop: {
        shopName: input.shopName, ownerName: input.ownerName, phone: input.phone, address: input.address,
        currency: input.currency, timezone: 'Asia/Karachi', financialYearStart: input.financialYearStart,
      },
      user: { id: 'preview-admin', username: input.adminUsername.toLowerCase(), displayName: input.ownerName, role: 'admin' },
      theme: 'light', storage: 'browser-preview',
    };
    savePreview({
      state, username: input.adminUsername.toLowerCase(),
      passwordHash: await sha256(input.adminPassword),
      openingCashPaisa: input.openingCashPaisa, openingBankPaisa: input.openingBankPaisa,
    });
    return state;
  },
  async login(username, password) {
    const data = loadPreview();
    if (!data || data.username !== username.trim().toLowerCase() || data.passwordHash !== await sha256(password)) {
      throw new Error('Invalid username or password.');
    }
    return { ...data.state, authenticated: true };
  },
  async logout() {
    const data = loadPreview();
    if (!data) return this.getState();
    return { ...data.state, authenticated: false, user: null };
  },
  async getDashboard() {
    const data = loadPreview();
    const summary = emptyDashboard(data?.openingCashPaisa ?? 0, data?.openingBankPaisa ?? 0);
    if (data) {
      const { products, handsets, suppliers, purchases, customers, sales, expenses } = ensureCatalogue(data);
      const active = products.filter((product) => product.isActive);
      summary.inventory.total = handsets.length;
      summary.inventory.available = handsets.filter((handset) => handset.status === 'in_stock').length;
      summary.inventory.sold = handsets.filter((handset) => handset.status === 'sold').length;
      summary.inventory.reserved = handsets.filter((handset) => handset.status === 'reserved').length;
      summary.inventory.defective = handsets.filter((handset) => handset.status === 'defective').length;
      summary.inventory.purchaseValuePaisa = active.reduce((sum, product) => sum + product.stockValuePaisa, 0);
      summary.inventory.estimatedSellingValuePaisa = active.reduce((sum, product) => sum + product.estimatedSellingValuePaisa, 0);
      summary.todayPurchasesPaisa = purchases.reduce((sum, purchase) => sum + purchase.totalPaisa, 0);
      summary.supplierPayablesPaisa = suppliers.reduce((sum, supplier) => sum + Math.max(0, supplier.balancePaisa), 0);
      summary.recentPurchases = purchases.slice(0, 6).map((purchase) => ({
        id: purchase.id, invoiceNo: purchase.invoiceNo, supplier: purchase.supplierName,
        totalPaisa: purchase.totalPaisa, date: purchase.date,
      }));
      summary.todaySalesPaisa = sales.reduce((sum, sale) => sum + sale.totalPaisa, 0);
      summary.todayGrossProfitPaisa = sales.reduce((sum, sale) => sum + sale.grossProfitPaisa, 0);
      summary.todayNetProfitPaisa = summary.todayGrossProfitPaisa;
      summary.customerReceivablesPaisa = customers.reduce((sum, customer) => sum + Math.max(0, customer.balancePaisa), 0);
      summary.recentSales = sales.slice(0, 6).map((sale) => ({
        id: sale.id, invoiceNo: sale.invoiceNo, customer: sale.customerName,
        totalPaisa: sale.totalPaisa, date: sale.date,
      }));
      summary.outstandingCustomers = customers.filter((customer) => customer.balancePaisa > 0)
        .map((customer) => ({ customer: customer.name, balancePaisa: customer.balancePaisa }));
      summary.totalExpensesPaisa = expenses.filter((expense) => expense.status === 'posted')
        .reduce((sum, expense) => sum + expense.amountPaisa, 0);
      summary.todayNetProfitPaisa = summary.todayGrossProfitPaisa - summary.totalExpensesPaisa;
      summary.expenseBreakdown = Object.values(expenses.filter((expense) => expense.status === 'posted')
        .reduce<Record<string, { category: string; amountPaisa: number }>>((groups, expense) => {
          groups[expense.categoryName] ??= { category: expense.categoryName, amountPaisa: 0 };
          groups[expense.categoryName].amountPaisa += expense.amountPaisa;
          return groups;
        }, {}));
      summary.lowStock = active
        .filter((product) => !product.trackImei && product.quantityOnHand <= product.reorderLevel)
        .map((product) => ({ product: `${product.name} ${product.model}`.trim(), quantity: product.quantityOnHand }));
    }
    return summary;
  },
  async globalSearch(query): Promise<SearchResult[]> {
    const data = loadPreview();
    if (!data || query.trim().length < 2) return [];
    const { products, handsets } = ensureCatalogue(data);
    const needle = query.trim().toLowerCase();
    const handsetResults = handsets
      .filter((handset) => `${handset.imei1} ${handset.imei2} ${handset.serialNumber} ${handset.productName}`.toLowerCase().includes(needle))
      .map((handset) => ({
        kind: 'handset' as const, id: handset.id, title: handset.productName,
        subtitle: `IMEI ${handset.imei1} · ${handset.status.replaceAll('_', ' ')}`,
      }));
    return [...handsetResults, ...products
      .filter((product) => `${product.brandName} ${product.name} ${product.model} ${product.barcode}`.toLowerCase().includes(needle))
      .map((product) => ({
        kind: 'product' as const, id: product.id,
        title: `${product.name} ${product.model}`.trim(),
        subtitle: `${product.brandName} · ${product.category.replaceAll('_', ' ')}`,
      }))];
  },
  async setTheme(theme) {
    const data = loadPreview();
    if (!data) return { setupComplete: false, authenticated: false, shop: null, user: null, theme, storage: 'browser-preview' };
    data.state.theme = theme;
    savePreview(data);
    return { ...data.state, authenticated: true };
  },
  async getInventoryOverview(): Promise<InventoryOverview> {
    const data = loadPreview();
    if (!data) throw new Error('Please complete setup first.');
    const { brands, products, movements } = ensureCatalogue(data);
    products.forEach((product) => refreshProduct(product, brands));
    savePreview(data);
    const active = products.filter((product) => product.isActive);
    return {
      brands: [...brands].sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name)),
      products: [...products].sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.brandName.localeCompare(b.brandName) || a.name.localeCompare(b.name)),
      movements: [...movements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30),
      totals: {
        activeBrands: brands.filter((brand) => brand.isActive).length,
        productCount: active.length,
        accessoryUnits: active.filter((p) => !p.trackImei).reduce((sum, p) => sum + p.quantityOnHand, 0),
        lowStockCount: active.filter((p) => !p.trackImei && p.quantityOnHand <= p.reorderLevel).length,
        stockValuePaisa: active.reduce((sum, p) => sum + p.stockValuePaisa, 0),
        estimatedSellingValuePaisa: active.reduce((sum, p) => sum + p.estimatedSellingValuePaisa, 0),
        totalHandsets: active.reduce((sum, p) => sum + p.totalHandsets, 0),
        availableHandsets: active.reduce((sum, p) => sum + p.availableHandsets, 0),
      },
    };
  },
  async saveBrand(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { brands } = ensureCatalogue(data);
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (brands.some((brand) => brand.name.toLowerCase() === name.toLowerCase() && brand.id !== input.id)) {
      throw new Error(`Brand "${name}" already exists.`);
    }
    let brand = brands.find((item) => item.id === input.id);
    if (brand) brand.name = name;
    else { brand = { id: crypto.randomUUID(), name, isActive: true, productCount: 0 }; brands.push(brand); }
    ensureCatalogue(data); savePreview(data);
    return { ...brand };
  },
  async setBrandActive(id, isActive) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { brands } = ensureCatalogue(data);
    const brand = brands.find((item) => item.id === id);
    if (!brand) throw new Error('Brand not found.');
    brand.isActive = isActive; savePreview(data);
    return { ...brand };
  },
  async saveProduct(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { brands, products, movements } = ensureCatalogue(data);
    const trackImei = input.category === 'accessory' ? false : input.trackImei;
    if (trackImei && input.openingQuantity > 0) throw new Error('IMEI-tracked products receive stock as individual handsets, not as a quantity.');
    if (input.barcode.trim() && products.some((p) => p.barcode === input.barcode.trim() && p.id !== input.id)) {
      throw new Error(`Barcode "${input.barcode.trim()}" is already used by another product.`);
    }
    let product = products.find((item) => item.id === input.id);
    if (product) {
      if (product.trackImei !== trackImei && (product.totalHandsets > 0 || product.quantityOnHand > 0)) {
        throw new Error('IMEI tracking cannot be changed after stock exists for this product.');
      }
      Object.assign(product, { ...input, id: product.id, trackImei, barcode: input.barcode.trim() });
      delete (product as Partial<typeof input>).openingQuantity;
    } else {
      product = {
        ...input, id: crypto.randomUUID(), brandName: 'No Brand', trackImei,
        barcode: input.barcode.trim(), quantityOnHand: trackImei ? 0 : input.openingQuantity,
        isActive: true, totalHandsets: 0, availableHandsets: 0, soldHandsets: 0,
        reservedHandsets: 0, defectiveHandsets: 0, stockValuePaisa: 0, estimatedSellingValuePaisa: 0, avgCostPaisa: input.defaultPurchasePaisa,
      } as Product;
      delete (product as Partial<typeof input>).openingQuantity;
      products.push(product);
      if (product.quantityOnHand > 0) {
        movements.push({
          id: crypto.randomUUID(), productId: product.id,
          productName: `${product.name} ${product.model}`.trim(), kind: 'opening',
          quantityDelta: product.quantityOnHand, referenceType: 'product_created',
          createdAt: new Date().toISOString(),
        });
      }
    }
    refreshProduct(product, brands); ensureCatalogue(data); savePreview(data);
    return { ...product };
  },
  async setProductActive(id, isActive) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { brands, products } = ensureCatalogue(data);
    const product = products.find((item) => item.id === id);
    if (!product) throw new Error('Product not found.');
    product.isActive = isActive; refreshProduct(product, brands); savePreview(data);
    return { ...product };
  },
  async adjustStock(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { brands, products, movements } = ensureCatalogue(data);
    const product = products.find((item) => item.id === input.productId);
    if (!product) throw new Error('Product not found.');
    if (!product.isActive) throw new Error('Reactivate this product before adjusting its stock.');
    if (product.trackImei) throw new Error('IMEI-tracked stock changes through handset records, not quantity adjustment.');
    const positive = input.reason === 'opening' || input.reason === 'correction_in';
    if (positive && input.quantityDelta < 0) throw new Error('This adjustment reason requires a positive quantity.');
    if (!positive && input.quantityDelta > 0) throw new Error('This adjustment reason requires a negative quantity.');
    if (product.quantityOnHand + input.quantityDelta < 0) {
      throw new Error(`Only ${product.quantityOnHand} units are in stock; this adjustment would make stock negative.`);
    }
    product.quantityOnHand += input.quantityDelta;
    movements.push({
      id: crypto.randomUUID(), productId: product.id,
      productName: `${product.name} ${product.model}`.trim(), kind: input.reason,
      quantityDelta: input.quantityDelta, referenceType: 'stock_adjustment',
      createdAt: new Date().toISOString(),
    });
    refreshProduct(product, brands); savePreview(data);
    return { ...product };
  },
  async getHandsetOverview(): Promise<HandsetOverview> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { products, handsets } = ensureCatalogue(data);
    savePreview(data);
    const count = (status: HandsetStatus) => handsets.filter((handset) => handset.status === status).length;
    const sellable = handsets.filter((handset) => handset.status === 'in_stock' || handset.status === 'reserved');
    return {
      handsets: [...handsets],
      products: products.filter((product) => product.trackImei && product.isActive),
      totals: {
        total: handsets.length, inStock: count('in_stock'), reserved: count('reserved'),
        sold: count('sold'), returned: count('returned'), defective: count('defective'),
        underRepair: count('under_repair'),
        stockValuePaisa: sellable.reduce((sum, handset) => sum + handset.totalCostPaisa, 0),
        estimatedSellingValuePaisa: sellable.reduce((sum, handset) => sum + handset.sellingPricePaisa, 0),
      },
    };
  },
  async saveHandset(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { brands, products, handsets, handsetEvents } = ensureCatalogue(data);
    const imei1 = normalizePreviewImei(input.imei1, 'IMEI 1', true);
    const imei2 = normalizePreviewImei(input.imei2, 'IMEI 2', false);
    if (imei2 && imei1 === imei2) throw new Error('IMEI 1 and IMEI 2 cannot be the same number.');
    const product = products.find((item) => item.id === input.productId);
    if (!product) throw new Error('Product not found.');
    if (!product.trackImei) throw new Error('This product is quantity-tracked. Choose an IMEI-tracked mobile product.');
    for (const imei of [imei1, imei2].filter(Boolean)) {
      if (handsets.some((handset) => handset.id !== input.id && (handset.imei1 === imei || handset.imei2 === imei))) {
        throw new Error(`IMEI ${imei} is already registered to another handset.`);
      }
    }
    const nowIso = new Date().toISOString();
    const totalCostPaisa = input.purchasePricePaisa + input.additionalCostPaisa;
    let handset = handsets.find((item) => item.id === input.id);
    if (handset) {
      assertPreviewTransition(handset.status, input.status, input.notes);
      Object.assign(handset, {
        ...input, id: handset.id, imei1, imei2, totalCostPaisa,
        expectedProfitPaisa: input.sellingPricePaisa - totalCostPaisa,
        productName: `${product.name} ${product.model}`.trim(), brandName: product.brandName,
        variant: [product.ram, product.storage, product.color].filter(Boolean).join(' · '),
        updatedAt: nowIso,
      });
      (handsetEvents[handset.id] ??= []).unshift({
        id: crypto.randomUUID(), kind: 'handset_updated', title: 'Handset Updated',
        description: `IMEI ${imei1} · ${handset.productName}`, date: nowIso,
      });
    } else {
      if (input.status === 'sold' || input.status === 'returned') {
        throw new Error('A new handset cannot start as sold or returned.');
      }
      handset = {
        ...input, id: crypto.randomUUID(), imei1, imei2, totalCostPaisa,
        expectedProfitPaisa: input.sellingPricePaisa - totalCostPaisa,
        productName: `${product.name} ${product.model}`.trim(), brandName: product.brandName,
        variant: [product.ram, product.storage, product.color].filter(Boolean).join(' · '),
        supplierId: null, supplierName: '', purchaseId: null, saleId: null,
        createdAt: nowIso, updatedAt: nowIso,
      };
      handsets.push(handset);
      handsetEvents[handset.id] = [{
        id: crypto.randomUUID(), kind: 'handset_created', title: 'Handset Registered',
        description: `IMEI ${imei1} · ${handset.productName}`, date: nowIso,
      }];
    }
    refreshProduct(product, brands, handsets); savePreview(data);
    return { ...handset };
  },
  async setHandsetStatus(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { brands, products, handsets, handsetEvents } = ensureCatalogue(data);
    const handset = handsets.find((item) => item.id === input.id);
    if (!handset) throw new Error('Handset not found.');
    assertPreviewTransition(handset.status, input.status, input.note);
    const from = handset.status;
    handset.status = input.status;
    handset.updatedAt = new Date().toISOString();
    (handsetEvents[handset.id] ??= []).unshift({
      id: crypto.randomUUID(), kind: 'handset_status_changed', title: 'Handset Status Changed',
      description: `${from.replaceAll('_', ' ')} → ${input.status.replaceAll('_', ' ')}${input.note.trim() ? ` — ${input.note.trim()}` : ''}`,
      date: handset.updatedAt,
    });
    const product = products.find((item) => item.id === handset.productId);
    if (product) refreshProduct(product, brands, handsets);
    savePreview(data);
    return { ...handset };
  },
  async getHandsetDetail(query) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { handsets, handsetEvents } = ensureCatalogue(data);
    const needle = query.trim().replace(/[\s-]/g, '').toLowerCase();
    if (needle.length < 3) return null;
    const handset = handsets.find((item) =>
      item.id === query.trim() || item.imei1 === needle || item.imei2 === needle
      || item.serialNumber.toLowerCase() === query.trim().toLowerCase())
      ?? handsets.find((item) => item.imei1.includes(needle) || item.imei2.includes(needle)
        || item.serialNumber.toLowerCase().includes(query.trim().toLowerCase()));
    if (!handset) return null;
    return {
      handset: { ...handset },
      history: [...(handsetEvents[handset.id] ?? [])].sort((a, b) => b.date.localeCompare(a.date)),
    };
  },
  async getPurchaseOverview(): Promise<PurchaseOverview> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { products, suppliers, purchases } = ensureCatalogue(data);
    savePreview(data);
    return {
      suppliers: [...suppliers],
      purchases: [...purchases],
      products: products.filter((product) => product.isActive),
      totals: {
        purchaseCount: purchases.length,
        totalPurchasesPaisa: purchases.reduce((sum, purchase) => sum + purchase.totalPaisa, 0),
        totalPaidPaisa: purchases.reduce((sum, purchase) => sum + purchase.paidPaisa, 0),
        totalPayablePaisa: suppliers.reduce((sum, supplier) => sum + Math.max(0, supplier.balancePaisa), 0),
        supplierCount: suppliers.filter((supplier) => supplier.isActive).length,
      },
    };
  },
  async saveSupplier(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { suppliers } = ensureCatalogue(data);
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (suppliers.some((supplier) => supplier.id !== input.id && supplier.name.toLowerCase() === name.toLowerCase())) {
      throw new Error(`Supplier "${name}" already exists.`);
    }
    let supplier = suppliers.find((item) => item.id === input.id);
    if (supplier) {
      if (input.openingBalancePaisa !== supplier.openingBalancePaisa
        && (supplier.totalPurchasesPaisa > 0 || supplier.totalPaidPaisa > 0)) {
        throw new Error('Opening balance is locked after purchases or payments exist for this supplier.');
      }
      Object.assign(supplier, { ...input, id: supplier.id, name });
    } else {
      supplier = {
        ...input, id: crypto.randomUUID(), name, balancePaisa: input.openingBalancePaisa,
        totalPurchasesPaisa: 0, totalPaidPaisa: 0, isActive: true,
      };
      suppliers.push(supplier);
    }
    ensureCatalogue(data); savePreview(data);
    return { ...supplier };
  },
  async setSupplierActive(id, isActive) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { suppliers } = ensureCatalogue(data);
    const supplier = suppliers.find((item) => item.id === id);
    if (!supplier) throw new Error('Supplier not found.');
    supplier.isActive = isActive; savePreview(data);
    return { ...supplier };
  },
  async getSupplierDetail(id): Promise<SupplierDetail> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { suppliers, purchases, supplierPayments } = ensureCatalogue(data);
    const supplier = suppliers.find((item) => item.id === id);
    if (!supplier) throw new Error('Supplier not found.');
    type Raw = { id: string; date: string; kind: 'opening' | 'purchase' | 'payment'; reference: string; description: string; debitPaisa: number; creditPaisa: number };
    const raw: Raw[] = [];
    if (supplier.openingBalancePaisa > 0) raw.push({
      id: `opening-${id}`, date: new Date().toISOString().slice(0, 10), kind: 'opening',
      reference: 'Opening', description: 'Opening balance payable', debitPaisa: 0, creditPaisa: supplier.openingBalancePaisa,
    });
    for (const purchase of purchases.filter((item) => item.supplierId === id)) raw.push({
      id: `purchase-${purchase.id}`, date: purchase.date, kind: 'purchase', reference: purchase.invoiceNo,
      description: purchase.supplierInvoiceNo ? `Supplier invoice ${purchase.supplierInvoiceNo}` : 'Purchase invoice',
      debitPaisa: 0, creditPaisa: purchase.totalPaisa,
    });
    for (const payment of supplierPayments.filter((item) => item.supplierId === id)) raw.push({
      id: `payment-${payment.id}`, date: payment.date, kind: 'payment',
      reference: purchases.find((purchase) => purchase.id === payment.purchaseId)?.invoiceNo || payment.reference || 'Payment',
      description: `Paid by ${payment.method}${payment.notes ? ` — ${payment.notes}` : ''}`,
      debitPaisa: payment.amountPaisa, creditPaisa: 0,
    });
    raw.sort((a, b) => a.date.localeCompare(b.date));
    let balance = 0;
    const ledger = raw.map((entry) => {
      balance += entry.creditPaisa - entry.debitPaisa;
      return { ...entry, balancePaisa: balance };
    }).reverse();
    return { supplier: { ...supplier }, ledger, purchases: purchases.filter((purchase) => purchase.supplierId === id) };
  },
  async createPurchase(input): Promise<PurchaseDetail> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { brands, products, handsets, handsetEvents, suppliers, purchases, purchaseItems, supplierPayments } = ensureCatalogue(data);
    const supplier = suppliers.find((item) => item.id === input.supplierId);
    if (!supplier) throw new Error('Supplier not found.');
    if (!supplier.isActive) throw new Error('This supplier is inactive.');
    if (input.lines.length === 0) throw new Error('Add at least one purchase item.');
    const prepared = input.lines.map((line) => {
      const product = products.find((item) => item.id === line.productId);
      if (!product) throw new Error('Product not found.');
      if (line.unitPricePaisa <= 0) throw new Error(`Enter a purchase price for ${product.name}.`);
      const imei1 = product.trackImei ? normalizePreviewImei(line.imei1, 'IMEI 1', true) : '';
      const imei2 = product.trackImei ? normalizePreviewImei(line.imei2, 'IMEI 2', false) : '';
      if (imei2 && imei1 === imei2) throw new Error('IMEI 1 and IMEI 2 cannot be the same number.');
      return { line, product, imei1, imei2, lineTotal: product.trackImei ? line.unitPricePaisa : line.quantity * line.unitPricePaisa };
    });
    const seen = new Set<string>();
    for (const item of prepared) for (const imei of [item.imei1, item.imei2].filter(Boolean)) {
      if (seen.has(imei) || handsets.some((handset) => handset.imei1 === imei || handset.imei2 === imei)) {
        throw new Error(`IMEI ${imei} is already registered to another handset.`);
      }
      seen.add(imei);
    }
    const subtotalPaisa = prepared.reduce((sum, item) => sum + item.lineTotal, 0);
    const adjustment = input.additionalCostPaisa + input.taxPaisa - input.discountPaisa;
    const totalPaisa = subtotalPaisa + adjustment;
    if (totalPaisa <= 0) throw new Error('Purchase total must be greater than zero.');
    if (input.paidPaisa > totalPaisa) throw new Error('Paid amount cannot be greater than the purchase total.');
    let allocated = 0;
    const allocations = prepared.map((item, index) => {
      if (index === prepared.length - 1) return adjustment - allocated;
      const value = Math.round((adjustment * item.lineTotal) / subtotalPaisa);
      allocated += value;
      return value;
    });
    const purchase: Purchase = {
      id: crypto.randomUUID(), invoiceNo: `PUR-${String(purchases.length + 1).padStart(6, '0')}`,
      supplierInvoiceNo: input.supplierInvoiceNo, supplierId: supplier.id, supplierName: supplier.name,
      date: input.date, subtotalPaisa, discountPaisa: input.discountPaisa,
      additionalCostPaisa: input.additionalCostPaisa, taxPaisa: input.taxPaisa,
      totalPaisa, paidPaisa: input.paidPaisa, balancePaisa: totalPaisa - input.paidPaisa,
      status: 'posted', notes: input.notes, itemCount: prepared.length,
      handsetCount: prepared.filter((item) => item.product.trackImei).length,
    };
    const items: PurchaseItem[] = [];
    const nowIso = new Date().toISOString();
    prepared.forEach((item, index) => {
      const landed = item.lineTotal + allocations[index];
      let handsetId: string | null = null;
      if (item.product.trackImei) {
        const handset: Handset = {
          id: crypto.randomUUID(), productId: item.product.id,
          productName: `${item.product.name} ${item.product.model}`.trim(), brandName: item.product.brandName,
          variant: [item.product.ram, item.product.storage, item.product.color].filter(Boolean).join(' · '),
          imei1: item.imei1, imei2: item.imei2, serialNumber: item.line.serialNumber, status: 'in_stock',
          purchasePricePaisa: landed, additionalCostPaisa: 0, totalCostPaisa: landed,
          sellingPricePaisa: item.line.sellingPricePaisa || item.product.defaultSellingPaisa,
          expectedProfitPaisa: (item.line.sellingPricePaisa || item.product.defaultSellingPaisa) - landed,
          supplierId: supplier.id, supplierName: supplier.name, purchaseId: purchase.id,
          purchaseDate: input.date, saleId: null, warrantyExpiry: '', notes: '',
          createdAt: nowIso, updatedAt: nowIso,
        };
        handsets.push(handset); handsetId = handset.id;
        handsetEvents[handset.id] = [{
          id: crypto.randomUUID(), kind: 'handset_created', title: 'Handset Registered',
          description: `IMEI ${handset.imei1} · purchased on ${purchase.invoiceNo}`, date: nowIso,
        }];
      } else {
        const oldQuantity = item.product.quantityOnHand;
        const oldAvg = item.product.avgCostPaisa > 0 ? item.product.avgCostPaisa : item.product.defaultPurchasePaisa;
        item.product.quantityOnHand += item.line.quantity;
        item.product.avgCostPaisa = Math.round(((oldQuantity * oldAvg) + landed) / item.product.quantityOnHand);
      }
      refreshProduct(item.product, brands, handsets);
      items.push({
        id: crypto.randomUUID(), productId: item.product.id,
        productName: `${item.product.name} ${item.product.model}`.trim(), handsetId,
        imei1: item.imei1, imei2: item.imei2, serialNumber: item.line.serialNumber,
        quantity: item.product.trackImei ? 1 : item.line.quantity,
        unitPricePaisa: item.line.unitPricePaisa, lineTotalPaisa: item.lineTotal,
      });
    });
    purchases.unshift(purchase);
    purchaseItems[purchase.id] = items;
    if (input.paidPaisa > 0) supplierPayments.push({
      id: crypto.randomUUID(), supplierId: supplier.id, purchaseId: purchase.id,
      amountPaisa: input.paidPaisa, method: input.paymentMethod, date: input.date,
      reference: purchase.invoiceNo, notes: 'Paid with purchase', createdAt: nowIso,
    });
    ensureCatalogue(data); savePreview(data);
    return { purchase: { ...purchase }, items };
  },
  async getPurchaseDetail(id): Promise<PurchaseDetail> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { purchases, purchaseItems } = ensureCatalogue(data);
    const purchase = purchases.find((item) => item.id === id);
    if (!purchase) throw new Error('Purchase not found.');
    return { purchase: { ...purchase }, items: purchaseItems[id] ?? [] };
  },
  async paySupplier(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { suppliers, purchases, supplierPayments } = ensureCatalogue(data);
    const supplier = suppliers.find((item) => item.id === input.supplierId);
    if (!supplier) throw new Error('Supplier not found.');
    if (input.amountPaisa <= 0) throw new Error('Payment amount must be greater than zero.');
    if (input.amountPaisa > supplier.balancePaisa) throw new Error('Payment is greater than the supplier balance.');
    const target = input.purchaseId ? purchases.find((purchase) => purchase.id === input.purchaseId) : undefined;
    if (input.purchaseId && !target) throw new Error('Purchase not found.');
    if (target && input.amountPaisa > target.balancePaisa) throw new Error('Payment is greater than this purchase invoice balance.');
    supplierPayments.push({
      id: crypto.randomUUID(), supplierId: supplier.id, purchaseId: input.purchaseId,
      amountPaisa: input.amountPaisa, method: input.method, date: input.date,
      reference: input.reference, notes: input.notes, createdAt: new Date().toISOString(),
    });
    let remaining = input.amountPaisa;
    const invoices = target ? [target] : [...purchases]
      .filter((purchase) => purchase.supplierId === supplier.id && purchase.balancePaisa > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    for (const invoice of invoices) {
      if (remaining <= 0) break;
      const allocation = Math.min(remaining, invoice.balancePaisa);
      invoice.paidPaisa += allocation;
      invoice.balancePaisa -= allocation;
      remaining -= allocation;
    }
    ensureCatalogue(data); savePreview(data);
    return { ...supplier };
  },
  async getSaleOverview(): Promise<SaleOverview> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { products, handsets, customers, sales } = ensureCatalogue(data);
    savePreview(data);
    return {
      customers: [...customers],
      sales: [...sales],
      handsets: handsets.filter((handset) => handset.status === 'in_stock' || handset.status === 'reserved'),
      products: products.filter((product) => product.isActive && !product.trackImei),
      totals: {
        saleCount: sales.length,
        totalSalesPaisa: sales.reduce((sum, sale) => sum + sale.totalPaisa, 0),
        totalProfitPaisa: sales.reduce((sum, sale) => sum + sale.grossProfitPaisa, 0),
        totalReceivablePaisa: customers.reduce((sum, customer) => sum + Math.max(0, customer.balancePaisa), 0),
        customerCount: customers.filter((customer) => customer.isActive).length,
      },
    };
  },
  async saveCustomer(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { customers } = ensureCatalogue(data);
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (input.phone && customers.some((customer) => customer.id !== input.id && customer.phone === input.phone.trim())) {
      throw new Error(`A customer with phone ${input.phone.trim()} already exists.`);
    }
    if (input.cnic && customers.some((customer) => customer.id !== input.id && customer.cnic === input.cnic.trim())) {
      throw new Error('A customer with this CNIC already exists.');
    }
    let customer = customers.find((item) => item.id === input.id);
    if (customer) {
      if (input.openingBalancePaisa !== customer.openingBalancePaisa
        && (customer.totalSalesPaisa > 0 || customer.totalPaidPaisa > 0)) {
        throw new Error('Opening balance is locked after sales or payments exist for this customer.');
      }
      Object.assign(customer, { ...input, id: customer.id, name });
    } else {
      customer = {
        ...input, id: crypto.randomUUID(), name, balancePaisa: input.openingBalancePaisa,
        totalSalesPaisa: 0, totalPaidPaisa: 0, isActive: true,
      };
      customers.push(customer);
    }
    ensureCatalogue(data); savePreview(data);
    return { ...customer };
  },
  async setCustomerActive(id, isActive) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { customers } = ensureCatalogue(data);
    const customer = customers.find((item) => item.id === id);
    if (!customer) throw new Error('Customer not found.');
    customer.isActive = isActive; savePreview(data);
    return { ...customer };
  },
  async getCustomerDetail(id): Promise<CustomerDetail> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { customers, sales, customerPayments } = ensureCatalogue(data);
    const customer = customers.find((item) => item.id === id);
    if (!customer) throw new Error('Customer not found.');
    type Raw = { id: string; date: string; kind: 'opening' | 'sale' | 'payment'; reference: string; description: string; debitPaisa: number; creditPaisa: number };
    const raw: Raw[] = [];
    if (customer.openingBalancePaisa > 0) raw.push({
      id: `opening-${id}`, date: new Date().toISOString().slice(0, 10), kind: 'opening',
      reference: 'Opening', description: 'Opening balance receivable',
      debitPaisa: customer.openingBalancePaisa, creditPaisa: 0,
    });
    for (const sale of sales.filter((item) => item.customerId === id)) raw.push({
      id: `sale-${sale.id}`, date: sale.date, kind: 'sale', reference: sale.invoiceNo,
      description: 'Sale invoice', debitPaisa: sale.totalPaisa, creditPaisa: 0,
    });
    for (const payment of customerPayments.filter((item) => item.customerId === id)) raw.push({
      id: `payment-${payment.id}`, date: payment.date, kind: 'payment',
      reference: sales.find((sale) => sale.id === payment.saleId)?.invoiceNo || payment.reference || 'Receipt',
      description: `Received by ${payment.method}${payment.notes ? ` — ${payment.notes}` : ''}`,
      debitPaisa: 0, creditPaisa: payment.amountPaisa,
    });
    raw.sort((a, b) => a.date.localeCompare(b.date));
    let balance = 0;
    const ledger = raw.map((entry) => {
      balance += entry.debitPaisa - entry.creditPaisa;
      return { ...entry, balancePaisa: balance };
    }).reverse();
    return { customer: { ...customer }, ledger, sales: sales.filter((sale) => sale.customerId === id) };
  },
  async createSale(input): Promise<SaleDetail> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { brands, products, handsets, handsetEvents, customers, sales, saleItems, customerPayments } = ensureCatalogue(data);
    const customer = input.customerId ? customers.find((item) => item.id === input.customerId) : null;
    if (input.customerId && !customer) throw new Error('Customer not found.');
    if (customer && !customer.isActive) throw new Error('This customer is inactive.');
    if (input.lines.length === 0) throw new Error('Add at least one item to the sale.');
    const seen = new Set<string>();
    const prepared = input.lines.map((line) => {
      const product = products.find((item) => item.id === line.productId);
      if (!product) throw new Error('Product not found.');
      if (line.unitPricePaisa <= 0) throw new Error(`Enter a selling price for ${product.name}.`);
      if (product.trackImei) {
        const handset = handsets.find((item) => item.id === line.handsetId);
        if (!handset) throw new Error(`Choose the exact IMEI handset for ${product.name}.`);
        if (seen.has(handset.id)) throw new Error('The same handset appears more than once in this sale.');
        seen.add(handset.id);
        if (handset.status !== 'in_stock' && handset.status !== 'reserved') {
          throw new Error(`IMEI ${handset.imei1} is ${handset.status.replaceAll('_', ' ')} and cannot be sold.`);
        }
        return { line, product, handset, quantity: 1, unitCostPaisa: handset.totalCostPaisa, lineTotal: line.unitPricePaisa };
      }
      if (line.quantity > product.quantityOnHand) {
        throw new Error(`Only ${product.quantityOnHand} unit(s) of ${product.name} are in stock.`);
      }
      const unitCostPaisa = product.avgCostPaisa > 0 ? product.avgCostPaisa : product.defaultPurchasePaisa;
      return { line, product, handset: null, quantity: line.quantity, unitCostPaisa, lineTotal: line.quantity * line.unitPricePaisa };
    });
    const subtotalPaisa = prepared.reduce((sum, item) => sum + item.lineTotal, 0);
    const revenue = subtotalPaisa - input.discountPaisa;
    const totalPaisa = revenue + input.taxPaisa;
    if (revenue < 0) throw new Error('Discount cannot be greater than the sale subtotal.');
    if (totalPaisa <= 0) throw new Error('Sale total must be greater than zero.');
    if (input.paidPaisa > totalPaisa) throw new Error('Paid amount cannot be greater than the sale total.');
    if (!customer && input.paidPaisa < totalPaisa) {
      throw new Error('Choose a customer for a credit/partial-payment sale, or collect the full amount from a walk-in customer.');
    }
    const costPaisa = prepared.reduce((sum, item) => sum + item.quantity * item.unitCostPaisa, 0);
    const sale: Sale = {
      id: crypto.randomUUID(), invoiceNo: `INV-${String(sales.length + 1).padStart(6, '0')}`,
      customerId: customer?.id ?? null, customerName: customer?.name ?? 'Walk-in Customer',
      customerPhone: customer?.phone ?? '', date: input.date, subtotalPaisa,
      discountPaisa: input.discountPaisa, taxPaisa: input.taxPaisa, totalPaisa, costPaisa,
      grossProfitPaisa: revenue - costPaisa, paidPaisa: input.paidPaisa,
      balancePaisa: totalPaisa - input.paidPaisa, status: 'posted', notes: input.notes,
      itemCount: prepared.length, handsetCount: prepared.filter((item) => item.handset).length,
    };
    const items: SaleItem[] = [];
    const nowIso = new Date().toISOString();
    for (const item of prepared) {
      if (item.handset) {
        item.handset.status = 'sold';
        item.handset.saleId = sale.id;
        item.handset.sellingPricePaisa = item.line.unitPricePaisa;
        item.handset.updatedAt = nowIso;
        (handsetEvents[item.handset.id] ??= []).unshift({
          id: crypto.randomUUID(), kind: 'handset_sold', title: 'Handset Sold',
          description: `IMEI ${item.handset.imei1} · sold on ${sale.invoiceNo}`, date: nowIso,
        });
      } else {
        item.product.quantityOnHand -= item.quantity;
      }
      refreshProduct(item.product, brands, handsets);
      items.push({
        id: crypto.randomUUID(), productId: item.product.id,
        productName: `${item.product.name} ${item.product.model}`.trim(),
        handsetId: item.handset?.id ?? null, imei1: item.handset?.imei1 ?? '',
        imei2: item.handset?.imei2 ?? '', serialNumber: item.handset?.serialNumber ?? '',
        quantity: item.quantity, unitPricePaisa: item.line.unitPricePaisa,
        unitCostPaisa: item.unitCostPaisa, lineTotalPaisa: item.lineTotal,
        lineProfitPaisa: item.lineTotal - item.quantity * item.unitCostPaisa,
      });
    }
    sales.unshift(sale);
    saleItems[sale.id] = items;
    if (input.paidPaisa > 0) customerPayments.push({
      id: crypto.randomUUID(), customerId: customer?.id ?? '', saleId: sale.id,
      amountPaisa: input.paidPaisa, method: input.paymentMethod, date: input.date,
      reference: sale.invoiceNo, notes: 'Received with sale', createdAt: nowIso,
    });
    ensureCatalogue(data); savePreview(data);
    return { sale: { ...sale }, items, shop: data.state.shop };
  },
  async getSaleDetail(id): Promise<SaleDetail> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { sales, saleItems } = ensureCatalogue(data);
    const sale = sales.find((item) => item.id === id);
    if (!sale) throw new Error('Sale not found.');
    return { sale: { ...sale }, items: saleItems[id] ?? [], shop: data.state.shop };
  },
  async receiveCustomerPayment(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { customers, sales, customerPayments } = ensureCatalogue(data);
    const customer = customers.find((item) => item.id === input.customerId);
    if (!customer) throw new Error('Customer not found.');
    if (input.amountPaisa <= 0) throw new Error('Receipt amount must be greater than zero.');
    if (input.amountPaisa > customer.balancePaisa) throw new Error('Receipt is greater than the customer balance.');
    const target = input.saleId ? sales.find((sale) => sale.id === input.saleId) : undefined;
    if (input.saleId && !target) throw new Error('Sale not found.');
    if (target && input.amountPaisa > target.balancePaisa) throw new Error('Receipt is greater than this sale invoice balance.');
    customerPayments.push({
      id: crypto.randomUUID(), customerId: customer.id, saleId: input.saleId,
      amountPaisa: input.amountPaisa, method: input.method, date: input.date,
      reference: input.reference, notes: input.notes, createdAt: new Date().toISOString(),
    });
    let remaining = input.amountPaisa;
    const invoices = target ? [target] : [...sales]
      .filter((sale) => sale.customerId === customer.id && sale.balancePaisa > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    for (const invoice of invoices) {
      if (remaining <= 0) break;
      const allocation = Math.min(remaining, invoice.balancePaisa);
      invoice.paidPaisa += allocation;
      invoice.balancePaisa -= allocation;
      remaining -= allocation;
    }
    ensureCatalogue(data); savePreview(data);
    return { ...customer };
  },
  async getPaymentOverview(): Promise<PaymentOverview> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const overview = buildPaymentOverview(data);
    savePreview(data);
    return overview;
  },
  async getAccountLedger(method): Promise<AccountLedgerEntry[]> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const overview = buildPaymentOverview(data);
    const opening = method === 'cash' ? data.openingCashPaisa
      : method === 'bank' ? data.openingBankPaisa : 0;
    const entries: AccountLedgerEntry[] = [];
    let balance = 0;
    if (opening > 0) {
      balance += opening;
      entries.push({
        id: `opening-${method}`, date: new Date().toISOString().slice(0, 10),
        voucherNo: 'OPENING', sourceType: 'opening_balance', description: 'Opening balance',
        debitPaisa: opening, creditPaisa: 0, balancePaisa: balance,
      });
    }
    const payments = [...overview.payments]
      .filter((payment) => payment.method === method)
      .sort((a, b) => `${a.date} ${a.createdAt}`.localeCompare(`${b.date} ${b.createdAt}`));
    for (const payment of payments) {
      balance += payment.direction === 'in' ? payment.amountPaisa : -payment.amountPaisa;
      entries.push({
        id: payment.id, date: payment.date, voucherNo: payment.invoiceNo || payment.reference || 'PAYMENT',
        sourceType: payment.partyType,
        description: `${payment.direction === 'in' ? 'Received from' : 'Paid to'} ${payment.partyName}${payment.notes ? ` — ${payment.notes}` : ''}`,
        debitPaisa: payment.direction === 'in' ? payment.amountPaisa : 0,
        creditPaisa: payment.direction === 'out' ? payment.amountPaisa : 0,
        balancePaisa: balance,
      });
    }
    return entries.reverse();
  },
  async transferMoney(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    if (input.fromMethod === input.toMethod) throw new Error('Choose two different accounts for the transfer.');
    if (input.amountPaisa <= 0) throw new Error('Transfer amount must be greater than zero.');
    const before = buildPaymentOverview(data);
    const balance = before.accounts.find((account) => account.method === input.fromMethod)?.balancePaisa ?? 0;
    if (input.amountPaisa > balance) throw new Error('Transfer is greater than the selected account balance.');
    const { moneyPayments } = ensureCatalogue(data);
    const createdAt = new Date().toISOString();
    moneyPayments.push(
      {
        id: crypto.randomUUID(), direction: 'out', partyType: 'transfer', partyId: null,
        partyName: 'Internal Transfer', saleId: null, purchaseId: null, invoiceNo: '',
        method: input.fromMethod, amountPaisa: input.amountPaisa, date: input.date,
        reference: input.reference, notes: `Transfer to ${input.toMethod}`, createdAt,
      },
      {
        id: crypto.randomUUID(), direction: 'in', partyType: 'transfer', partyId: null,
        partyName: 'Internal Transfer', saleId: null, purchaseId: null, invoiceNo: '',
        method: input.toMethod, amountPaisa: input.amountPaisa, date: input.date,
        reference: input.reference, notes: `Transfer from ${input.fromMethod}`, createdAt,
      },
    );
    savePreview(data);
    return buildPaymentOverview(data);
  },
  async recordOwnerCapital(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    if (input.amountPaisa <= 0) throw new Error('Amount must be greater than zero.');
    const before = buildPaymentOverview(data);
    const balance = before.accounts.find((account) => account.method === input.method)?.balancePaisa ?? 0;
    if (input.kind === 'withdrawal' && input.amountPaisa > balance) {
      throw new Error('Withdrawal is greater than the selected account balance.');
    }
    const { moneyPayments } = ensureCatalogue(data);
    moneyPayments.push({
      id: crypto.randomUUID(), direction: input.kind === 'deposit' ? 'in' : 'out',
      partyType: 'owner', partyId: null, partyName: 'Owner Capital',
      saleId: null, purchaseId: null, invoiceNo: '', method: input.method,
      amountPaisa: input.amountPaisa, date: input.date, reference: input.reference,
      notes: input.notes || (input.kind === 'deposit' ? 'Owner capital deposit' : 'Owner capital withdrawal'),
      createdAt: new Date().toISOString(),
    });
    savePreview(data);
    return buildPaymentOverview(data);
  },
  async getAccountingOverview(fromDate, toDate): Promise<AccountingOverview> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const overview = buildAccountingOverview(data, fromDate, toDate);
    savePreview(data);
    return overview;
  },
  async saveAccount(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { customAccounts } = ensureCatalogue(data);
    const code = input.code.trim().toUpperCase();
    const existing = buildAccountingOverview(data).accounts.some((account) => account.code === code);
    if (existing) throw new Error(`Account code ${code} already exists.`);
    const account: ChartAccount = {
      id: crypto.randomUUID(), code, name: input.name.trim(), type: input.type,
      isSystem: false, isActive: true, debitPaisa: 0, creditPaisa: 0, balancePaisa: 0,
    };
    customAccounts.push(account);
    savePreview(data);
    return { ...account };
  },
  async createManualJournal(input): Promise<JournalEntryDetail> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { manualJournals } = ensureCatalogue(data);
    const accounts = buildAccountingOverview(data).accounts;
    if (input.lines.length < 2) throw new Error('A journal entry needs at least two lines.');
    for (const line of input.lines) {
      if (!accounts.some((account) => account.code === line.accountCode)) {
        throw new Error(`Account ${line.accountCode} does not exist.`);
      }
      if ((line.debitPaisa > 0) === (line.creditPaisa > 0)) {
        throw new Error('Each journal line must have either a debit or a credit amount.');
      }
    }
    const debit = input.lines.reduce((sum, line) => sum + line.debitPaisa, 0);
    const credit = input.lines.reduce((sum, line) => sum + line.creditPaisa, 0);
    if (debit !== credit) throw new Error('Journal does not balance.');
    const detail: JournalEntryDetail = {
      entry: {
        id: crypto.randomUUID(),
        voucherNo: `JV-${String(manualJournals.length + 1).padStart(6, '0')}`,
        date: input.date, sourceType: 'manual_journal', sourceId: null,
        description: input.description.trim(), status: 'posted',
        reversalOfId: null, reversedById: null,
        totalDebitPaisa: debit, totalCreditPaisa: credit,
        lineCount: input.lines.length, createdAt: new Date().toISOString(),
      },
      lines: input.lines.map((line) => {
        const account = accounts.find((item) => item.code === line.accountCode)!;
        return {
          id: crypto.randomUUID(), accountId: account.id, accountCode: account.code,
          accountName: account.name, accountType: account.type,
          debitPaisa: line.debitPaisa, creditPaisa: line.creditPaisa, memo: line.memo,
        };
      }),
    };
    manualJournals.push(detail);
    savePreview(data);
    return detail;
  },
  async getJournalDetail(id): Promise<JournalEntryDetail> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { manualJournals } = ensureCatalogue(data);
    const detail = manualJournals.find((journal) => journal.entry.id === id);
    if (!detail) throw new Error('Journal entry not found in browser preview.');
    return detail;
  },
  async reverseJournal(id, date, reason): Promise<JournalEntryDetail> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { manualJournals } = ensureCatalogue(data);
    const original = manualJournals.find((journal) => journal.entry.id === id);
    if (!original) throw new Error('Journal entry not found.');
    if (original.entry.reversedById) throw new Error('This journal entry has already been reversed.');
    const detail: JournalEntryDetail = {
      entry: {
        id: crypto.randomUUID(),
        voucherNo: `JV-${String(manualJournals.length + 1).padStart(6, '0')}`,
        date, sourceType: 'manual_journal', sourceId: id,
        description: `Reversal of ${original.entry.voucherNo}: ${reason.trim()}`,
        status: 'posted', reversalOfId: id, reversedById: null,
        totalDebitPaisa: original.entry.totalCreditPaisa,
        totalCreditPaisa: original.entry.totalDebitPaisa,
        lineCount: original.lines.length, createdAt: new Date().toISOString(),
      },
      lines: original.lines.map((line) => ({
        ...line, id: crypto.randomUUID(),
        debitPaisa: line.creditPaisa, creditPaisa: line.debitPaisa,
        memo: `Reversal of ${original.entry.voucherNo}`,
      })),
    };
    original.entry.reversedById = detail.entry.id;
    manualJournals.push(detail);
    savePreview(data);
    return detail;
  },
  async getExpenseOverview(): Promise<ExpenseOverview> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { expenseCategories, expenses } = ensureCatalogue(data);
    const posted = expenses.filter((expense) => expense.status === 'posted');
    const nowDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
    savePreview(data);
    return {
      categories: [...expenseCategories],
      expenses: [...expenses],
      totals: {
        totalPaisa: posted.reduce((sum, expense) => sum + expense.amountPaisa, 0),
        thisMonthPaisa: posted.filter((expense) => expense.date.startsWith(nowDate.slice(0, 7)))
          .reduce((sum, expense) => sum + expense.amountPaisa, 0),
        todayPaisa: posted.filter((expense) => expense.date === nowDate)
          .reduce((sum, expense) => sum + expense.amountPaisa, 0),
        count: posted.length,
      },
    };
  },
  async saveExpenseCategory(name) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { expenseCategories } = ensureCatalogue(data);
    const clean = name.trim().replace(/\s+/g, ' ');
    if (expenseCategories.some((category) => category.name.toLowerCase() === clean.toLowerCase())) {
      throw new Error(`Expense category "${clean}" already exists.`);
    }
    const category: ExpenseCategory = {
      id: crypto.randomUUID(), name: clean,
      accountCode: String(6200 + expenseCategories.filter((item) => Number(item.accountCode) >= 6200).length * 10),
      isActive: true, totalPaisa: 0,
    };
    expenseCategories.push(category);
    savePreview(data);
    return { ...category };
  },
  async createExpense(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { expenseCategories, expenses, moneyPayments } = ensureCatalogue(data);
    const category = expenseCategories.find((item) => item.id === input.categoryId);
    if (!category) throw new Error('Expense category not found.');
    if (input.amountPaisa <= 0) throw new Error('Expense amount must be greater than zero.');
    const expense: Expense = {
      id: crypto.randomUUID(), categoryId: category.id, categoryName: category.name,
      date: input.date, amountPaisa: input.amountPaisa, method: input.method,
      description: input.description, status: 'posted', createdAt: new Date().toISOString(),
    };
    expenses.unshift(expense);
    moneyPayments.push({
      id: crypto.randomUUID(), direction: 'out', partyType: 'expense', partyId: null,
      partyName: category.name, saleId: null, purchaseId: null, invoiceNo: '',
      method: input.method, amountPaisa: input.amountPaisa, date: input.date,
      reference: category.name, notes: input.description, createdAt: expense.createdAt,
    });
    ensureCatalogue(data); savePreview(data);
    return { ...expense };
  },
  async voidExpense(id, reason) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { expenses, moneyPayments } = ensureCatalogue(data);
    const expense = expenses.find((item) => item.id === id);
    if (!expense) throw new Error('Expense not found.');
    if (expense.status !== 'posted') throw new Error('This expense has already been voided.');
    expense.status = 'voided';
    moneyPayments.push({
      id: crypto.randomUUID(), direction: 'in', partyType: 'expense', partyId: null,
      partyName: expense.categoryName, saleId: null, purchaseId: null, invoiceNo: '',
      method: expense.method, amountPaisa: expense.amountPaisa,
      date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }),
      reference: expense.categoryName, notes: `Void: ${reason}`, createdAt: new Date().toISOString(),
    });
    ensureCatalogue(data); savePreview(data);
    return { ...expense };
  },
  async getReturnOverview(): Promise<ReturnOverview> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { returns, sales, purchases, handsets } = ensureCatalogue(data);
    savePreview(data);
    return {
      returns: [...returns],
      sales: [...sales],
      purchases: [...purchases],
      availableHandsets: handsets.filter((handset) => handset.status === 'in_stock' || handset.status === 'reserved'),
      totals: {
        returnCount: returns.length,
        saleReturnsPaisa: returns.filter((item) => item.kind === 'sale_return')
          .reduce((sum, item) => sum + item.totalPaisa, 0),
        purchaseReturnsPaisa: returns.filter((item) => item.kind === 'purchase_return')
          .reduce((sum, item) => sum + item.totalPaisa, 0),
        exchanges: returns.filter((item) => item.kind === 'exchange').length,
        refundsPaisa: returns.reduce((sum, item) => sum + item.refundPaisa, 0),
      },
    };
  },
  async createSaleReturn(input): Promise<ReturnRecord> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { brands, products, handsets, sales, saleItems, returns, moneyPayments } = ensureCatalogue(data);
    const sale = sales.find((item) => item.id === input.saleId);
    if (!sale) throw new Error('Sale not found.');
    const soldItems = saleItems[sale.id] ?? [];
    const total = input.lines.reduce((sum, line) => sum + line.quantity * line.unitValuePaisa, 0);
    if (input.refundPaisa > total) throw new Error('Refund cannot be greater than the return value.');
    if (!sale.customerId && input.refundPaisa !== total) throw new Error('A walk-in customer return must be refunded in full.');
    const items = input.lines.map((line) => {
      const sold = soldItems.find((item) => line.handsetId ? item.handsetId === line.handsetId : !item.handsetId && item.productId === line.productId);
      if (!sold) throw new Error('Returned item was not part of this sale invoice.');
      if (line.handsetId) {
        const handset = handsets.find((item) => item.id === line.handsetId);
        if (!handset || handset.status !== 'sold') throw new Error('This handset is not currently sold.');
        if (line.condition === 'in_stock' && input.inspectionNote.trim().length < 3) {
          throw new Error('An inspection note is required before a returned handset goes back to sellable stock.');
        }
        handset.status = line.condition;
        handset.saleId = null;
      } else {
        const product = products.find((item) => item.id === line.productId)!;
        product.quantityOnHand += line.quantity;
        refreshProduct(product, brands, handsets);
      }
      return {
        id: crypto.randomUUID(), productId: line.productId, productName: sold.productName,
        handsetId: line.handsetId ?? null, imei1: sold.imei1, quantity: line.quantity,
        unitValuePaisa: line.unitValuePaisa, unitCostPaisa: sold.unitCostPaisa, condition: line.condition,
      };
    });
    const record: ReturnRecord = {
      id: crypto.randomUUID(), returnNo: `RET-${String(returns.length + 1).padStart(6, '0')}`,
      kind: 'sale_return', saleId: sale.id, purchaseId: null, customerId: sale.customerId,
      supplierId: null, partyName: sale.customerName, invoiceNo: sale.invoiceNo,
      date: input.date, totalPaisa: total, refundPaisa: input.refundPaisa, method: input.method,
      exchangeHandsetId: null, exchangeImei: '', exchangeProductName: '',
      exchangeNewPricePaisa: 0, exchangePaidPaisa: 0, status: 'posted', notes: input.notes, items,
    };
    returns.unshift(record);
    sale.balancePaisa -= total - input.refundPaisa;
    if (input.refundPaisa > 0) moneyPayments.push({
      id: crypto.randomUUID(), direction: 'out', partyType: 'customer', partyId: sale.customerId,
      partyName: sale.customerName, saleId: sale.id, purchaseId: null, invoiceNo: sale.invoiceNo,
      method: input.method, amountPaisa: input.refundPaisa, date: input.date,
      reference: record.returnNo, notes: 'Sale return refund', createdAt: new Date().toISOString(),
    });
    ensureCatalogue(data); savePreview(data);
    return record;
  },
  async createPurchaseReturn(input): Promise<ReturnRecord> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { brands, products, handsets, purchases, purchaseItems, returns, moneyPayments } = ensureCatalogue(data);
    const purchase = purchases.find((item) => item.id === input.purchaseId);
    if (!purchase) throw new Error('Purchase not found.');
    const boughtItems = purchaseItems[purchase.id] ?? [];
    const total = input.lines.reduce((sum, line) => sum + line.quantity * line.unitValuePaisa, 0);
    if (input.refundReceivedPaisa > total) throw new Error('Refund received cannot be greater than the return value.');
    const items = input.lines.map((line) => {
      const bought = boughtItems.find((item) => line.handsetId ? item.handsetId === line.handsetId : !item.handsetId && item.productId === line.productId);
      if (!bought) throw new Error('Returned item was not part of this purchase invoice.');
      if (line.handsetId) {
        const handset = handsets.find((item) => item.id === line.handsetId);
        if (!handset || handset.status === 'sold') throw new Error('This handset cannot be returned to the supplier.');
        handset.status = 'returned';
      } else {
        const product = products.find((item) => item.id === line.productId)!;
        if (product.quantityOnHand < line.quantity) throw new Error('Not enough stock for this return.');
        product.quantityOnHand -= line.quantity;
        refreshProduct(product, brands, handsets);
      }
      return {
        id: crypto.randomUUID(), productId: line.productId, productName: bought.productName,
        handsetId: line.handsetId ?? null, imei1: bought.imei1, quantity: line.quantity,
        unitValuePaisa: line.unitValuePaisa, unitCostPaisa: bought.unitPricePaisa, condition: 'returned',
      };
    });
    const record: ReturnRecord = {
      id: crypto.randomUUID(), returnNo: `RET-${String(returns.length + 1).padStart(6, '0')}`,
      kind: 'purchase_return', saleId: null, purchaseId: purchase.id, customerId: null,
      supplierId: purchase.supplierId, partyName: purchase.supplierName, invoiceNo: purchase.invoiceNo,
      date: input.date, totalPaisa: total, refundPaisa: input.refundReceivedPaisa, method: input.method,
      exchangeHandsetId: null, exchangeImei: '', exchangeProductName: '',
      exchangeNewPricePaisa: 0, exchangePaidPaisa: 0, status: 'posted', notes: input.notes, items,
    };
    returns.unshift(record);
    purchase.balancePaisa -= total - input.refundReceivedPaisa;
    if (input.refundReceivedPaisa > 0) moneyPayments.push({
      id: crypto.randomUUID(), direction: 'in', partyType: 'supplier', partyId: purchase.supplierId,
      partyName: purchase.supplierName, saleId: null, purchaseId: purchase.id, invoiceNo: purchase.invoiceNo,
      method: input.method, amountPaisa: input.refundReceivedPaisa, date: input.date,
      reference: record.returnNo, notes: 'Purchase return refund received', createdAt: new Date().toISOString(),
    });
    ensureCatalogue(data); savePreview(data);
    return record;
  },
  async createExchange(input): Promise<ReturnRecord> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { handsets, sales, returns, customerPayments } = ensureCatalogue(data);
    const sale = sales.find((item) => item.id === input.saleId);
    const oldHandset = handsets.find((item) => item.id === input.oldHandsetId);
    const newHandset = handsets.find((item) => item.id === input.newHandsetId);
    if (!sale || !oldHandset || !newHandset) throw new Error('Sale or handset not found.');
    if (oldHandset.status !== 'sold') throw new Error('The old handset is not currently sold.');
    if (newHandset.status !== 'in_stock' && newHandset.status !== 'reserved') throw new Error('The new handset is not available.');
    if (input.condition === 'in_stock' && input.inspectionNote.trim().length < 3) {
      throw new Error('An inspection note is required before the exchanged handset goes back to sellable stock.');
    }
    oldHandset.status = input.condition;
    oldHandset.saleId = null;
    newHandset.status = 'sold';
    newHandset.saleId = sale.id;
    newHandset.sellingPricePaisa = input.newPricePaisa;
    const record: ReturnRecord = {
      id: crypto.randomUUID(), returnNo: `RET-${String(returns.length + 1).padStart(6, '0')}`,
      kind: 'exchange', saleId: sale.id, purchaseId: null, customerId: sale.customerId,
      supplierId: null, partyName: sale.customerName, invoiceNo: sale.invoiceNo,
      date: input.date, totalPaisa: input.oldValuePaisa, refundPaisa: input.refundPaisa,
      method: input.method, exchangeHandsetId: newHandset.id, exchangeImei: newHandset.imei1,
      exchangeProductName: newHandset.productName, exchangeNewPricePaisa: input.newPricePaisa,
      exchangePaidPaisa: input.paidPaisa, status: 'posted', notes: input.notes,
      items: [{
        id: crypto.randomUUID(), productId: oldHandset.productId, productName: oldHandset.productName,
        handsetId: oldHandset.id, imei1: oldHandset.imei1, quantity: 1,
        unitValuePaisa: input.oldValuePaisa, unitCostPaisa: oldHandset.totalCostPaisa,
        condition: input.condition,
      }],
    };
    returns.unshift(record);
    sale.balancePaisa += input.newPricePaisa - input.oldValuePaisa - input.paidPaisa + input.refundPaisa;
    if (input.paidPaisa > 0) customerPayments.push({
      id: crypto.randomUUID(), customerId: sale.customerId ?? '', saleId: sale.id,
      amountPaisa: input.paidPaisa, method: input.method, date: input.date,
      reference: record.returnNo, notes: 'Exchange difference paid', createdAt: new Date().toISOString(),
    });
    ensureCatalogue(data); savePreview(data);
    return record;
  },
  async getReportOverview(fromDate, toDate): Promise<ReportOverview> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const {
      brands, products, handsets, sales, saleItems, purchases, expenses, returns,
      customers, suppliers, moneyPayments,
    } = ensureCatalogue(data);
    const inRange = (date: string) => date >= fromDate && date <= toDate;
    const rangeSales = sales.filter((sale) => inRange(sale.date));
    const rangePurchases = purchases.filter((purchase) => inRange(purchase.date));
    const rangeExpenses = expenses.filter((expense) => expense.status === 'posted' && inRange(expense.date));
    const rangeReturns = returns.filter((item) => inRange(item.date));
    const salesPaisa = rangeSales.reduce((sum, sale) => sum + sale.totalPaisa, 0)
      - rangeReturns.filter((item) => item.kind === 'sale_return').reduce((sum, item) => sum + item.totalPaisa, 0)
      + rangeReturns.filter((item) => item.kind === 'exchange')
        .reduce((sum, item) => sum + item.exchangeNewPricePaisa - item.totalPaisa, 0);
    const purchasesPaisa = rangePurchases.reduce((sum, purchase) => sum + purchase.totalPaisa, 0)
      - rangeReturns.filter((item) => item.kind === 'purchase_return').reduce((sum, item) => sum + item.totalPaisa, 0);
    const grossProfitPaisa = rangeSales.reduce((sum, sale) => sum + sale.grossProfitPaisa, 0);
    const expensesPaisa = rangeExpenses.reduce((sum, expense) => sum + expense.amountPaisa, 0);
    const dailyMap = new Map<string, { date: string; salesPaisa: number; purchasesPaisa: number; expensesPaisa: number }>();
    const daily = (date: string) => {
      const row = dailyMap.get(date) ?? { date, salesPaisa: 0, purchasesPaisa: 0, expensesPaisa: 0 };
      dailyMap.set(date, row);
      return row;
    };
    rangeSales.forEach((sale) => { daily(sale.date).salesPaisa += sale.totalPaisa; });
    rangePurchases.forEach((purchase) => { daily(purchase.date).purchasesPaisa += purchase.totalPaisa; });
    rangeExpenses.forEach((expense) => { daily(expense.date).expensesPaisa += expense.amountPaisa; });
    const brandMap = new Map<string, { label: string; sublabel: string; quantity: number; amountPaisa: number; profitPaisa: number }>();
    const productMap = new Map<string, { label: string; sublabel: string; quantity: number; amountPaisa: number; profitPaisa: number }>();
    for (const sale of rangeSales) {
      for (const item of saleItems[sale.id] ?? []) {
        const product = products.find((candidate) => candidate.id === item.productId);
        const brand = brands.find((candidate) => candidate.id === product?.brandId);
        const brandRow = brandMap.get(brand?.name ?? 'Other') ?? {
          label: brand?.name ?? 'Other', sublabel: '', quantity: 0, amountPaisa: 0, profitPaisa: 0,
        };
        brandRow.quantity += item.quantity;
        brandRow.amountPaisa += item.quantity * item.unitPricePaisa;
        brandRow.profitPaisa += item.quantity * (item.unitPricePaisa - item.unitCostPaisa);
        brandMap.set(brandRow.label, brandRow);
        const productRow = productMap.get(item.productId) ?? {
          label: item.productName, sublabel: brand?.name ?? '', quantity: 0, amountPaisa: 0, profitPaisa: 0,
        };
        productRow.quantity += item.quantity;
        productRow.amountPaisa += item.quantity * item.unitPricePaisa;
        productRow.profitPaisa += item.quantity * (item.unitPricePaisa - item.unitCostPaisa);
        productMap.set(item.productId, productRow);
      }
    }
    const inventoryValuePaisa = products.reduce((sum, product) => sum + product.stockValuePaisa, 0)
      + handsets.filter((handset) => handset.status === 'in_stock' || handset.status === 'reserved')
        .reduce((sum, handset) => sum + handset.totalCostPaisa, 0);
    savePreview(data);
    return {
      fromDate, toDate,
      totals: {
        salesPaisa, purchasesPaisa, grossProfitPaisa, expensesPaisa,
        netProfitPaisa: grossProfitPaisa - expensesPaisa,
        saleCount: rangeSales.length, purchaseCount: rangePurchases.length,
        returnsPaisa: rangeReturns.reduce((sum, item) => sum + item.totalPaisa, 0),
        inventoryValuePaisa,
        receivablePaisa: customers.reduce((sum, customer) => sum + Math.max(0, customer.balancePaisa), 0),
        payablePaisa: suppliers.reduce((sum, supplier) => sum + Math.max(0, supplier.balancePaisa), 0),
      },
      daily: [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
      brandSales: [...brandMap.values()].sort((a, b) => b.amountPaisa - a.amountPaisa),
      productSales: [...productMap.values()].sort((a, b) => b.amountPaisa - a.amountPaisa),
      customerBalances: customers.filter((customer) => customer.balancePaisa !== 0).map((customer) => ({
        label: customer.name, sublabel: customer.phone, quantity: 0,
        amountPaisa: customer.balancePaisa, profitPaisa: 0,
      })),
      supplierBalances: suppliers.filter((supplier) => supplier.balancePaisa !== 0).map((supplier) => ({
        label: supplier.name, sublabel: supplier.phone, quantity: 0,
        amountPaisa: supplier.balancePaisa, profitPaisa: 0,
      })),
      lowStock: products.filter((product) => product.isActive && product.quantityOnHand <= product.reorderLevel)
        .map((product) => ({
          label: `${product.brandName} ${product.name} ${product.model}`,
          sublabel: [product.ram, product.storage, product.color].filter(Boolean).join(' · '),
          quantity: product.quantityOnHand, amountPaisa: product.stockValuePaisa, profitPaisa: 0,
        })),
      paymentMethods: Object.values(moneyPayments.filter((payment) => inRange(payment.date))
        .reduce<Record<string, { label: string; sublabel: string; quantity: number; amountPaisa: number; profitPaisa: number }>>((groups, payment) => {
          const key = `${payment.method}-${payment.direction}`;
          groups[key] ??= { label: payment.method, sublabel: payment.direction, quantity: 0, amountPaisa: 0, profitPaisa: 0 };
          groups[key].quantity += 1;
          groups[key].amountPaisa += payment.amountPaisa;
          return groups;
        }, {})),
      expenseCategories: Object.values(rangeExpenses
        .reduce<Record<string, { label: string; sublabel: string; quantity: number; amountPaisa: number; profitPaisa: number }>>((groups, expense) => {
          groups[expense.categoryName] ??= {
            label: expense.categoryName, sublabel: '', quantity: 0, amountPaisa: 0, profitPaisa: 0,
          };
          groups[expense.categoryName].quantity += 1;
          groups[expense.categoryName].amountPaisa += expense.amountPaisa;
          return groups;
        }, {})),
    };
  },
  async getWarrantyRepairOverview(): Promise<WarrantyRepairOverview> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { warranties, repairs, handsets, customers } = ensureCatalogue(data);
    const nowDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
    for (const warranty of warranties) {
      warranty.daysRemaining = Math.ceil(
        (Date.parse(`${warranty.expiryDate}T00:00:00Z`) - Date.parse(`${nowDate}T00:00:00Z`)) / 86400000,
      );
      if (warranty.status === 'active' && warranty.daysRemaining < 0) warranty.status = 'expired';
    }
    savePreview(data);
    return {
      warranties: [...warranties], repairs: [...repairs], handsets: [...handsets],
      customers: customers.filter((customer) => customer.isActive),
      totals: {
        activeWarranties: warranties.filter((warranty) => warranty.status === 'active').length,
        expiringSoon: warranties.filter((warranty) =>
          warranty.status === 'active' && warranty.daysRemaining >= 0 && warranty.daysRemaining <= 30).length,
        openRepairs: repairs.filter((repair) =>
          ['received', 'in_progress', 'waiting_parts', 'ready'].includes(repair.status)).length,
        readyRepairs: repairs.filter((repair) => repair.status === 'ready').length,
        repairIncomePaisa: repairs.filter((repair) => repair.status === 'delivered')
          .reduce((sum, repair) => sum + repair.costPaisa, 0),
        repairBalancePaisa: repairs.filter((repair) => repair.status !== 'cancelled')
          .reduce((sum, repair) => sum + Math.max(0, repair.balancePaisa), 0),
      },
    };
  },
  async createWarranty(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { warranties, handsets, customers, sales } = ensureCatalogue(data);
    const handset = input.handsetId
      ? handsets.find((item) => item.id === input.handsetId)
      : handsets.find((item) => item.imei1 === input.imei.replace(/[\s-]/g, ''));
    const imei = handset?.imei1 ?? input.imei.replace(/[\s-]/g, '');
    if (!imei) throw new Error('Select a handset or enter an IMEI.');
    const sale = handset?.saleId ? sales.find((item) => item.id === handset.saleId) : undefined;
    const customerId = input.customerId || sale?.customerId || null;
    const customer = customers.find((item) => item.id === customerId);
    const nowDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
    const warranty: Warranty = {
      id: crypto.randomUUID(), handsetId: handset?.id ?? null, imei,
      productName: handset?.productName ?? '', customerId,
      customerName: customer?.name ?? '', provider: input.provider,
      startDate: input.startDate || nowDate, expiryDate: input.expiryDate,
      status: 'active', notes: input.notes,
      daysRemaining: Math.ceil(
        (Date.parse(`${input.expiryDate}T00:00:00Z`) - Date.parse(`${nowDate}T00:00:00Z`)) / 86400000,
      ),
    };
    warranties.unshift(warranty);
    if (handset) handset.warrantyExpiry = input.expiryDate;
    savePreview(data);
    return { ...warranty };
  },
  async setWarrantyStatus(id, status) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { warranties } = ensureCatalogue(data);
    const warranty = warranties.find((item) => item.id === id);
    if (!warranty) throw new Error('Warranty not found.');
    warranty.status = status;
    savePreview(data);
    return { ...warranty };
  },
  async createRepair(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { repairs, handsets, customers, moneyPayments } = ensureCatalogue(data);
    const handset = input.handsetId
      ? handsets.find((item) => item.id === input.handsetId)
      : handsets.find((item) => item.imei1 === input.imei.replace(/[\s-]/g, ''));
    const customer = customers.find((item) => item.id === input.customerId);
    if (!customer && input.customerName.trim().length < 2) {
      throw new Error('Select a customer or enter the customer name.');
    }
    const repair: Repair = {
      id: crypto.randomUUID(), jobNo: `JOB-${String(repairs.length + 1).padStart(6, '0')}`,
      customerId: customer?.id ?? null,
      customerName: input.customerName.trim() || customer?.name || '',
      customerPhone: input.customerPhone.trim() || customer?.phone || '',
      handsetId: handset?.id ?? null, imei: handset?.imei1 ?? input.imei.replace(/[\s-]/g, ''),
      device: input.device.trim() || handset?.productName || '', problem: input.problem,
      technician: input.technician, estimatedCostPaisa: input.estimatedCostPaisa,
      costPaisa: 0, paidPaisa: input.advancePaisa,
      balancePaisa: input.estimatedCostPaisa - input.advancePaisa,
      method: input.method, receivedDate: input.receivedDate,
      deliveryDate: input.deliveryDate, status: 'received', notes: input.notes,
    };
    repairs.unshift(repair);
    if (handset && ['in_stock', 'reserved', 'defective', 'returned'].includes(handset.status)) {
      handset.status = 'under_repair';
    }
    if (input.advancePaisa > 0) moneyPayments.push({
      id: crypto.randomUUID(), direction: 'in', partyType: 'customer',
      partyId: customer?.id ?? null, partyName: repair.customerName, saleId: null,
      purchaseId: null, invoiceNo: '', method: input.method,
      amountPaisa: input.advancePaisa, date: input.receivedDate,
      reference: repair.jobNo, notes: 'Repair advance', createdAt: new Date().toISOString(),
    });
    savePreview(data);
    return { ...repair };
  },
  async updateRepair(id, input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { repairs, handsets, moneyPayments } = ensureCatalogue(data);
    const repair = repairs.find((item) => item.id === id);
    if (!repair) throw new Error('Repair job not found.');
    if (repair.status === 'delivered' || repair.status === 'cancelled') {
      throw new Error(`This repair job is already ${repair.status}.`);
    }
    repair.paidPaisa += input.additionalPaidPaisa;
    repair.status = input.status;
    repair.technician = input.technician.trim() || repair.technician;
    repair.method = input.method;
    repair.deliveryDate = input.deliveryDate || repair.deliveryDate;
    repair.notes = input.notes.trim() || repair.notes;
    if (input.status === 'delivered') {
      repair.costPaisa = input.finalCostPaisa > 0
        ? input.finalCostPaisa : Math.max(repair.costPaisa, repair.estimatedCostPaisa);
      if (repair.paidPaisa > repair.costPaisa) {
        repair.paidPaisa -= input.additionalPaidPaisa;
        throw new Error('Repair payment cannot be greater than the final repair cost.');
      }
    } else if (input.finalCostPaisa > 0) {
      repair.costPaisa = input.finalCostPaisa;
    }
    const charge = repair.status === 'delivered'
      ? repair.costPaisa : Math.max(repair.costPaisa, repair.estimatedCostPaisa);
    repair.balancePaisa = charge - repair.paidPaisa;
    if (input.additionalPaidPaisa > 0) moneyPayments.push({
      id: crypto.randomUUID(), direction: 'in', partyType: 'customer',
      partyId: repair.customerId, partyName: repair.customerName, saleId: null,
      purchaseId: null, invoiceNo: '', method: input.method,
      amountPaisa: input.additionalPaidPaisa,
      date: input.deliveryDate || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }),
      reference: repair.jobNo, notes: 'Repair payment', createdAt: new Date().toISOString(),
    });
    if (repair.handsetId && (input.status === 'delivered' || input.status === 'cancelled')) {
      const handset = handsets.find((item) => item.id === repair.handsetId);
      if (handset?.status === 'under_repair') handset.status = 'returned';
    }
    savePreview(data);
    return { ...repair };
  },
  async getAdminOverview(): Promise<AdminOverview> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { users } = ensureCatalogue(data);
    savePreview(data);
    return { users: [...users], audit: [], currentUser: data.state.user };
  },
  async saveUser(input) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { users } = ensureCatalogue(data);
    const username = input.username.trim().toLowerCase();
    if (users.some((user) => user.username === username && user.id !== input.id)) {
      throw new Error(`Username "${username}" already exists.`);
    }
    const defaults = {
      admin: ['all'],
      manager: ['dashboard', 'inventory', 'products', 'imei', 'sales', 'purchases', 'customers', 'suppliers', 'accounting', 'expenses', 'returns', 'warranty', 'reports'],
      cashier: ['dashboard', 'inventory', 'imei', 'sales', 'customers', 'expenses', 'returns', 'warranty'],
    } as const;
    if (input.id) {
      const user = users.find((item) => item.id === input.id);
      if (!user) throw new Error('User not found.');
      Object.assign(user, {
        username, displayName: input.displayName, role: input.role,
        permissions: input.permissions.length ? input.permissions : [...defaults[input.role]],
        isActive: input.isActive,
      });
      savePreview(data);
      return { ...user };
    }
    if (input.password.length < 8) throw new Error('Password must be at least 8 characters.');
    const user: AppUser = {
      id: crypto.randomUUID(), username, displayName: input.displayName,
      role: input.role,
      permissions: input.permissions.length ? input.permissions : [...defaults[input.role]],
      isActive: input.isActive, lastLoginAt: '', createdAt: new Date().toISOString(),
    };
    users.push(user);
    savePreview(data);
    return { ...user };
  },
  async resetUserPassword(id, password) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { users } = ensureCatalogue(data);
    const user = users.find((item) => item.id === id);
    if (!user) throw new Error('User not found.');
    if (password.length < 8) throw new Error('Password must be at least 8 characters.');
    savePreview(data);
    return { ...user };
  },
  async updateShopProfile(profile) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    data.state.shop = { ...profile, currency: 'PKR', timezone: 'Asia/Karachi' };
    savePreview(data);
    return data.state;
  },
  async changeOwnPassword(currentPassword, newPassword) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    if ((await sha256(currentPassword)) !== data.passwordHash) {
      throw new Error('Current password is incorrect.');
    }
    if (newPassword.length < 8) throw new Error('New password must be at least 8 characters.');
    data.passwordHash = await sha256(newPassword);
    savePreview(data);
    return data.state;
  },
  async getBackupOverview(): Promise<BackupOverview> {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { backups } = ensureCatalogue(data);
    savePreview(data);
    return {
      databasePath: 'Browser preview storage',
      databaseSizeBytes: JSON.stringify(data).length,
      autoBackup: Boolean(data.autoBackup),
      lastBackupAt: backups[0]?.createdAt ?? '',
      backups: [...backups],
    };
  },
  async createBackup() {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    const { backups } = ensureCatalogue(data);
    const stamp = new Date().toISOString().slice(0, 10);
    const record: BackupRecord = {
      id: crypto.randomUUID(),
      path: `mobileledger-backup-${stamp}.json`,
      fileName: `mobileledger-backup-${stamp}.json`,
      kind: 'manual',
      sizeBytes: JSON.stringify(data).length,
      validated: true,
      createdAt: new Date().toISOString(),
    };
    backups.unshift(record);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = record.fileName;
    link.click();
    URL.revokeObjectURL(url);
    savePreview(data);
    return record;
  },
  async restoreBackup() {
    throw new Error('Restore is available in the Windows app, where the SQLite database file can be validated safely.');
  },
  async setAutoBackup(enabled) {
    const data = loadPreview(); if (!data) throw new Error('Please complete setup first.');
    data.autoBackup = enabled;
    savePreview(data);
    return this.getBackupOverview();
  },
};

export const api: MobileLedgerApi = window.mobileLedger ?? previewApi;
export const isDesktop = Boolean(window.mobileLedger);
