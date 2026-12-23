import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { join } from 'node:path';
import { z } from 'zod';
import { MobileLedgerDb } from './db';

let db: MobileLedgerDb;
let mainWindow: BrowserWindow | null = null;

const setupSchema = z.object({
  shopName: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  currency: z.string().trim().min(3).max(3),
  financialYearStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  adminUsername: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  adminPassword: z.string().min(8).max(200),
  openingCashPaisa: z.number().int().min(0).max(1_000_000_000_00),
  openingBankPaisa: z.number().int().min(0).max(1_000_000_000_00),
});
const loginSchema = z.object({ username: z.string().trim().min(1).max(40), password: z.string().min(1).max(200) });
const rangeSchema = z.enum(['today', 'yesterday', 'week', 'month', 'year', 'custom']);
const searchSchema = z.string().trim().max(100);
const themeSchema = z.enum(['light', 'dark']);
const idSchema = z.string().uuid();
const brandSchema = z.object({ id: idSchema.optional(), name: z.string().trim().min(2).max(80) });
const activeSchema = z.object({ id: idSchema, isActive: z.boolean() });
const moneySchema = z.number().int().min(0).max(1_000_000_000_00);
const productSchema = z.object({
  id: idSchema.optional(),
  brandId: idSchema.nullable(),
  name: z.string().trim().min(2).max(160),
  model: z.string().trim().max(120),
  category: z.enum(['new_mobile', 'used_mobile', 'refurbished_mobile', 'accessory', 'tablet', 'feature_phone']),
  ram: z.string().trim().max(40),
  storage: z.string().trim().max(40),
  color: z.string().trim().max(60),
  condition: z.enum(['new', 'used', 'refurbished']),
  description: z.string().trim().max(1000),
  barcode: z.string().trim().max(80),
  warrantyInfo: z.string().trim().max(300),
  trackImei: z.boolean(),
  openingQuantity: z.number().int().min(0).max(1_000_000),
  reorderLevel: z.number().int().min(0).max(1_000_000),
  defaultPurchasePaisa: moneySchema,
  defaultSellingPaisa: moneySchema,
});
const handsetStatusSchema = z.enum(['in_stock', 'reserved', 'sold', 'returned', 'defective', 'under_repair']);
const handsetSchema = z.object({
  id: idSchema.optional(),
  productId: idSchema,
  imei1: z.string().trim().min(14).max(24),
  imei2: z.string().trim().max(24),
  serialNumber: z.string().trim().max(80),
  status: handsetStatusSchema,
  purchasePricePaisa: moneySchema,
  additionalCostPaisa: moneySchema,
  sellingPricePaisa: moneySchema,
  purchaseDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/),
  warrantyExpiry: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/),
  notes: z.string().trim().max(1000),
});
const handsetStatusInputSchema = z.object({
  id: idSchema,
  status: handsetStatusSchema,
  note: z.string().trim().max(500),
});
const paymentMethodSchema = z.enum(['cash', 'bank', 'easypaisa', 'jazzcash']);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const supplierSchema = z.object({
  id: idSchema.optional(),
  name: z.string().trim().min(2).max(120),
  company: z.string().trim().max(120),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  openingBalancePaisa: moneySchema,
  notes: z.string().trim().max(1000),
});
const purchaseSchema = z.object({
  supplierId: idSchema,
  supplierInvoiceNo: z.string().trim().max(80),
  date: dateSchema,
  discountPaisa: moneySchema,
  additionalCostPaisa: moneySchema,
  taxPaisa: moneySchema,
  paidPaisa: moneySchema,
  paymentMethod: paymentMethodSchema,
  notes: z.string().trim().max(1000),
  lines: z.array(z.object({
    productId: idSchema,
    quantity: z.number().int().min(1).max(100000),
    unitPricePaisa: moneySchema,
    imei1: z.string().trim().max(24),
    imei2: z.string().trim().max(24),
    serialNumber: z.string().trim().max(80),
    additionalCostPaisa: moneySchema,
    sellingPricePaisa: moneySchema,
  })).min(1).max(200),
});
const supplierPaymentSchema = z.object({
  supplierId: idSchema,
  purchaseId: idSchema.optional(),
  amountPaisa: moneySchema,
  method: paymentMethodSchema,
  date: dateSchema,
  reference: z.string().trim().max(80),
  notes: z.string().trim().max(500),
});
const customerSchema = z.object({
  id: idSchema.optional(),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40),
  cnic: z.string().trim().max(30),
  address: z.string().trim().max(300),
  openingBalancePaisa: moneySchema,
  notes: z.string().trim().max(1000),
});
const saleSchema = z.object({
  customerId: idSchema.nullable(),
  date: dateSchema,
  discountPaisa: moneySchema,
  taxPaisa: moneySchema,
  paidPaisa: moneySchema,
  paymentMethod: paymentMethodSchema,
  notes: z.string().trim().max(1000),
  lines: z.array(z.object({
    productId: idSchema,
    handsetId: idSchema.optional(),
    quantity: z.number().int().min(1).max(100000),
    unitPricePaisa: moneySchema,
  })).min(1).max(200),
});
const customerPaymentSchema = z.object({
  customerId: idSchema,
  saleId: idSchema.optional(),
  amountPaisa: moneySchema,
  method: paymentMethodSchema,
  date: dateSchema,
  reference: z.string().trim().max(80),
  notes: z.string().trim().max(500),
});
const moneyTransferSchema = z.object({
  fromMethod: paymentMethodSchema,
  toMethod: paymentMethodSchema,
  amountPaisa: moneySchema,
  date: dateSchema,
  reference: z.string().trim().max(80),
  notes: z.string().trim().max(500),
});
const ownerCapitalSchema = z.object({
  kind: z.enum(['deposit', 'withdrawal']),
  method: paymentMethodSchema,
  amountPaisa: moneySchema,
  date: dateSchema,
  reference: z.string().trim().max(80),
  notes: z.string().trim().max(500),
});
const accountSchema = z.object({
  code: z.string().trim().min(3).max(12),
  name: z.string().trim().min(2).max(100),
  type: z.enum(['asset', 'liability', 'equity', 'income', 'expense']),
});
const manualJournalSchema = z.object({
  date: dateSchema,
  description: z.string().trim().min(3).max(300),
  lines: z.array(z.object({
    accountCode: z.string().trim().min(1).max(12),
    debitPaisa: moneySchema,
    creditPaisa: moneySchema,
    memo: z.string().trim().max(200),
  })).min(2).max(50),
});
const expenseSchema = z.object({
  categoryId: idSchema,
  date: dateSchema,
  amountPaisa: moneySchema,
  method: paymentMethodSchema,
  description: z.string().trim().max(500),
});
const returnLineSchema = z.object({
  productId: idSchema,
  handsetId: idSchema.optional(),
  quantity: z.number().int().min(1).max(100000),
  unitValuePaisa: moneySchema,
  condition: z.enum(['returned', 'defective', 'in_stock']),
});
const saleReturnSchema = z.object({
  saleId: idSchema,
  date: dateSchema,
  refundPaisa: moneySchema,
  method: paymentMethodSchema,
  inspectionNote: z.string().trim().max(500),
  notes: z.string().trim().max(1000),
  lines: z.array(returnLineSchema).min(1).max(200),
});
const purchaseReturnSchema = z.object({
  purchaseId: idSchema,
  date: dateSchema,
  refundReceivedPaisa: moneySchema,
  method: paymentMethodSchema,
  notes: z.string().trim().max(1000),
  lines: z.array(returnLineSchema).min(1).max(200),
});
const exchangeSchema = z.object({
  saleId: idSchema,
  oldHandsetId: idSchema,
  newHandsetId: idSchema,
  oldValuePaisa: moneySchema,
  newPricePaisa: moneySchema,
  paidPaisa: moneySchema,
  refundPaisa: moneySchema,
  method: paymentMethodSchema,
  condition: z.enum(['returned', 'defective', 'in_stock']),
  inspectionNote: z.string().trim().max(500),
  date: dateSchema,
  notes: z.string().trim().max(1000),
});
const warrantySchema = z.object({
  handsetId: idSchema.optional(),
  imei: z.string().trim().max(30),
  customerId: idSchema.optional(),
  provider: z.string().trim().max(100),
  startDate: dateSchema.or(z.literal('')),
  expiryDate: dateSchema,
  notes: z.string().trim().max(1000),
});
const repairSchema = z.object({
  customerId: idSchema.optional(),
  customerName: z.string().trim().max(100),
  customerPhone: z.string().trim().max(30),
  handsetId: idSchema.optional(),
  imei: z.string().trim().max(30),
  device: z.string().trim().max(150),
  problem: z.string().trim().min(3).max(1000),
  technician: z.string().trim().max(100),
  estimatedCostPaisa: moneySchema,
  advancePaisa: moneySchema,
  method: paymentMethodSchema,
  receivedDate: dateSchema,
  deliveryDate: dateSchema.or(z.literal('')),
  notes: z.string().trim().max(1000),
});
const repairUpdateSchema = z.object({
  status: z.enum(['received', 'in_progress', 'waiting_parts', 'ready', 'delivered', 'cancelled']),
  technician: z.string().trim().max(100),
  finalCostPaisa: moneySchema,
  additionalPaidPaisa: moneySchema,
  method: paymentMethodSchema,
  deliveryDate: dateSchema.or(z.literal('')),
  notes: z.string().trim().max(1000),
});
const userSchema = z.object({
  id: idSchema.optional(),
  username: z.string().trim().min(3).max(40),
  displayName: z.string().trim().min(2).max(100),
  role: z.enum(['admin', 'manager', 'cashier']),
  password: z.string().max(200),
  permissions: z.array(z.string().trim().max(40)).max(30),
  isActive: z.boolean(),
});
const shopProfileSchema = z.object({
  shopName: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  currency: z.string().trim().max(3),
  timezone: z.string().trim().max(60),
  financialYearStart: dateSchema,
});
const stockAdjustmentSchema = z.object({
  productId: idSchema,
  quantityDelta: z.number().int().min(-1_000_000).max(1_000_000).refine((value) => value !== 0),
  reason: z.enum(['opening', 'correction_in', 'correction_out', 'damaged']),
  note: z.string().trim().max(300),
});

