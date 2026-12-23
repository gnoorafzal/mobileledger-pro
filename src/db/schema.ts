import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** Money is always integer paisa. IDs are UUID text. Timestamps are ISO strings. */
const id = () => text('id').primaryKey();
const createdAt = () => text('created_at').notNull();
const updatedAt = () => text('updated_at').notNull();

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const users = sqliteTable('users', {
  id: id(),
  username: text('username').notNull().unique(),
  displayName: text('display_name').notNull(),
  role: text('role').notNull().default('admin'),
  passwordHash: text('password_hash').notNull(),
  passwordSalt: text('password_salt').notNull(),
  isActive: integer('is_active').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const financialYears = sqliteTable('financial_years', {
  id: id(),
  name: text('name').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  isClosed: integer('is_closed').notNull().default(0),
});

export const brands = sqliteTable('brands', {
  id: id(),
  name: text('name').notNull().unique(),
  isActive: integer('is_active').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const products = sqliteTable('products', {
  id: id(),
  brandId: text('brand_id').references(() => brands.id),
  name: text('name').notNull(),
  model: text('model').notNull().default(''),
  category: text('category').notNull().default('new_mobile'),
  ram: text('ram').notNull().default(''),
  storage: text('storage').notNull().default(''),
  color: text('color').notNull().default(''),
  condition: text('condition').notNull().default('new'),
  description: text('description').notNull().default(''),
  barcode: text('barcode').unique(),
  imagePath: text('image_path'),
  warrantyInfo: text('warranty_info').notNull().default(''),
  trackImei: integer('track_imei').notNull().default(1),
  quantityOnHand: integer('quantity_on_hand').notNull().default(0),
  reorderLevel: integer('reorder_level').notNull().default(0),
  defaultPurchasePaisa: integer('default_purchase_paisa').notNull().default(0),
  avgCostPaisa: integer('avg_cost_paisa').notNull().default(0),
  defaultSellingPaisa: integer('default_selling_paisa').notNull().default(0),
  isActive: integer('is_active').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const suppliers = sqliteTable('suppliers', {
  id: id(),
  name: text('name').notNull(),
  company: text('company').notNull().default(''),
  phone: text('phone').notNull().default(''),
  address: text('address').notNull().default(''),
  openingBalancePaisa: integer('opening_balance_paisa').notNull().default(0),
  notes: text('notes').notNull().default(''),
  isActive: integer('is_active').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const customers = sqliteTable('customers', {
  id: id(),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  cnic: text('cnic').notNull().default(''),
  address: text('address').notNull().default(''),
  openingBalancePaisa: integer('opening_balance_paisa').notNull().default(0),
  notes: text('notes').notNull().default(''),
  isActive: integer('is_active').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const handsets = sqliteTable('handsets', {
  id: id(),
  productId: text('product_id').notNull().references(() => products.id),
  imei1: text('imei1').unique(),
  imei2: text('imei2').unique(),
  serialNumber: text('serial_number').notNull().default(''),
  status: text('status').notNull().default('in_stock'),
  purchasePricePaisa: integer('purchase_price_paisa').notNull().default(0),
  additionalCostPaisa: integer('additional_cost_paisa').notNull().default(0),
  sellingPricePaisa: integer('selling_price_paisa').notNull().default(0),
  supplierId: text('supplier_id').references(() => suppliers.id),
  purchaseId: text('purchase_id'),
  purchaseDate: text('purchase_date'),
  saleId: text('sale_id'),
  warrantyExpiry: text('warranty_expiry'),
  notes: text('notes').notNull().default(''),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Primary-key IMEI registry: an IMEI can exist once across IMEI1/IMEI2 and all handsets. */
export const imeiRegistry = sqliteTable('imei_registry', {
  imei: text('imei').primaryKey(),
  handsetId: text('handset_id').notNull().references(() => handsets.id),
  slot: integer('slot').notNull(),
});

export const purchases = sqliteTable('purchases', {
  id: id(),
  invoiceNo: text('invoice_no').notNull().unique(),
  supplierInvoiceNo: text('supplier_invoice_no').notNull().default(''),
  supplierId: text('supplier_id').references(() => suppliers.id),
  date: text('date').notNull(),
  subtotalPaisa: integer('subtotal_paisa').notNull().default(0),
  discountPaisa: integer('discount_paisa').notNull().default(0),
  additionalCostPaisa: integer('additional_cost_paisa').notNull().default(0),
  taxPaisa: integer('tax_paisa').notNull().default(0),
  totalPaisa: integer('total_paisa').notNull().default(0),
  paidPaisa: integer('paid_paisa').notNull().default(0),
  status: text('status').notNull().default('posted'),
  notes: text('notes').notNull().default(''),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const purchaseItems = sqliteTable('purchase_items', {
  id: id(),
  purchaseId: text('purchase_id').notNull().references(() => purchases.id),
  productId: text('product_id').notNull().references(() => products.id),
  handsetId: text('handset_id').references(() => handsets.id),
  quantity: integer('quantity').notNull().default(1),
  unitPricePaisa: integer('unit_price_paisa').notNull().default(0),
  lineTotalPaisa: integer('line_total_paisa').notNull().default(0),
});

export const sales = sqliteTable('sales', {
  id: id(),
  invoiceNo: text('invoice_no').notNull().unique(),
  customerId: text('customer_id').references(() => customers.id),
  date: text('date').notNull(),
  subtotalPaisa: integer('subtotal_paisa').notNull().default(0),
  discountPaisa: integer('discount_paisa').notNull().default(0),
  taxPaisa: integer('tax_paisa').notNull().default(0),
  totalPaisa: integer('total_paisa').notNull().default(0),
  costPaisa: integer('cost_paisa').notNull().default(0),
  paidPaisa: integer('paid_paisa').notNull().default(0),
  status: text('status').notNull().default('posted'),
  notes: text('notes').notNull().default(''),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const saleItems = sqliteTable('sale_items', {
  id: id(),
  saleId: text('sale_id').notNull().references(() => sales.id),
  productId: text('product_id').notNull().references(() => products.id),
  handsetId: text('handset_id').references(() => handsets.id),
  quantity: integer('quantity').notNull().default(1),
  unitPricePaisa: integer('unit_price_paisa').notNull().default(0),
  unitCostPaisa: integer('unit_cost_paisa').notNull().default(0),
  lineTotalPaisa: integer('line_total_paisa').notNull().default(0),
});

export const payments = sqliteTable('payments', {
  id: id(),
  direction: text('direction').notNull(), // in | out
  partyType: text('party_type').notNull(), // customer | supplier | other
  partyId: text('party_id'),
  saleId: text('sale_id').references(() => sales.id),
  purchaseId: text('purchase_id').references(() => purchases.id),
  method: text('method').notNull().default('cash'),
  amountPaisa: integer('amount_paisa').notNull(),
  date: text('date').notNull(),
  reference: text('reference').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: createdAt(),
});

export const accounts = sqliteTable('accounts', {
  id: id(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  type: text('type').notNull(), // asset | liability | equity | income | expense
  isSystem: integer('is_system').notNull().default(0),
  isActive: integer('is_active').notNull().default(1),
});

export const journalEntries = sqliteTable('journal_entries', {
  id: id(),
  voucherNo: text('voucher_no').notNull().unique(),
  date: text('date').notNull(),
  sourceType: text('source_type').notNull(),
  sourceId: text('source_id'),
  description: text('description').notNull().default(''),
  status: text('status').notNull().default('posted'),
  reversalOfId: text('reversal_of_id'),
  createdAt: createdAt(),
});

export const journalLines = sqliteTable('journal_lines', {
  id: id(),
  entryId: text('entry_id').notNull().references(() => journalEntries.id),
  accountId: text('account_id').notNull().references(() => accounts.id),
  debitPaisa: integer('debit_paisa').notNull().default(0),
  creditPaisa: integer('credit_paisa').notNull().default(0),
  partyType: text('party_type'),
  partyId: text('party_id'),
  memo: text('memo').notNull().default(''),
});

export const expenseCategories = sqliteTable('expense_categories', {
  id: id(),
  name: text('name').notNull().unique(),
  accountId: text('account_id').references(() => accounts.id),
  isActive: integer('is_active').notNull().default(1),
});

export const expenses = sqliteTable('expenses', {
  id: id(),
  categoryId: text('category_id').notNull().references(() => expenseCategories.id),
  date: text('date').notNull(),
  amountPaisa: integer('amount_paisa').notNull(),
  method: text('method').notNull().default('cash'),
  description: text('description').notNull().default(''),
  receiptPath: text('receipt_path'),
  status: text('status').notNull().default('posted'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const returns = sqliteTable('returns', {
  id: id(),
  returnNo: text('return_no').notNull().unique(),
  kind: text('kind').notNull(), // sale_return | purchase_return | exchange
  saleId: text('sale_id').references(() => sales.id),
  purchaseId: text('purchase_id').references(() => purchases.id),
  customerId: text('customer_id').references(() => customers.id),
  supplierId: text('supplier_id').references(() => suppliers.id),
  date: text('date').notNull(),
  totalPaisa: integer('total_paisa').notNull().default(0),
  refundPaisa: integer('refund_paisa').notNull().default(0),
  status: text('status').notNull().default('posted'),
  notes: text('notes').notNull().default(''),
  createdAt: createdAt(),
});

export const warranties = sqliteTable('warranties', {
  id: id(),
  handsetId: text('handset_id').references(() => handsets.id),
  imei: text('imei').notNull().default(''),
  customerId: text('customer_id').references(() => customers.id),
  provider: text('provider').notNull().default(''),
  startDate: text('start_date'),
  expiryDate: text('expiry_date'),
  status: text('status').notNull().default('active'),
  createdAt: createdAt(),
});

export const repairs = sqliteTable('repairs', {
  id: id(),
  jobNo: text('job_no').notNull().unique(),
  customerId: text('customer_id').references(() => customers.id),
  imei: text('imei').notNull().default(''),
  problem: text('problem').notNull().default(''),
  technician: text('technician').notNull().default(''),
  costPaisa: integer('cost_paisa').notNull().default(0),
  receivedDate: text('received_date').notNull(),
  deliveryDate: text('delivery_date'),
  status: text('status').notNull().default('received'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const stockMovements = sqliteTable('stock_movements', {
  id: id(),
  productId: text('product_id').notNull().references(() => products.id),
  handsetId: text('handset_id').references(() => handsets.id),
  kind: text('kind').notNull(),
  quantityDelta: integer('quantity_delta').notNull().default(0),
  referenceType: text('reference_type').notNull().default(''),
  referenceId: text('reference_id'),
  createdAt: createdAt(),
});

export const backups = sqliteTable('backups', {
  id: id(),
  path: text('path').notNull(),
  kind: text('kind').notNull().default('manual'),
  sizeBytes: integer('size_bytes').notNull().default(0),
  validated: integer('validated').notNull().default(0),
  createdAt: createdAt(),
});

export const auditLog = sqliteTable('audit_log', {
  id: id(),
  userId: text('user_id'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull().default(''),
  entityId: text('entity_id'),
  details: text('details').notNull().default(''),
  createdAt: createdAt(),
});

export const invoiceCounters = sqliteTable('invoice_counters', {
  prefix: text('prefix').primaryKey(),
  nextNumber: integer('next_number').notNull().default(1),
});