function registerIpc() {
  ipcMain.handle('app:getState', () => db.state());
  ipcMain.handle('app:completeSetup', (_event, payload: unknown) => db.completeSetup(setupSchema.parse(payload)));
  ipcMain.handle('app:login', async (_event, payload: unknown) => {
    const input = loginSchema.parse(payload);
    const state = db.login(input.username, input.password);
    void db.maybeAutoBackup().catch(() => undefined);
    return state;
  });
  ipcMain.handle('app:logout', () => db.logout());
  ipcMain.handle('dashboard:get', (_event, payload: unknown) => db.dashboard(rangeSchema.parse(payload)));
  ipcMain.handle('search:global', (_event, payload: unknown) => db.globalSearch(searchSchema.parse(payload)));
  ipcMain.handle('app:setTheme', (_event, payload: unknown) => db.setTheme(themeSchema.parse(payload)));
  ipcMain.handle('inventory:getOverview', () => db.inventoryOverview());
  ipcMain.handle('brands:save', (_event, payload: unknown) => db.saveBrand(brandSchema.parse(payload)));
  ipcMain.handle('brands:setActive', (_event, payload: unknown) => {
    const input = activeSchema.parse(payload);
    return db.setBrandActive(input.id, input.isActive);
  });
  ipcMain.handle('products:save', (_event, payload: unknown) => db.saveProduct(productSchema.parse(payload)));
  ipcMain.handle('products:setActive', (_event, payload: unknown) => {
    const input = activeSchema.parse(payload);
    return db.setProductActive(input.id, input.isActive);
  });
  ipcMain.handle('inventory:adjustStock', (_event, payload: unknown) => db.adjustStock(stockAdjustmentSchema.parse(payload)));
  ipcMain.handle('handsets:getOverview', () => db.handsetOverview());
  ipcMain.handle('handsets:save', (_event, payload: unknown) => db.saveHandset(handsetSchema.parse(payload)));
  ipcMain.handle('handsets:setStatus', (_event, payload: unknown) => db.setHandsetStatus(handsetStatusInputSchema.parse(payload)));
  ipcMain.handle('handsets:getDetail', (_event, payload: unknown) => db.handsetDetail(searchSchema.parse(payload)));
  ipcMain.handle('purchases:getOverview', () => db.purchaseOverview());
  ipcMain.handle('suppliers:save', (_event, payload: unknown) => db.saveSupplier(supplierSchema.parse(payload)));
  ipcMain.handle('suppliers:setActive', (_event, payload: unknown) => {
    const input = z.object({ id: idSchema, isActive: z.boolean() }).parse(payload);
    return db.setSupplierActive(input.id, input.isActive);
  });
  ipcMain.handle('suppliers:getDetail', (_event, payload: unknown) => db.supplierDetail(idSchema.parse(payload)));
  ipcMain.handle('purchases:create', (_event, payload: unknown) => db.createPurchase(purchaseSchema.parse(payload)));
  ipcMain.handle('purchases:getDetail', (_event, payload: unknown) => db.purchaseDetail(idSchema.parse(payload)));
  ipcMain.handle('suppliers:pay', (_event, payload: unknown) => db.paySupplier(supplierPaymentSchema.parse(payload)));
  ipcMain.handle('sales:getOverview', () => db.saleOverview());
  ipcMain.handle('customers:save', (_event, payload: unknown) => db.saveCustomer(customerSchema.parse(payload)));
  ipcMain.handle('customers:setActive', (_event, payload: unknown) => {
    const input = z.object({ id: idSchema, isActive: z.boolean() }).parse(payload);
    return db.setCustomerActive(input.id, input.isActive);
  });
  ipcMain.handle('customers:getDetail', (_event, payload: unknown) => db.customerDetail(idSchema.parse(payload)));
  ipcMain.handle('sales:create', (_event, payload: unknown) => db.createSale(saleSchema.parse(payload)));
  ipcMain.handle('sales:getDetail', (_event, payload: unknown) => db.saleDetail(idSchema.parse(payload)));
  ipcMain.handle('customers:receive', (_event, payload: unknown) => db.receiveCustomerPayment(customerPaymentSchema.parse(payload)));
  ipcMain.handle('payments:getOverview', () => db.paymentOverview());
  ipcMain.handle('payments:getAccountLedger', (_event, payload: unknown) => db.accountLedger(paymentMethodSchema.parse(payload)));
  ipcMain.handle('payments:transfer', (_event, payload: unknown) => db.transferMoney(moneyTransferSchema.parse(payload)));
  ipcMain.handle('payments:ownerCapital', (_event, payload: unknown) => db.recordOwnerCapital(ownerCapitalSchema.parse(payload)));
  ipcMain.handle('accounting:getOverview', (_event, payload: unknown) => {
    const input = z.object({
      fromDate: dateSchema.optional(), toDate: dateSchema.optional(),
    }).parse(payload ?? {});
    return db.accountingOverview(input.fromDate, input.toDate);
  });
  ipcMain.handle('accounting:saveAccount', (_event, payload: unknown) => db.saveAccount(accountSchema.parse(payload)));
  ipcMain.handle('accounting:createJournal', (_event, payload: unknown) => db.createManualJournal(manualJournalSchema.parse(payload)));
  ipcMain.handle('accounting:getJournal', (_event, payload: unknown) => db.journalDetail(idSchema.parse(payload)));
  ipcMain.handle('accounting:reverseJournal', (_event, payload: unknown) => {
    const input = z.object({
      id: idSchema, date: dateSchema, reason: z.string().trim().min(3).max(300),
    }).parse(payload);
    return db.reverseJournal(input.id, input.date, input.reason);
  });
  ipcMain.handle('expenses:getOverview', () => db.expenseOverview());
  ipcMain.handle('expenses:saveCategory', (_event, payload: unknown) => db.saveExpenseCategory(z.string().trim().min(2).max(100).parse(payload)));
  ipcMain.handle('expenses:create', (_event, payload: unknown) => db.createExpense(expenseSchema.parse(payload)));
  ipcMain.handle('expenses:void', (_event, payload: unknown) => {
    const input = z.object({ id: idSchema, reason: z.string().trim().min(3).max(300) }).parse(payload);
    return db.voidExpense(input.id, input.reason);
  });
  ipcMain.handle('returns:getOverview', () => db.returnOverview());
  ipcMain.handle('returns:createSaleReturn', (_event, payload: unknown) => db.createSaleReturn(saleReturnSchema.parse(payload)));
  ipcMain.handle('returns:createPurchaseReturn', (_event, payload: unknown) => db.createPurchaseReturn(purchaseReturnSchema.parse(payload)));
  ipcMain.handle('returns:createExchange', (_event, payload: unknown) => db.createExchange(exchangeSchema.parse(payload)));
  ipcMain.handle('reports:getOverview', (_event, payload: unknown) => {
    const input = z.object({ fromDate: dateSchema, toDate: dateSchema }).parse(payload);
    return db.reportOverview(input.fromDate, input.toDate);
  });
  ipcMain.handle('warranty:getOverview', () => db.warrantyRepairOverview());
  ipcMain.handle('warranty:create', (_event, payload: unknown) => db.createWarranty(warrantySchema.parse(payload)));
  ipcMain.handle('warranty:setStatus', (_event, payload: unknown) => {
    const input = z.object({
      id: idSchema,
      status: z.enum(['active', 'claimed', 'expired', 'void']),
    }).parse(payload);
    return db.setWarrantyStatus(input.id, input.status);
  });
  ipcMain.handle('repairs:create', (_event, payload: unknown) => db.createRepair(repairSchema.parse(payload)));
  ipcMain.handle('repairs:update', (_event, payload: unknown) => {
    const input = z.object({ id: idSchema, update: repairUpdateSchema }).parse(payload);
    return db.updateRepair(input.id, input.update);
  });
  ipcMain.handle('admin:getOverview', () => db.adminOverview());
  ipcMain.handle('admin:saveUser', (_event, payload: unknown) => db.saveUser(userSchema.parse(payload)));
  ipcMain.handle('admin:resetPassword', (_event, payload: unknown) => {
    const input = z.object({ id: idSchema, password: z.string().min(8).max(200) }).parse(payload);
    return db.resetUserPassword(input.id, input.password);
  });
  ipcMain.handle('admin:updateShop', (_event, payload: unknown) => db.updateShopProfile(shopProfileSchema.parse(payload)));
  ipcMain.handle('admin:changeOwnPassword', (_event, payload: unknown) => {
    const input = z.object({
      currentPassword: z.string().min(1).max(200),
      newPassword: z.string().min(8).max(200),
    }).parse(payload);
    return db.changeOwnPassword(input.currentPassword, input.newPassword);
  });
  ipcMain.handle('backup:getOverview', () => db.backupOverview());
  ipcMain.handle('backup:setAuto', (_event, payload: unknown) => db.setAutoBackup(z.boolean().parse(payload)));
  ipcMain.handle('backup:create', async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const result = await dialog.showSaveDialog({
      title: 'Save MobileLedger Pro Backup',
      defaultPath: `mobileledger-backup-${stamp}.db`,
      filters: [{ name: 'MobileLedger Backup', extensions: ['db'] }],
    });
    if (result.canceled || !result.filePath) return null;
    return db.createBackupAt(result.filePath, 'manual');
  });
  ipcMain.handle('backup:restore', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Restore MobileLedger Pro Backup',
      properties: ['openFile'],
      filters: [{ name: 'MobileLedger Backup', extensions: ['db'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return db.restoreBackupFrom(result.filePaths[0]);
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: 'MobileLedger Pro',
    backgroundColor: '#F8FAFC',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://') && !url.startsWith('http://127.0.0.1:5174')) event.preventDefault();
  });

  const devUrl = process.env.MOBILELEDGER_DEV_URL;
  if (devUrl) void mainWindow.loadURL(devUrl);
  else void mainWindow.loadFile(join(__dirname, '..', 'dist', 'index.html'));

  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(() => {
  const dbPath = join(app.getPath('userData'), 'mobileledger-pro.db');
  db = new MobileLedgerDb(dbPath);
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  try { db?.close(); } catch { /* already closed */ }
});
