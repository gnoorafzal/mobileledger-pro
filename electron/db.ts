import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import * as schema from '../src/db/schema';
import type {
  AdminOverview, AppState, AppUser, AuditEntry, BackupOverview, BackupRecord,
  Brand, Customer, CustomerDetail, CustomerInput, CustomerPaymentInput,
  DashboardSummary, ExchangeInput, Expense, ExpenseCategory, ExpenseInput, ExpenseOverview,
  Handset, HandsetDetail, HandsetInput,
  HandsetOverview, HandsetStatus, InventoryOverview, PaymentMethod, Product, ProductInput,
  AccountInput, AccountLedgerEntry, AccountType, AccountingOverview, ChartAccount,
  JournalEntryDetail, JournalEntrySummary, JournalLine, ManualJournalInput,
  MoneyAccount, MoneyTransferInput, OwnerCapitalInput,
  PaymentOverview, PaymentRecord, Purchase, PurchaseDetail, PurchaseInput, PurchaseOverview,
  PurchaseReturnInput, Repair, RepairInput, RepairUpdateInput, ReportOverview, ReportRow,
  ReturnItem, ReturnOverview, ReturnRecord, Sale, SaleDetail, SaleInput, SaleReturnInput,
  UserInput, UserRole, Warranty, WarrantyInput, WarrantyRepairOverview, WarrantyStatus,
  SaleOverview, SearchResult, SetupInput, StatementLine,
  ShopProfile, StockAdjustmentInput, Supplier, SupplierDetail, SupplierInput, SupplierPaymentInput,
} from '../src/lib/types';

export type Db = BetterSQLite3Database<typeof schema>;

const MIGRATION_1 = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin', password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS financial_years (id TEXT PRIMARY KEY, name TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, is_closed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS brands (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, brand_id TEXT REFERENCES brands(id), name TEXT NOT NULL, model TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT 'new_mobile', ram TEXT NOT NULL DEFAULT '', storage TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '', condition TEXT NOT NULL DEFAULT 'new', description TEXT NOT NULL DEFAULT '', barcode TEXT UNIQUE, image_path TEXT, warranty_info TEXT NOT NULL DEFAULT '', track_imei INTEGER NOT NULL DEFAULT 1, quantity_on_hand INTEGER NOT NULL DEFAULT 0, reorder_level INTEGER NOT NULL DEFAULT 0, default_purchase_paisa INTEGER NOT NULL DEFAULT 0, avg_cost_paisa INTEGER NOT NULL DEFAULT 0, default_selling_paisa INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS suppliers (id TEXT PRIMARY KEY, name TEXT NOT NULL, company TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', opening_balance_paisa INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '', is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS customers (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', cnic TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', opening_balance_paisa INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '', is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS purchases (id TEXT PRIMARY KEY, invoice_no TEXT NOT NULL UNIQUE, supplier_invoice_no TEXT NOT NULL DEFAULT '', supplier_id TEXT REFERENCES suppliers(id), date TEXT NOT NULL, subtotal_paisa INTEGER NOT NULL DEFAULT 0, discount_paisa INTEGER NOT NULL DEFAULT 0, additional_cost_paisa INTEGER NOT NULL DEFAULT 0, tax_paisa INTEGER NOT NULL DEFAULT 0, total_paisa INTEGER NOT NULL DEFAULT 0, paid_paisa INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'posted', notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sales (id TEXT PRIMARY KEY, invoice_no TEXT NOT NULL UNIQUE, customer_id TEXT REFERENCES customers(id), date TEXT NOT NULL, subtotal_paisa INTEGER NOT NULL DEFAULT 0, discount_paisa INTEGER NOT NULL DEFAULT 0, tax_paisa INTEGER NOT NULL DEFAULT 0, total_paisa INTEGER NOT NULL DEFAULT 0, cost_paisa INTEGER NOT NULL DEFAULT 0, paid_paisa INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'posted', notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS handsets (id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id), imei1 TEXT UNIQUE, imei2 TEXT UNIQUE, serial_number TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'in_stock' CHECK(status IN ('in_stock','reserved','sold','returned','defective','under_repair')), purchase_price_paisa INTEGER NOT NULL DEFAULT 0, additional_cost_paisa INTEGER NOT NULL DEFAULT 0, selling_price_paisa INTEGER NOT NULL DEFAULT 0, supplier_id TEXT REFERENCES suppliers(id), purchase_id TEXT REFERENCES purchases(id), purchase_date TEXT, sale_id TEXT REFERENCES sales(id), warranty_expiry TEXT, notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS imei_registry (imei TEXT PRIMARY KEY, handset_id TEXT NOT NULL REFERENCES handsets(id), slot INTEGER NOT NULL CHECK(slot IN (1,2)));
CREATE TABLE IF NOT EXISTS purchase_items (id TEXT PRIMARY KEY, purchase_id TEXT NOT NULL REFERENCES purchases(id), product_id TEXT NOT NULL REFERENCES products(id), handset_id TEXT REFERENCES handsets(id), quantity INTEGER NOT NULL DEFAULT 1, unit_price_paisa INTEGER NOT NULL DEFAULT 0, line_total_paisa INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sale_items (id TEXT PRIMARY KEY, sale_id TEXT NOT NULL REFERENCES sales(id), product_id TEXT NOT NULL REFERENCES products(id), handset_id TEXT REFERENCES handsets(id), quantity INTEGER NOT NULL DEFAULT 1, unit_price_paisa INTEGER NOT NULL DEFAULT 0, unit_cost_paisa INTEGER NOT NULL DEFAULT 0, line_total_paisa INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, direction TEXT NOT NULL CHECK(direction IN ('in','out')), party_type TEXT NOT NULL, party_id TEXT, sale_id TEXT REFERENCES sales(id), purchase_id TEXT REFERENCES purchases(id), method TEXT NOT NULL DEFAULT 'cash', amount_paisa INTEGER NOT NULL CHECK(amount_paisa > 0), date TEXT NOT NULL, reference TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('asset','liability','equity','income','expense')), is_system INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS journal_entries (id TEXT PRIMARY KEY, voucher_no TEXT NOT NULL UNIQUE, date TEXT NOT NULL, source_type TEXT NOT NULL, source_id TEXT, description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'posted', reversal_of_id TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS journal_lines (id TEXT PRIMARY KEY, entry_id TEXT NOT NULL REFERENCES journal_entries(id), account_id TEXT NOT NULL REFERENCES accounts(id), debit_paisa INTEGER NOT NULL DEFAULT 0 CHECK(debit_paisa >= 0), credit_paisa INTEGER NOT NULL DEFAULT 0 CHECK(credit_paisa >= 0), party_type TEXT, party_id TEXT, memo TEXT NOT NULL DEFAULT '', CHECK(NOT (debit_paisa > 0 AND credit_paisa > 0)));
CREATE TABLE IF NOT EXISTS expense_categories (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, account_id TEXT REFERENCES accounts(id), is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS expenses (id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES expense_categories(id), date TEXT NOT NULL, amount_paisa INTEGER NOT NULL CHECK(amount_paisa > 0), method TEXT NOT NULL DEFAULT 'cash', description TEXT NOT NULL DEFAULT '', receipt_path TEXT, status TEXT NOT NULL DEFAULT 'posted', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS returns (id TEXT PRIMARY KEY, return_no TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, sale_id TEXT REFERENCES sales(id), purchase_id TEXT REFERENCES purchases(id), customer_id TEXT REFERENCES customers(id), supplier_id TEXT REFERENCES suppliers(id), date TEXT NOT NULL, total_paisa INTEGER NOT NULL DEFAULT 0, refund_paisa INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'posted', notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS warranties (id TEXT PRIMARY KEY, handset_id TEXT REFERENCES handsets(id), imei TEXT NOT NULL DEFAULT '', customer_id TEXT REFERENCES customers(id), provider TEXT NOT NULL DEFAULT '', start_date TEXT, expiry_date TEXT, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS repairs (id TEXT PRIMARY KEY, job_no TEXT NOT NULL UNIQUE, customer_id TEXT REFERENCES customers(id), imei TEXT NOT NULL DEFAULT '', problem TEXT NOT NULL DEFAULT '', technician TEXT NOT NULL DEFAULT '', cost_paisa INTEGER NOT NULL DEFAULT 0, received_date TEXT NOT NULL, delivery_date TEXT, status TEXT NOT NULL DEFAULT 'received', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS stock_movements (id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id), handset_id TEXT REFERENCES handsets(id), kind TEXT NOT NULL, quantity_delta INTEGER NOT NULL DEFAULT 0, reference_type TEXT NOT NULL DEFAULT '', reference_id TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS backups (id TEXT PRIMARY KEY, path TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'manual', size_bytes INTEGER NOT NULL DEFAULT 0, validated INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit_log (id TEXT PRIMARY KEY, user_id TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL DEFAULT '', entity_id TEXT, details TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS invoice_counters (prefix TEXT PRIMARY KEY, next_number INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS idx_handsets_status ON handsets(status);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date);
CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(date);
CREATE INDEX IF NOT EXISTS idx_journal_lines_account ON journal_lines(account_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
`;

const DEFAULT_BRANDS = ['Apple', 'Samsung', 'Xiaomi', 'Redmi', 'Vivo', 'Oppo', 'Realme', 'Infinix', 'Tecno', 'Google Pixel', 'OnePlus'];
const EXPENSES: [string, string][] = [
  ['Shop Rent', '6100'], ['Electricity', '6110'], ['Internet', '6120'], ['Employee Salary', '6130'],
  ['Transportation', '6140'], ['Repairing', '6150'], ['Food', '6160'], ['Other Expenses', '6190'],
];
const ACCOUNTS: [string, string, string][] = [
  ['1000', 'Cash in Hand', 'asset'], ['1010', 'Bank', 'asset'], ['1020', 'Easypaisa', 'asset'],
  ['1030', 'JazzCash', 'asset'], ['1100', 'Accounts Receivable', 'asset'], ['1200', 'Inventory', 'asset'],
  ['2000', 'Accounts Payable', 'liability'], ['2020', 'Customer Advances', 'liability'],
  ['2100', 'Tax Payable', 'liability'],
  ['3000', 'Owner Capital', 'equity'], ['4000', 'Sales Revenue', 'income'],
  ['4010', 'Sales Returns', 'income'], ['4020', 'Discount Allowed', 'expense'],
  ['4030', 'Repair Income', 'income'],
  ['5000', 'Cost of Goods Sold', 'expense'], ['5010', 'Purchase Returns', 'expense'],
  ['5020', 'Discount Received', 'income'],
  ...EXPENSES.map(([name, code]): [string, string, string] => [code, `${name} Expense`, 'expense']),
];

const now = () => new Date().toISOString();
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
const formatMoneyForError = (paisa: number) =>
  `PKR ${(paisa / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;

export class MobileLedgerDb {
  sqlite: Database.Database;
  db: Db;
  readonly databasePath: string;
  private sessionUser: AppState['user'] = null;

  constructor(path: string) {
    this.databasePath = path;
    this.sqlite = this.openDatabase(path);
    this.db = drizzle(this.sqlite, { schema });
  }

  private openDatabase(path: string): Database.Database {
    const sqlite = new Database(path);
    this.sqlite = sqlite;
    sqlite.pragma('journal_mode = WAL');
    sqlite.pragma('foreign_keys = ON');
    sqlite.pragma('busy_timeout = 5000');
    this.migrate();
    this.seed();
    return sqlite;
  }

  private migrate() {
    const version = this.sqlite.pragma('user_version', { simple: true }) as number;
    if (version < 1) {
      this.sqlite.transaction(() => {
        this.sqlite.exec(MIGRATION_1);
        this.sqlite.pragma('user_version = 1');
      })();
    }
    if (version < 2) {
      this.sqlite.transaction(() => {
        const columns = this.sqlite.pragma('table_info(products)') as { name: string }[];
        if (!columns.some((column) => column.name === 'avg_cost_paisa')) {
          this.sqlite.exec('ALTER TABLE products ADD COLUMN avg_cost_paisa INTEGER NOT NULL DEFAULT 0');
        }
        this.sqlite.exec('UPDATE products SET avg_cost_paisa=default_purchase_paisa WHERE avg_cost_paisa=0');
        this.sqlite.pragma('user_version = 2');
      })();
    }
    if (version < 3) {
      this.sqlite.transaction(() => {
        const returnColumns = this.sqlite.pragma('table_info(returns)') as { name: string }[];
        const addReturnColumn = (name: string, definition: string) => {
          if (!returnColumns.some((column) => column.name === name)) {
            this.sqlite.exec(`ALTER TABLE returns ADD COLUMN ${name} ${definition}`);
          }
        };
        addReturnColumn('exchange_handset_id', 'TEXT REFERENCES handsets(id)');
        addReturnColumn('exchange_new_price_paisa', 'INTEGER NOT NULL DEFAULT 0');
        addReturnColumn('exchange_paid_paisa', 'INTEGER NOT NULL DEFAULT 0');
        addReturnColumn('method', "TEXT NOT NULL DEFAULT 'cash'");
        this.sqlite.exec(`
          CREATE TABLE IF NOT EXISTS return_items (
            id TEXT PRIMARY KEY,
            return_id TEXT NOT NULL REFERENCES returns(id),
            product_id TEXT NOT NULL REFERENCES products(id),
            handset_id TEXT REFERENCES handsets(id),
            quantity INTEGER NOT NULL DEFAULT 1,
            unit_value_paisa INTEGER NOT NULL DEFAULT 0,
            unit_cost_paisa INTEGER NOT NULL DEFAULT 0,
            condition TEXT NOT NULL DEFAULT 'returned'
          );
          CREATE INDEX IF NOT EXISTS idx_return_items_return ON return_items(return_id);
        `);
        this.sqlite.pragma('user_version = 3');
      })();
    }
    if (version < 4) {
      this.sqlite.transaction(() => {
        const repairColumns = this.sqlite.pragma('table_info(repairs)') as { name: string }[];
        const addRepairColumn = (name: string, definition: string) => {
          if (!repairColumns.some((column) => column.name === name)) {
            this.sqlite.exec(`ALTER TABLE repairs ADD COLUMN ${name} ${definition}`);
          }
        };
        addRepairColumn('customer_name', "TEXT NOT NULL DEFAULT ''");
        addRepairColumn('customer_phone', "TEXT NOT NULL DEFAULT ''");
        addRepairColumn('handset_id', 'TEXT REFERENCES handsets(id)');
        addRepairColumn('device', "TEXT NOT NULL DEFAULT ''");
        addRepairColumn('estimated_cost_paisa', 'INTEGER NOT NULL DEFAULT 0');
        addRepairColumn('paid_paisa', 'INTEGER NOT NULL DEFAULT 0');
        addRepairColumn('method', "TEXT NOT NULL DEFAULT 'cash'");
        addRepairColumn('previous_handset_status', "TEXT NOT NULL DEFAULT ''");
        addRepairColumn('notes', "TEXT NOT NULL DEFAULT ''");
        const warrantyColumns = this.sqlite.pragma('table_info(warranties)') as { name: string }[];
        if (!warrantyColumns.some((column) => column.name === 'notes')) {
          this.sqlite.exec("ALTER TABLE warranties ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
        }
        this.sqlite.exec(`
          CREATE INDEX IF NOT EXISTS idx_warranties_expiry ON warranties(expiry_date);
          CREATE INDEX IF NOT EXISTS idx_repairs_status ON repairs(status);
        `);
        this.sqlite.pragma('user_version = 4');
      })();
    }
    if (version < 5) {
      this.sqlite.transaction(() => {
        const userColumns = this.sqlite.pragma('table_info(users)') as { name: string }[];
        if (!userColumns.some((column) => column.name === 'permissions')) {
          this.sqlite.exec("ALTER TABLE users ADD COLUMN permissions TEXT NOT NULL DEFAULT '[]'");
        }
        if (!userColumns.some((column) => column.name === 'last_login_at')) {
          this.sqlite.exec('ALTER TABLE users ADD COLUMN last_login_at TEXT');
        }
        this.sqlite.pragma('user_version = 5');
      })();
    }
  }

  private seed() {
    const ts = now();
    const insertBrand = this.sqlite.prepare('INSERT OR IGNORE INTO brands (id,name,is_active,created_at,updated_at) VALUES (?,?,1,?,?)');
    const insertAccount = this.sqlite.prepare('INSERT OR IGNORE INTO accounts (id,code,name,type,is_system,is_active) VALUES (?,?,?,?,1,1)');
    this.sqlite.transaction(() => {
      for (const name of DEFAULT_BRANDS) insertBrand.run(randomUUID(), name, ts, ts);
      for (const [code, name, type] of ACCOUNTS) insertAccount.run(randomUUID(), code, name, type);
      const insertCategory = this.sqlite.prepare(
        `INSERT OR IGNORE INTO expense_categories (id,name,account_id,is_active)
         VALUES (?,?,(SELECT id FROM accounts WHERE code=?),1)`,
      );
      for (const [name, code] of EXPENSES) insertCategory.run(randomUUID(), name, code);
      for (const prefix of ['INV', 'PUR', 'RET', 'JV', 'JOB']) {
        this.sqlite.prepare('INSERT OR IGNORE INTO invoice_counters (prefix,next_number) VALUES (?,1)').run(prefix);
      }
    })();
  }

  private getSetting(key: string): string | null {
    const row = this.sqlite.prepare('SELECT value FROM settings WHERE key=?').get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  private setSetting(key: string, value: string) {
    this.sqlite.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value);
  }

  state(): AppState {
    const shopRaw = this.getSetting('shop_profile');
    return {
      setupComplete: this.getSetting('setup_complete') === '1',
      authenticated: this.sessionUser !== null,
      shop: shopRaw ? (JSON.parse(shopRaw) as ShopProfile) : null,
      user: this.sessionUser,
      theme: this.getSetting('theme') === 'dark' ? 'dark' : 'light',
      storage: 'sqlite',
    };
  }

  accountId(code: string): string {
    const row = this.sqlite.prepare('SELECT id FROM accounts WHERE code=?').get(code) as { id: string } | undefined;
    if (!row) throw new Error(`Chart of accounts is missing account ${code}`);
    return row.id;
  }

  /** Post a balanced journal entry. Throws unless debit === credit and both are positive. */
  postJournal(input: {
    date: string; sourceType: string; sourceId?: string; description: string;
    lines: { accountCode: string; debitPaisa?: number; creditPaisa?: number; partyType?: string; partyId?: string; memo?: string }[];
  }): string {
    const debit = input.lines.reduce((sum, l) => sum + (l.debitPaisa ?? 0), 0);
    const credit = input.lines.reduce((sum, l) => sum + (l.creditPaisa ?? 0), 0);
    if (debit <= 0 || debit !== credit) throw new Error(`Journal entry does not balance: debit ${debit} paisa, credit ${credit} paisa.`);
    for (const line of input.lines) {
      if (!Number.isInteger(line.debitPaisa ?? 0) || !Number.isInteger(line.creditPaisa ?? 0)) throw new Error('Journal amounts must be integer paisa.');
      if ((line.debitPaisa ?? 0) > 0 && (line.creditPaisa ?? 0) > 0) throw new Error('A journal line cannot be both debit and credit.');
    }
    const entryId = randomUUID();
    const counter = this.sqlite.prepare("SELECT next_number AS n FROM invoice_counters WHERE prefix='JV'").get() as { n: number };
    this.sqlite.prepare("UPDATE invoice_counters SET next_number=next_number+1 WHERE prefix='JV'").run();
    this.sqlite.prepare('INSERT INTO journal_entries(id,voucher_no,date,source_type,source_id,description,status,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(entryId, `JV-${String(counter.n).padStart(6, '0')}`, input.date, input.sourceType, input.sourceId ?? null, input.description, 'posted', now());
    const insert = this.sqlite.prepare('INSERT INTO journal_lines(id,entry_id,account_id,debit_paisa,credit_paisa,party_type,party_id,memo) VALUES (?,?,?,?,?,?,?,?)');
    for (const line of input.lines) {
      insert.run(randomUUID(), entryId, this.accountId(line.accountCode), line.debitPaisa ?? 0, line.creditPaisa ?? 0, line.partyType ?? null, line.partyId ?? null, line.memo ?? '');
    }
    return entryId;
  }

  completeSetup(input: SetupInput): AppState {
    if (this.getSetting('setup_complete') === '1') throw new Error('Setup is already complete.');
    const ts = now();
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(input.adminPassword, salt, 64).toString('hex');
    const userId = randomUUID();
    const shop: ShopProfile = {
      shopName: input.shopName, ownerName: input.ownerName, phone: input.phone, address: input.address,
      currency: input.currency || 'PKR', timezone: 'Asia/Karachi', financialYearStart: input.financialYearStart,
    };
    this.sqlite.transaction(() => {
      this.sqlite.prepare('INSERT INTO users(id,username,display_name,role,password_hash,password_salt,is_active,created_at,updated_at) VALUES (?,?,?,?,?,?,1,?,?)')
        .run(userId, input.adminUsername.trim().toLowerCase(), input.ownerName, 'admin', hash, salt, ts, ts);
      const start = new Date(`${input.financialYearStart}T00:00:00`);
      const end = new Date(start); end.setFullYear(end.getFullYear() + 1); end.setDate(end.getDate() - 1);
      this.sqlite.prepare('INSERT INTO financial_years(id,name,start_date,end_date,is_closed) VALUES (?,?,?,?,0)')
        .run(randomUUID(), `FY ${start.getFullYear()}`, input.financialYearStart, end.toISOString().slice(0, 10));
      this.setSetting('shop_profile', JSON.stringify(shop));
      this.setSetting('theme', 'light');
      const opening = input.openingCashPaisa + input.openingBankPaisa;
      if (opening > 0) {
        const lines = [
          ...(input.openingCashPaisa > 0 ? [{ accountCode: '1000', debitPaisa: input.openingCashPaisa }] : []),
          ...(input.openingBankPaisa > 0 ? [{ accountCode: '1010', debitPaisa: input.openingBankPaisa }] : []),
          { accountCode: '3000', creditPaisa: opening },
        ];
        this.postJournal({ date: today(), sourceType: 'opening_balance', description: 'Opening balances', lines });
      }
      this.setSetting('setup_complete', '1');
      this.sqlite.prepare('INSERT INTO audit_log(id,user_id,action,entity_type,details,created_at) VALUES (?,?,?,?,?,?)')
        .run(randomUUID(), userId, 'setup_completed', 'shop', shop.shopName, ts);
    })();
    this.sessionUser = { id: userId, username: input.adminUsername.trim().toLowerCase(), displayName: input.ownerName, role: 'admin' };
    return this.state();
  }

  login(username: string, password: string): AppState {
    const row = this.sqlite.prepare('SELECT * FROM users WHERE username=? AND is_active=1').get(username.trim().toLowerCase()) as
      | { id: string; username: string; display_name: string; role: string; password_hash: string; password_salt: string }
      | undefined;
    if (!row) throw new Error('Invalid username or password.');
    const candidate = scryptSync(password, row.password_salt, 64);
    const stored = Buffer.from(row.password_hash, 'hex');
    if (candidate.length !== stored.length || !timingSafeEqual(candidate, stored)) throw new Error('Invalid username or password.');
    this.sessionUser = { id: row.id, username: row.username, displayName: row.display_name, role: row.role };
    this.sqlite.prepare('UPDATE users SET last_login_at=? WHERE id=?').run(now(), row.id);
    this.audit('login', 'user', row.id, row.username);
    return this.state();
  }

  logout(): AppState { this.sessionUser = null; return this.state(); }

  setTheme(theme: 'light' | 'dark'): AppState { this.setSetting('theme', theme); return this.state(); }

  private requireAuth() { if (!this.sessionUser) throw new Error('Please sign in first.'); }

  private requireAdmin() {
    this.requireAuth();
    if (this.sessionUser?.role !== 'admin') {
      throw new Error('Only an admin user can perform this action.');
    }
  }

  private accountBalance(code: string): number {
    const row = this.sqlite.prepare(
      `SELECT COALESCE(SUM(jl.debit_paisa - jl.credit_paisa),0) AS balance
       FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id WHERE a.code=?`,
    ).get(code) as { balance: number };
    return row.balance;
  }

  dashboard(range: string): DashboardSummary {
    this.requireAuth();
    const end = today();
    const startDate = new Date(`${end}T00:00:00`);
    if (range === 'yesterday') startDate.setDate(startDate.getDate() - 1);
    else if (range === 'week') startDate.setDate(startDate.getDate() - 6);
    else if (range === 'month') startDate.setDate(1);
    else if (range === 'year') { startDate.setMonth(0); startDate.setDate(1); }
    const start = range === 'yesterday' ? startDate.toISOString().slice(0, 10) : startDate.toISOString().slice(0, 10);
    const rangeEnd = range === 'yesterday' ? start : end;
    const one = (sql: string, ...params: unknown[]) => (this.sqlite.prepare(sql).get(...params) as { v: number }).v ?? 0;

    const salesTotal = one("SELECT COALESCE(SUM(total_paisa),0) v FROM sales WHERE status='posted' AND date BETWEEN ? AND ?", start, rangeEnd);
    const salesCost = one("SELECT COALESCE(SUM(cost_paisa),0) v FROM sales WHERE status='posted' AND date BETWEEN ? AND ?", start, rangeEnd);
    const salesRevenue = one("SELECT COALESCE(SUM(subtotal_paisa-discount_paisa),0) v FROM sales WHERE status='posted' AND date BETWEEN ? AND ?", start, rangeEnd);
    const purchasesTotal = one("SELECT COALESCE(SUM(total_paisa),0) v FROM purchases WHERE status='posted' AND date BETWEEN ? AND ?", start, rangeEnd);
    const expensesTotal = one("SELECT COALESCE(SUM(amount_paisa),0) v FROM expenses WHERE status='posted' AND date BETWEEN ? AND ?", start, rangeEnd);
    const saleReturnsTotal = one("SELECT COALESCE(SUM(total_paisa),0) v FROM returns WHERE kind='sale_return' AND status='posted' AND date BETWEEN ? AND ?", start, rangeEnd);
    const exchangeNet = one("SELECT COALESCE(SUM(exchange_new_price_paisa-total_paisa),0) v FROM returns WHERE kind='exchange' AND status='posted' AND date BETWEEN ? AND ?", start, rangeEnd);
    const returnMargin = one(`SELECT COALESCE(SUM(ri.quantity*(ri.unit_value_paisa-ri.unit_cost_paisa)),0) v
      FROM return_items ri JOIN returns r ON r.id=ri.return_id
      WHERE r.kind='sale_return' AND r.status='posted' AND r.date BETWEEN ? AND ?`, start, rangeEnd);
    const exchangeMarginChange = one(`SELECT COALESCE(SUM((r.exchange_new_price_paisa-(h.purchase_price_paisa+h.additional_cost_paisa))-(r.total_paisa-ri.unit_cost_paisa)),0) v
      FROM returns r JOIN return_items ri ON ri.return_id=r.id JOIN handsets h ON h.id=r.exchange_handset_id
      WHERE r.kind='exchange' AND r.status='posted' AND r.date BETWEEN ? AND ?`, start, rangeEnd);
    const purchaseReturnsTotal = one("SELECT COALESCE(SUM(total_paisa),0) v FROM returns WHERE kind='purchase_return' AND status='posted' AND date BETWEEN ? AND ?", start, rangeEnd);
    const gross = salesRevenue - salesCost - returnMargin + exchangeMarginChange;

    const inv = this.sqlite.prepare(
      `SELECT COUNT(*) total,
        SUM(CASE WHEN status='in_stock' THEN 1 ELSE 0 END) available,
        SUM(CASE WHEN status='sold' THEN 1 ELSE 0 END) sold,
        SUM(CASE WHEN status='reserved' THEN 1 ELSE 0 END) reserved,
        SUM(CASE WHEN status='defective' THEN 1 ELSE 0 END) defective,
        COALESCE(SUM(CASE WHEN status IN ('in_stock','reserved') THEN purchase_price_paisa+additional_cost_paisa ELSE 0 END),0) purchase_value,
        COALESCE(SUM(CASE WHEN status IN ('in_stock','reserved') THEN selling_price_paisa ELSE 0 END),0) selling_value,
        COALESCE((SELECT SUM(quantity_on_hand*(CASE WHEN avg_cost_paisa>0 THEN avg_cost_paisa ELSE default_purchase_paisa END)) FROM products WHERE is_active=1 AND track_imei=0),0) accessory_purchase_value,
        COALESCE((SELECT SUM(quantity_on_hand*default_selling_paisa) FROM products WHERE is_active=1 AND track_imei=0),0) accessory_selling_value
       FROM handsets`,
    ).get() as Record<string, number | null>;

    const monthly = this.sqlite.prepare(
      `WITH months(m) AS (
         SELECT strftime('%Y-%m', date('now','-5 months')) UNION ALL SELECT strftime('%Y-%m', date('now','-4 months'))
         UNION ALL SELECT strftime('%Y-%m', date('now','-3 months')) UNION ALL SELECT strftime('%Y-%m', date('now','-2 months'))
         UNION ALL SELECT strftime('%Y-%m', date('now','-1 month')) UNION ALL SELECT strftime('%Y-%m', date('now'))
       )
       SELECT m AS month,
         COALESCE((SELECT SUM(total_paisa) FROM sales WHERE status='posted' AND strftime('%Y-%m',date)=m),0) AS salesPaisa,
         COALESCE((SELECT SUM(total_paisa) FROM purchases WHERE status='posted' AND strftime('%Y-%m',date)=m),0) AS purchasesPaisa,
         COALESCE((SELECT SUM(subtotal_paisa-discount_paisa-cost_paisa) FROM sales WHERE status='posted' AND strftime('%Y-%m',date)=m),0) AS profitPaisa
       FROM months`,
    ).all() as DashboardSummary['monthly'];

    return {
      todaySalesPaisa: salesTotal - saleReturnsTotal + exchangeNet,
      todayPurchasesPaisa: purchasesTotal - purchaseReturnsTotal,
      todayGrossProfitPaisa: gross,
      todayNetProfitPaisa: gross - expensesTotal,
      totalExpensesPaisa: expensesTotal,
      cashInHandPaisa: this.accountBalance('1000'),
      bankBalancePaisa: this.accountBalance('1010'),
      customerReceivablesPaisa: Math.max(0, this.accountBalance('1100')),
      supplierPayablesPaisa: Math.max(0, -this.accountBalance('2000')),
      inventory: {
        total: inv.total ?? 0, available: inv.available ?? 0, sold: inv.sold ?? 0,
        reserved: inv.reserved ?? 0, defective: inv.defective ?? 0,
        purchaseValuePaisa: (inv.purchase_value ?? 0) + (inv.accessory_purchase_value ?? 0),
        estimatedSellingValuePaisa: (inv.selling_value ?? 0) + (inv.accessory_selling_value ?? 0),
      },
      monthly,
      expenseBreakdown: this.sqlite.prepare(
        `SELECT c.name category, SUM(e.amount_paisa) amountPaisa FROM expenses e
         JOIN expense_categories c ON c.id=e.category_id
         WHERE e.status='posted' AND e.date BETWEEN ? AND ? GROUP BY c.name ORDER BY amountPaisa DESC`,
      ).all(start, rangeEnd) as DashboardSummary['expenseBreakdown'],
      bestBrands: this.sqlite.prepare(
        `SELECT COALESCE(b.name,'Other') brand, SUM(si.quantity) units FROM sale_items si
         JOIN sales s ON s.id=si.sale_id JOIN products p ON p.id=si.product_id
         LEFT JOIN brands b ON b.id=p.brand_id WHERE s.status='posted'
         GROUP BY brand ORDER BY units DESC LIMIT 6`,
      ).all() as DashboardSummary['bestBrands'],
      recentSales: this.sqlite.prepare(
        `SELECT s.id, s.invoice_no invoiceNo, COALESCE(c.name,'Walk-in Customer') customer, s.total_paisa totalPaisa, s.date
         FROM sales s LEFT JOIN customers c ON c.id=s.customer_id WHERE s.status='posted' ORDER BY s.date DESC, s.created_at DESC LIMIT 6`,
      ).all() as DashboardSummary['recentSales'],
      recentPurchases: this.sqlite.prepare(
        `SELECT p.id, p.invoice_no invoiceNo, COALESCE(s.name,'Supplier') supplier, p.total_paisa totalPaisa, p.date
         FROM purchases p LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE p.status='posted' ORDER BY p.date DESC, p.created_at DESC LIMIT 6`,
      ).all() as DashboardSummary['recentPurchases'],
      lowStock: this.sqlite.prepare(
        `SELECT name product, quantity_on_hand quantity FROM products
         WHERE is_active=1 AND track_imei=0 AND quantity_on_hand<=reorder_level ORDER BY quantity_on_hand LIMIT 6`,
      ).all() as DashboardSummary['lowStock'],
      outstandingCustomers: this.sqlite.prepare(
        `SELECT c.name customer,
                c.opening_balance_paisa
                + COALESCE((SELECT SUM(total_paisa) FROM sales WHERE customer_id=c.id AND status='posted'),0)
                - COALESCE((SELECT SUM(amount_paisa) FROM payments WHERE party_type='customer' AND party_id=c.id AND direction='in'),0)
                - COALESCE((SELECT SUM(CASE WHEN kind='sale_return' THEN total_paisa-refund_paisa
                    ELSE total_paisa-exchange_new_price_paisa-refund_paisa END)
                    FROM returns WHERE customer_id=c.id AND kind IN ('sale_return','exchange') AND status='posted'),0)
                AS balancePaisa
         FROM customers c WHERE balancePaisa>0 ORDER BY balancePaisa DESC LIMIT 6`,
      ).all() as DashboardSummary['outstandingCustomers'],
    };
  }

  private audit(action: string, entityType: string, entityId: string | null, details: string) {
    this.sqlite.prepare('INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,details,created_at) VALUES (?,?,?,?,?,?,?)')
      .run(randomUUID(), this.sessionUser?.id ?? null, action, entityType, entityId, details, now());
  }

  private brandRow(id: string): Brand {
    const row = this.sqlite.prepare(
      `SELECT b.id, b.name, b.is_active AS isActive,
              (SELECT COUNT(*) FROM products p WHERE p.brand_id=b.id) AS productCount
       FROM brands b WHERE b.id=?`,
    ).get(id) as { id: string; name: string; isActive: number; productCount: number } | undefined;
    if (!row) throw new Error('Brand not found.');
    return { ...row, isActive: row.isActive === 1 };
  }

  listBrands(): Brand[] {
    this.requireAuth();
    const rows = this.sqlite.prepare(
      `SELECT b.id, b.name, b.is_active AS isActive,
              (SELECT COUNT(*) FROM products p WHERE p.brand_id=b.id) AS productCount
       FROM brands b ORDER BY b.is_active DESC, b.name COLLATE NOCASE`,
    ).all() as { id: string; name: string; isActive: number; productCount: number }[];
    return rows.map((row) => ({ ...row, isActive: row.isActive === 1 }));
  }

  saveBrand(input: { id?: string; name: string }): Brand {
    this.requireAuth();
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (name.length < 2) throw new Error('Brand name must be at least 2 characters.');
    const duplicate = this.sqlite.prepare(
      'SELECT id FROM brands WHERE lower(name)=lower(?) AND (? IS NULL OR id<>?)',
    ).get(name, input.id ?? null, input.id ?? null) as { id: string } | undefined;
    if (duplicate) throw new Error(`Brand "${name}" already exists.`);
    const ts = now();
    if (input.id) {
      const result = this.sqlite.prepare('UPDATE brands SET name=?, updated_at=? WHERE id=?').run(name, ts, input.id);
      if (result.changes === 0) throw new Error('Brand not found.');
      this.audit('brand_updated', 'brand', input.id, name);
      return this.brandRow(input.id);
    }
    const id = randomUUID();
    this.sqlite.prepare('INSERT INTO brands(id,name,is_active,created_at,updated_at) VALUES (?,?,1,?,?)').run(id, name, ts, ts);
    this.audit('brand_created', 'brand', id, name);
    return this.brandRow(id);
  }

  setBrandActive(id: string, isActive: boolean): Brand {
    this.requireAuth();
    const result = this.sqlite.prepare('UPDATE brands SET is_active=?, updated_at=? WHERE id=?')
      .run(isActive ? 1 : 0, now(), id);
    if (result.changes === 0) throw new Error('Brand not found.');
    this.audit(isActive ? 'brand_activated' : 'brand_deactivated', 'brand', id, '');
    return this.brandRow(id);
  }

  private productRow(id: string): Product {
    const row = this.sqlite.prepare(
      `SELECT p.id, p.brand_id AS brandId, COALESCE(b.name,'No Brand') AS brandName,
              p.name, p.model, p.category, p.ram, p.storage, p.color, p.condition,
              p.description, COALESCE(p.barcode,'') AS barcode, p.warranty_info AS warrantyInfo,
              p.track_imei AS trackImei, p.quantity_on_hand AS quantityOnHand,
              p.reorder_level AS reorderLevel, p.default_purchase_paisa AS defaultPurchasePaisa, p.avg_cost_paisa AS avgCostPaisa,
              p.default_selling_paisa AS defaultSellingPaisa, p.is_active AS isActive,
              (SELECT COUNT(*) FROM handsets h WHERE h.product_id=p.id) AS totalHandsets,
              (SELECT COUNT(*) FROM handsets h WHERE h.product_id=p.id AND h.status='in_stock') AS availableHandsets,
              (SELECT COUNT(*) FROM handsets h WHERE h.product_id=p.id AND h.status='sold') AS soldHandsets,
              (SELECT COUNT(*) FROM handsets h WHERE h.product_id=p.id AND h.status='reserved') AS reservedHandsets,
              (SELECT COUNT(*) FROM handsets h WHERE h.product_id=p.id AND h.status='defective') AS defectiveHandsets,
              CASE WHEN p.track_imei=1
                THEN COALESCE((SELECT SUM(purchase_price_paisa+additional_cost_paisa) FROM handsets h WHERE h.product_id=p.id AND h.status IN ('in_stock','reserved')),0)
                ELSE p.quantity_on_hand*(CASE WHEN p.avg_cost_paisa>0 THEN p.avg_cost_paisa ELSE p.default_purchase_paisa END) END AS stockValuePaisa,
              CASE WHEN p.track_imei=1
                THEN COALESCE((SELECT SUM(selling_price_paisa) FROM handsets h WHERE h.product_id=p.id AND h.status IN ('in_stock','reserved')),0)
                ELSE p.quantity_on_hand*p.default_selling_paisa END AS estimatedSellingValuePaisa
       FROM products p LEFT JOIN brands b ON b.id=p.brand_id WHERE p.id=?`,
    ).get(id) as (Omit<Product, 'trackImei' | 'isActive'> & { trackImei: number; isActive: number }) | undefined;
    if (!row) throw new Error('Product not found.');
    return { ...row, trackImei: row.trackImei === 1, isActive: row.isActive === 1 };
  }

  listProducts(): Product[] {
    this.requireAuth();
    const ids = this.sqlite.prepare(
      `SELECT p.id FROM products p LEFT JOIN brands b ON b.id=p.brand_id
       ORDER BY p.is_active DESC, COALESCE(b.name,'') COLLATE NOCASE, p.name COLLATE NOCASE, p.model COLLATE NOCASE`,
    ).all() as { id: string }[];
    return ids.map((row) => this.productRow(row.id));
  }

  saveProduct(input: ProductInput): Product {
    this.requireAuth();
    const name = input.name.trim();
    if (name.length < 2) throw new Error('Product name must be at least 2 characters.');
    const trackImei = input.category === 'accessory' ? false : input.trackImei;
    if (trackImei && input.openingQuantity > 0) {
      throw new Error('IMEI-tracked products receive stock as individual handsets, not as a quantity.');
    }
    if (input.brandId) {
      const brand = this.sqlite.prepare('SELECT is_active AS isActive FROM brands WHERE id=?').get(input.brandId) as { isActive: number } | undefined;
      if (!brand) throw new Error('Selected brand does not exist.');
      if (brand.isActive !== 1 && !input.id) throw new Error('Selected brand is inactive. Reactivate it first.');
    }
    const barcode = input.barcode.trim() || null;
    if (barcode) {
      const duplicate = this.sqlite.prepare(
        'SELECT id FROM products WHERE barcode=? AND (? IS NULL OR id<>?)',
      ).get(barcode, input.id ?? null, input.id ?? null) as { id: string } | undefined;
      if (duplicate) throw new Error(`Barcode "${barcode}" is already used by another product.`);
    }
    const ts = now();
    const values = [
      input.brandId, name, input.model.trim(), input.category, input.ram.trim(), input.storage.trim(),
      input.color.trim(), input.condition, input.description.trim(), barcode, input.warrantyInfo.trim(),
      trackImei ? 1 : 0, input.reorderLevel, input.defaultPurchasePaisa, input.defaultSellingPaisa,
    ];

    if (input.id) {
      const existing = this.productRow(input.id);
      if (existing.trackImei !== trackImei && (existing.totalHandsets > 0 || existing.quantityOnHand > 0)) {
        throw new Error('IMEI tracking cannot be changed after stock exists for this product.');
      }
      this.sqlite.transaction(() => {
        this.sqlite.prepare(
          `UPDATE products SET brand_id=?, name=?, model=?, category=?, ram=?, storage=?, color=?,
             condition=?, description=?, barcode=?, warranty_info=?, track_imei=?, reorder_level=?,
             default_purchase_paisa=?, avg_cost_paisa=CASE WHEN quantity_on_hand=0 THEN ? ELSE avg_cost_paisa END, default_selling_paisa=?, updated_at=? WHERE id=?`,
        ).run(...values.slice(0, 14), input.defaultPurchasePaisa, values[14], ts, input.id);
        this.audit('product_updated', 'product', input.id!, `${name} ${input.model}`.trim());
      })();
      return this.productRow(input.id);
    }

    const id = randomUUID();
    const openingQuantity = trackImei ? 0 : input.openingQuantity;
    this.sqlite.transaction(() => {
      this.sqlite.prepare(
        `INSERT INTO products(id,brand_id,name,model,category,ram,storage,color,condition,description,
           barcode,warranty_info,track_imei,quantity_on_hand,reorder_level,default_purchase_paisa,
           avg_cost_paisa,default_selling_paisa,is_active,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)`,
      ).run(id, ...values.slice(0, 12), openingQuantity, values[12], values[13], values[13], values[14], ts, ts);
      if (openingQuantity > 0) {
        this.sqlite.prepare(
          `INSERT INTO stock_movements(id,product_id,kind,quantity_delta,reference_type,reference_id,created_at)
           VALUES (?,?, 'opening', ?, 'product_created', ?, ?)`,
        ).run(randomUUID(), id, openingQuantity, id, ts);
        const value = openingQuantity * input.defaultPurchasePaisa;
        if (value > 0) {
          this.postJournal({
            date: today(), sourceType: 'opening_stock', sourceId: id,
            description: `Opening stock: ${name} ${input.model}`.trim(),
            lines: [
              { accountCode: '1200', debitPaisa: value },
              { accountCode: '3000', creditPaisa: value },
            ],
          });
        }
      }
      this.audit('product_created', 'product', id, `${name} ${input.model}`.trim());
    })();
    return this.productRow(id);
  }

  setProductActive(id: string, isActive: boolean): Product {
    this.requireAuth();
    const result = this.sqlite.prepare('UPDATE products SET is_active=?, updated_at=? WHERE id=?')
      .run(isActive ? 1 : 0, now(), id);
    if (result.changes === 0) throw new Error('Product not found.');
    this.audit(isActive ? 'product_activated' : 'product_deactivated', 'product', id, '');
    return this.productRow(id);
  }

  adjustStock(input: StockAdjustmentInput): Product {
    this.requireAuth();
    if (!Number.isInteger(input.quantityDelta) || input.quantityDelta === 0) {
      throw new Error('Stock adjustment quantity cannot be zero.');
    }
    const positiveReasons = ['opening', 'correction_in'];
    if (positiveReasons.includes(input.reason) && input.quantityDelta < 0) {
      throw new Error('This adjustment reason requires a positive quantity.');
    }
    if (!positiveReasons.includes(input.reason) && input.quantityDelta > 0) {
      throw new Error('This adjustment reason requires a negative quantity.');
    }
    const product = this.productRow(input.productId);
    if (!product.isActive) throw new Error('Reactivate this product before adjusting its stock.');
    if (product.trackImei) throw new Error('IMEI-tracked stock changes through handset records, not quantity adjustment.');
    const newQuantity = product.quantityOnHand + input.quantityDelta;
    if (newQuantity < 0) {
      throw new Error(`Only ${product.quantityOnHand} units are in stock; this adjustment would make stock negative.`);
    }
    const ts = now();
    const value = Math.abs(input.quantityDelta) * (product.avgCostPaisa > 0 ? product.avgCostPaisa : product.defaultPurchasePaisa);
    this.sqlite.transaction(() => {
      this.sqlite.prepare('UPDATE products SET quantity_on_hand=?, updated_at=? WHERE id=?')
        .run(newQuantity, ts, input.productId);
      this.sqlite.prepare(
        `INSERT INTO stock_movements(id,product_id,kind,quantity_delta,reference_type,reference_id,created_at)
         VALUES (?,?,?,?, 'stock_adjustment', ?, ?)`,
      ).run(randomUUID(), input.productId, input.reason, input.quantityDelta, input.productId, ts);
      if (value > 0) {
        const lines = input.reason === 'opening'
          ? [{ accountCode: '1200', debitPaisa: value }, { accountCode: '3000', creditPaisa: value }]
          : input.quantityDelta > 0
            ? [{ accountCode: '1200', debitPaisa: value }, { accountCode: '5000', creditPaisa: value }]
            : [{ accountCode: '5000', debitPaisa: value }, { accountCode: '1200', creditPaisa: value }];
        this.postJournal({
          date: today(), sourceType: 'stock_adjustment', sourceId: input.productId,
          description: `Stock ${input.reason.replaceAll('_', ' ')}: ${product.name} ${product.model}`.trim(),
          lines,
        });
      }
      this.audit('stock_adjusted', 'product', input.productId,
        `${input.reason} ${input.quantityDelta > 0 ? '+' : ''}${input.quantityDelta}${input.note.trim() ? ` — ${input.note.trim()}` : ''}`);
    })();
    return this.productRow(input.productId);
  }

  inventoryOverview(): InventoryOverview {
    this.requireAuth();
    const brands = this.listBrands();
    const products = this.listProducts();
    const movements = this.sqlite.prepare(
      `SELECT sm.id, sm.product_id AS productId,
              TRIM(p.name || ' ' || p.model) AS productName,
              sm.kind, sm.quantity_delta AS quantityDelta,
              sm.reference_type AS referenceType, sm.created_at AS createdAt
       FROM stock_movements sm JOIN products p ON p.id=sm.product_id
       ORDER BY sm.created_at DESC LIMIT 30`,
    ).all() as InventoryOverview['movements'];
    const activeProducts = products.filter((product) => product.isActive);
    return {
      brands,
      products,
      movements,
      totals: {
        activeBrands: brands.filter((brand) => brand.isActive).length,
        productCount: activeProducts.length,
        accessoryUnits: activeProducts.filter((p) => !p.trackImei).reduce((sum, p) => sum + p.quantityOnHand, 0),
        lowStockCount: activeProducts.filter((p) => !p.trackImei && p.quantityOnHand <= p.reorderLevel).length,
        stockValuePaisa: activeProducts.reduce((sum, p) => sum + p.stockValuePaisa, 0),
        estimatedSellingValuePaisa: activeProducts.reduce((sum, p) => sum + p.estimatedSellingValuePaisa, 0),
        totalHandsets: activeProducts.reduce((sum, p) => sum + p.totalHandsets, 0),
        availableHandsets: activeProducts.reduce((sum, p) => sum + p.availableHandsets, 0),
      },
    };
  }

  private normalizeImei(value: string, label: string, required: boolean): string | null {
    const imei = value.replace(/[\s-]/g, '').trim();
    if (!imei) {
      if (required) throw new Error(`${label} is required.`);
      return null;
    }
    if (!/^\d{14,17}$/.test(imei)) {
      throw new Error(`${label} must be 14 to 17 digits. Check the number on the box or dial *#06#.`);
    }
    return imei;
  }

  private handsetRow(id: string): Handset {
    const row = this.sqlite.prepare(
      `SELECT h.id, h.product_id AS productId,
              TRIM(p.name || ' ' || p.model) AS productName,
              COALESCE(b.name,'No Brand') AS brandName,
              TRIM(COALESCE(p.ram,'') || CASE WHEN p.storage<>'' THEN ' · ' || p.storage ELSE '' END ||
                   CASE WHEN p.color<>'' THEN ' · ' || p.color ELSE '' END) AS variant,
              COALESCE(h.imei1,'') AS imei1, COALESCE(h.imei2,'') AS imei2,
              h.serial_number AS serialNumber, h.status,
              h.purchase_price_paisa AS purchasePricePaisa,
              h.additional_cost_paisa AS additionalCostPaisa,
              h.purchase_price_paisa+h.additional_cost_paisa AS totalCostPaisa,
              h.selling_price_paisa AS sellingPricePaisa,
              h.selling_price_paisa-(h.purchase_price_paisa+h.additional_cost_paisa) AS expectedProfitPaisa,
              h.supplier_id AS supplierId, COALESCE(s.name,'') AS supplierName,
              h.purchase_id AS purchaseId, COALESCE(h.purchase_date,'') AS purchaseDate,
              h.sale_id AS saleId, COALESCE(h.warranty_expiry,'') AS warrantyExpiry,
              h.notes, h.created_at AS createdAt, h.updated_at AS updatedAt
       FROM handsets h
       JOIN products p ON p.id=h.product_id
       LEFT JOIN brands b ON b.id=p.brand_id
       LEFT JOIN suppliers s ON s.id=h.supplier_id
       WHERE h.id=?`,
    ).get(id) as Handset | undefined;
    if (!row) throw new Error('Handset not found.');
    return row;
  }

  listHandsets(): Handset[] {
    this.requireAuth();
    const ids = this.sqlite.prepare(
      `SELECT h.id FROM handsets h JOIN products p ON p.id=h.product_id
       ORDER BY CASE h.status WHEN 'in_stock' THEN 0 WHEN 'reserved' THEN 1 WHEN 'under_repair' THEN 2
                WHEN 'defective' THEN 3 WHEN 'returned' THEN 4 ELSE 5 END,
                p.name COLLATE NOCASE, h.created_at DESC`,
    ).all() as { id: string }[];
    return ids.map((row) => this.handsetRow(row.id));
  }

  handsetOverview(): HandsetOverview {
    this.requireAuth();
    const handsets = this.listHandsets();
    const products = this.listProducts().filter((product) => product.trackImei && product.isActive);
    const count = (status: HandsetStatus) => handsets.filter((handset) => handset.status === status).length;
    const sellable = handsets.filter((handset) => handset.status === 'in_stock' || handset.status === 'reserved');
    return {
      handsets,
      products,
      totals: {
        total: handsets.length,
        inStock: count('in_stock'),
        reserved: count('reserved'),
        sold: count('sold'),
        returned: count('returned'),
        defective: count('defective'),
        underRepair: count('under_repair'),
        stockValuePaisa: sellable.reduce((sum, handset) => sum + handset.totalCostPaisa, 0),
        estimatedSellingValuePaisa: sellable.reduce((sum, handset) => sum + handset.sellingPricePaisa, 0),
      },
    };
  }

  private assertStatusTransition(from: HandsetStatus, to: HandsetStatus, note: string) {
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
      throw new Error(
        to === 'sold'
          ? 'A handset becomes sold only through Sales & POS, never by manual status change.'
          : `Status cannot change from ${from.replaceAll('_', ' ')} to ${to.replaceAll('_', ' ')}.`,
      );
    }
    if (to === 'in_stock' && (from === 'defective' || from === 'returned') && note.trim().length < 3) {
      throw new Error('Add an inspection note before returning this handset to sellable stock.');
    }
  }

  saveHandset(input: HandsetInput): Handset {
    this.requireAuth();
    const imei1 = this.normalizeImei(input.imei1, 'IMEI 1', true)!;
    const imei2 = this.normalizeImei(input.imei2, 'IMEI 2', false);
    if (imei2 && imei1 === imei2) throw new Error('IMEI 1 and IMEI 2 cannot be the same number.');
    const product = this.productRow(input.productId);
    if (!product.trackImei) throw new Error('This product is quantity-tracked. Choose an IMEI-tracked mobile product.');
    if (!product.isActive && !input.id) throw new Error('This product is inactive. Reactivate it before adding handsets.');

    for (const imei of [imei1, imei2].filter(Boolean) as string[]) {
      const existing = this.sqlite.prepare('SELECT handset_id AS handsetId FROM imei_registry WHERE imei=?')
        .get(imei) as { handsetId: string } | undefined;
      if (existing && existing.handsetId !== input.id) {
        throw new Error(`IMEI ${imei} is already registered to another handset.`);
      }
    }

    const ts = now();
    const totalCost = input.purchasePricePaisa + input.additionalCostPaisa;

    if (input.id) {
      const existing = this.handsetRow(input.id);
      this.assertStatusTransition(existing.status, input.status, input.notes);
      if (existing.saleId || existing.status === 'sold') {
        if (existing.productId !== input.productId || existing.imei1 !== imei1 || (existing.imei2 || null) !== imei2
          || existing.totalCostPaisa !== totalCost) {
          throw new Error('Product, IMEI and cost are locked after a handset is sold.');
        }
      }
      if (existing.purchaseId && (existing.productId !== input.productId || existing.imei1 !== imei1
        || (existing.imei2 || null) !== imei2 || existing.totalCostPaisa !== totalCost)) {
        throw new Error('Product, IMEI and cost are locked because this handset came from a purchase invoice.');
      }
      this.sqlite.transaction(() => {
        this.sqlite.prepare(
          `UPDATE handsets SET product_id=?, imei1=?, imei2=?, serial_number=?, status=?,
             purchase_price_paisa=?, additional_cost_paisa=?, selling_price_paisa=?,
             purchase_date=?, warranty_expiry=?, notes=?, updated_at=? WHERE id=?`,
        ).run(
          input.productId, imei1, imei2, input.serialNumber.trim(), input.status,
          input.purchasePricePaisa, input.additionalCostPaisa, input.sellingPricePaisa,
          input.purchaseDate || null, input.warrantyExpiry || null, input.notes.trim(), ts, input.id,
        );
        this.sqlite.prepare('DELETE FROM imei_registry WHERE handset_id=?').run(input.id);
        const register = this.sqlite.prepare('INSERT INTO imei_registry(imei,handset_id,slot) VALUES (?,?,?)');
        register.run(imei1, input.id, 1);
        if (imei2) register.run(imei2, input.id, 2);

        const costDifference = totalCost - existing.totalCostPaisa;
        if (costDifference !== 0 && existing.status !== 'sold') {
          const value = Math.abs(costDifference);
          this.postJournal({
            date: today(), sourceType: 'handset_cost_correction', sourceId: input.id,
            description: `Handset cost correction: IMEI ${imei1}`,
            lines: costDifference > 0
              ? [{ accountCode: '1200', debitPaisa: value }, { accountCode: '3000', creditPaisa: value }]
              : [{ accountCode: '3000', debitPaisa: value }, { accountCode: '1200', creditPaisa: value }],
          });
        }
        if (existing.status !== input.status) {
          this.sqlite.prepare(
            `INSERT INTO stock_movements(id,product_id,handset_id,kind,quantity_delta,reference_type,reference_id,created_at)
             VALUES (?,?,?, ?,0,'handset_status',?,?)`,
          ).run(randomUUID(), input.productId, input.id, `status_${input.status}`, input.id, ts);
        }
        this.audit('handset_updated', 'handset', input.id ?? null, `IMEI ${imei1} · ${product.name} ${product.model}`.trim());
      })();
      return this.handsetRow(input.id);
    }

    if (input.status === 'sold' || input.status === 'returned') {
      throw new Error('A new handset cannot start as sold or returned. Register it in stock, reserved, defective or under repair.');
    }
    const id = randomUUID();
    this.sqlite.transaction(() => {
      this.sqlite.prepare(
        `INSERT INTO handsets(id,product_id,imei1,imei2,serial_number,status,purchase_price_paisa,
           additional_cost_paisa,selling_price_paisa,purchase_date,warranty_expiry,notes,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(
        id, input.productId, imei1, imei2, input.serialNumber.trim(), input.status,
        input.purchasePricePaisa, input.additionalCostPaisa, input.sellingPricePaisa,
        input.purchaseDate || null, input.warrantyExpiry || null, input.notes.trim(), ts, ts,
      );
      const register = this.sqlite.prepare('INSERT INTO imei_registry(imei,handset_id,slot) VALUES (?,?,?)');
      register.run(imei1, id, 1);
      if (imei2) register.run(imei2, id, 2);
      this.sqlite.prepare(
        `INSERT INTO stock_movements(id,product_id,handset_id,kind,quantity_delta,reference_type,reference_id,created_at)
         VALUES (?,?,?, 'handset_opening',1,'handset_created',?,?)`,
      ).run(randomUUID(), input.productId, id, id, ts);
      if (totalCost > 0) {
        this.postJournal({
          date: input.purchaseDate || today(), sourceType: 'opening_handset', sourceId: id,
          description: `Opening handset: ${product.name} ${product.model} · IMEI ${imei1}`.trim(),
          lines: [
            { accountCode: '1200', debitPaisa: totalCost },
            { accountCode: '3000', creditPaisa: totalCost },
          ],
        });
      }
      this.audit('handset_created', 'handset', id, `IMEI ${imei1} · ${product.name} ${product.model}`.trim());
    })();
    return this.handsetRow(id);
  }

  setHandsetStatus(input: { id: string; status: HandsetStatus; note: string }): Handset {
    this.requireAuth();
    const existing = this.handsetRow(input.id);
    this.assertStatusTransition(existing.status, input.status, input.note);
    if (existing.status === input.status) return existing;
    const ts = now();
    this.sqlite.transaction(() => {
      this.sqlite.prepare('UPDATE handsets SET status=?, updated_at=? WHERE id=?').run(input.status, ts, input.id);
      this.sqlite.prepare(
        `INSERT INTO stock_movements(id,product_id,handset_id,kind,quantity_delta,reference_type,reference_id,created_at)
         VALUES (?,?,?, ?,0,'handset_status',?,?)`,
      ).run(randomUUID(), existing.productId, input.id, `status_${input.status}`, input.id, ts);
      this.audit(
        'handset_status_changed', 'handset', input.id,
        `${existing.status.replaceAll('_', ' ')} → ${input.status.replaceAll('_', ' ')}${input.note.trim() ? ` — ${input.note.trim()}` : ''}`,
      );
    })();
    return this.handsetRow(input.id);
  }

  handsetDetail(query: string): HandsetDetail | null {
    this.requireAuth();
    const needle = query.trim().replace(/[\s-]/g, '');
    if (needle.length < 3) return null;
    const row = this.sqlite.prepare(
      `SELECT id FROM handsets
       WHERE id=? OR imei1=? OR imei2=? OR serial_number=?
          OR imei1 LIKE ? OR imei2 LIKE ? OR serial_number LIKE ?
       ORDER BY CASE WHEN imei1=? OR imei2=? OR serial_number=? THEN 0 ELSE 1 END, created_at DESC
       LIMIT 1`,
    ).get(query.trim(), needle, needle, query.trim(), `%${needle}%`, `%${needle}%`, `%${query.trim()}%`, needle, needle, query.trim()) as { id: string } | undefined;
    if (!row) return null;
    const handset = this.handsetRow(row.id);
    const events: HandsetDetail['history'] = [];

    const audits = this.sqlite.prepare(
      `SELECT id, action, details, created_at AS date FROM audit_log
       WHERE entity_type='handset' AND entity_id=? ORDER BY created_at DESC`,
    ).all(row.id) as { id: string; action: string; details: string; date: string }[];
    for (const audit of audits) {
      events.push({
        id: `audit-${audit.id}`, kind: audit.action,
        title: audit.action.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
        description: audit.details, date: audit.date,
      });
    }

    const purchases = this.sqlite.prepare(
      `SELECT p.id, p.invoice_no AS invoiceNo, p.date, COALESCE(s.name,'Supplier') AS supplier,
              pi.unit_price_paisa AS unitPricePaisa
       FROM purchase_items pi JOIN purchases p ON p.id=pi.purchase_id
       LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE pi.handset_id=?`,
    ).all(row.id) as { id: string; invoiceNo: string; date: string; supplier: string; unitPricePaisa: number }[];
    for (const purchase of purchases) {
      events.push({
        id: `purchase-${purchase.id}`, kind: 'purchase', title: `Purchased · ${purchase.invoiceNo}`,
        description: `From ${purchase.supplier}`, date: purchase.date,
      });
    }

    const sales = this.sqlite.prepare(
      `SELECT s.id, s.invoice_no AS invoiceNo, s.date, COALESCE(c.name,'Walk-in Customer') AS customer
       FROM sale_items si JOIN sales s ON s.id=si.sale_id
       LEFT JOIN customers c ON c.id=s.customer_id WHERE si.handset_id=?`,
    ).all(row.id) as { id: string; invoiceNo: string; date: string; customer: string }[];
    for (const sale of sales) {
      events.push({
        id: `sale-${sale.id}`, kind: 'sale', title: `Sold · ${sale.invoiceNo}`,
        description: `To ${sale.customer}`, date: sale.date,
      });
    }

    const warranties = this.sqlite.prepare(
      `SELECT id, provider, start_date AS startDate, expiry_date AS expiryDate, status, created_at AS createdAt
       FROM warranties WHERE handset_id=? OR imei IN (?,?)`,
    ).all(row.id, handset.imei1, handset.imei2) as { id: string; provider: string; startDate: string | null; expiryDate: string | null; status: string; createdAt: string }[];
    for (const warranty of warranties) {
      events.push({
        id: `warranty-${warranty.id}`, kind: 'warranty', title: `Warranty · ${warranty.status}`,
        description: `${warranty.provider || 'Provider not recorded'}${warranty.expiryDate ? ` · expires ${warranty.expiryDate}` : ''}`,
        date: warranty.startDate || warranty.createdAt,
      });
    }

    const repairs = this.sqlite.prepare(
      `SELECT id, job_no AS jobNo, problem, status, received_date AS receivedDate
       FROM repairs WHERE imei IN (?,?)`,
    ).all(handset.imei1, handset.imei2) as { id: string; jobNo: string; problem: string; status: string; receivedDate: string }[];
    for (const repair of repairs) {
      events.push({
        id: `repair-${repair.id}`, kind: 'repair', title: `Repair ${repair.jobNo} · ${repair.status.replaceAll('_', ' ')}`,
        description: repair.problem, date: repair.receivedDate,
      });
    }

    if (events.length === 0) {
      events.push({
        id: `created-${handset.id}`, kind: 'handset_created', title: 'Handset Registered',
        description: `IMEI ${handset.imei1} · ${handset.productName}`, date: handset.createdAt,
      });
    }
    events.sort((a, b) => b.date.localeCompare(a.date));
    return { handset, history: events };
  }

  private paymentAccount(method: PaymentMethod): string {
    return { cash: '1000', bank: '1010', easypaisa: '1020', jazzcash: '1030' }[method];
  }

  private nextNumber(prefix: string): number {
    const counter = this.sqlite.prepare('SELECT next_number AS n FROM invoice_counters WHERE prefix=?')
      .get(prefix) as { n: number } | undefined;
    if (!counter) {
      this.sqlite.prepare('INSERT INTO invoice_counters(prefix,next_number) VALUES (?,2)').run(prefix);
      return 1;
    }
    this.sqlite.prepare('UPDATE invoice_counters SET next_number=next_number+1 WHERE prefix=?').run(prefix);
    return counter.n;
  }

  private supplierRow(id: string): Supplier {
    const row = this.sqlite.prepare(
      `SELECT s.id, s.name, s.company, s.phone, s.address,
              s.opening_balance_paisa AS openingBalancePaisa,
              s.opening_balance_paisa
                + COALESCE((SELECT SUM(total_paisa) FROM purchases WHERE supplier_id=s.id AND status='posted'),0)
                - COALESCE((SELECT SUM(amount_paisa) FROM payments WHERE party_type='supplier' AND party_id=s.id AND direction='out'),0)
                - COALESCE((SELECT SUM(total_paisa-refund_paisa) FROM returns WHERE supplier_id=s.id AND kind='purchase_return' AND status='posted'),0)
                AS balancePaisa,
              COALESCE((SELECT SUM(total_paisa) FROM purchases WHERE supplier_id=s.id AND status='posted'),0) AS totalPurchasesPaisa,
              COALESCE((SELECT SUM(amount_paisa) FROM payments WHERE party_type='supplier' AND party_id=s.id AND direction='out'),0) AS totalPaidPaisa,
              s.notes, s.is_active AS isActive
       FROM suppliers s WHERE s.id=?`,
    ).get(id) as (Omit<Supplier, 'isActive'> & { isActive: number }) | undefined;
    if (!row) throw new Error('Supplier not found.');
    return { ...row, isActive: row.isActive === 1 };
  }

  listSuppliers(): Supplier[] {
    this.requireAuth();
    const ids = this.sqlite.prepare('SELECT id FROM suppliers ORDER BY is_active DESC, name COLLATE NOCASE')
      .all() as { id: string }[];
    return ids.map((row) => this.supplierRow(row.id));
  }

  saveSupplier(input: SupplierInput): Supplier {
    this.requireAuth();
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (name.length < 2) throw new Error('Supplier name must be at least 2 characters.');
    const duplicate = this.sqlite.prepare(
      'SELECT id FROM suppliers WHERE name=? COLLATE NOCASE AND (? IS NULL OR id<>?)',
    ).get(name, input.id ?? null, input.id ?? null) as { id: string } | undefined;
    if (duplicate) throw new Error(`Supplier "${name}" already exists.`);
    const ts = now();

    if (input.id) {
      const existing = this.supplierRow(input.id);
      const openingDifference = input.openingBalancePaisa - existing.openingBalancePaisa;
      if (openingDifference !== 0 && (existing.totalPurchasesPaisa > 0 || existing.totalPaidPaisa > 0)) {
        throw new Error('Opening balance is locked after purchases or payments exist for this supplier.');
      }
      this.sqlite.transaction(() => {
        this.sqlite.prepare(
          `UPDATE suppliers SET name=?, company=?, phone=?, address=?, opening_balance_paisa=?, notes=?, updated_at=?
           WHERE id=?`,
        ).run(name, input.company.trim(), input.phone.trim(), input.address.trim(),
          input.openingBalancePaisa, input.notes.trim(), ts, input.id);
        if (openingDifference !== 0) {
          const value = Math.abs(openingDifference);
          this.postJournal({
            date: today(), sourceType: 'supplier_opening_correction', sourceId: input.id,
            description: `Supplier opening balance correction: ${name}`,
            lines: openingDifference > 0
              ? [
                  { accountCode: '3000', debitPaisa: value },
                  { accountCode: '2000', creditPaisa: value, partyType: 'supplier', partyId: input.id },
                ]
              : [
                  { accountCode: '2000', debitPaisa: value, partyType: 'supplier', partyId: input.id },
                  { accountCode: '3000', creditPaisa: value },
                ],
          });
        }
        this.audit('supplier_updated', 'supplier', input.id!, name);
      })();
      return this.supplierRow(input.id);
    }

    const id = randomUUID();
    this.sqlite.transaction(() => {
      this.sqlite.prepare(
        `INSERT INTO suppliers(id,name,company,phone,address,opening_balance_paisa,notes,is_active,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,1,?,?)`,
      ).run(id, name, input.company.trim(), input.phone.trim(), input.address.trim(),
        input.openingBalancePaisa, input.notes.trim(), ts, ts);
      if (input.openingBalancePaisa > 0) {
        this.postJournal({
          date: today(), sourceType: 'supplier_opening_balance', sourceId: id,
          description: `Supplier opening balance: ${name}`,
          lines: [
            { accountCode: '3000', debitPaisa: input.openingBalancePaisa },
            { accountCode: '2000', creditPaisa: input.openingBalancePaisa, partyType: 'supplier', partyId: id },
          ],
        });
      }
      this.audit('supplier_created', 'supplier', id, name);
    })();
    return this.supplierRow(id);
  }

  setSupplierActive(id: string, isActive: boolean): Supplier {
    this.requireAuth();
    const result = this.sqlite.prepare('UPDATE suppliers SET is_active=?, updated_at=? WHERE id=?')
      .run(isActive ? 1 : 0, now(), id);
    if (result.changes === 0) throw new Error('Supplier not found.');
    this.audit(isActive ? 'supplier_activated' : 'supplier_deactivated', 'supplier', id, '');
    return this.supplierRow(id);
  }

  private purchaseRow(id: string): Purchase {
    const row = this.sqlite.prepare(
      `SELECT p.id, p.invoice_no AS invoiceNo, p.supplier_invoice_no AS supplierInvoiceNo,
              p.supplier_id AS supplierId, COALESCE(s.name,'Supplier') AS supplierName,
              p.date, p.subtotal_paisa AS subtotalPaisa, p.discount_paisa AS discountPaisa,
              p.additional_cost_paisa AS additionalCostPaisa, p.tax_paisa AS taxPaisa,
              p.total_paisa AS totalPaisa, p.paid_paisa AS paidPaisa,
              p.total_paisa-p.paid_paisa
                - COALESCE((SELECT SUM(total_paisa-refund_paisa) FROM returns WHERE purchase_id=p.id AND kind='purchase_return' AND status='posted'),0)
                AS balancePaisa, p.status, p.notes,
              (SELECT COUNT(*) FROM purchase_items WHERE purchase_id=p.id) AS itemCount,
              (SELECT COUNT(*) FROM purchase_items WHERE purchase_id=p.id AND handset_id IS NOT NULL) AS handsetCount
       FROM purchases p LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE p.id=?`,
    ).get(id) as Purchase | undefined;
    if (!row) throw new Error('Purchase not found.');
    return row;
  }

  listPurchases(): Purchase[] {
    this.requireAuth();
    const ids = this.sqlite.prepare(
      "SELECT id FROM purchases WHERE status='posted' ORDER BY date DESC, created_at DESC",
    ).all() as { id: string }[];
    return ids.map((row) => this.purchaseRow(row.id));
  }

  purchaseOverview(): PurchaseOverview {
    this.requireAuth();
    const suppliers = this.listSuppliers();
    const purchases = this.listPurchases();
    return {
      suppliers,
      purchases,
      products: this.listProducts().filter((product) => product.isActive),
      totals: {
        purchaseCount: purchases.length,
        totalPurchasesPaisa: purchases.reduce((sum, purchase) => sum + purchase.totalPaisa, 0),
        totalPaidPaisa: purchases.reduce((sum, purchase) => sum + purchase.paidPaisa, 0),
        totalPayablePaisa: suppliers.reduce((sum, supplier) => sum + Math.max(0, supplier.balancePaisa), 0),
        supplierCount: suppliers.filter((supplier) => supplier.isActive).length,
      },
    };
  }

  purchaseDetail(id: string): PurchaseDetail {
    this.requireAuth();
    const purchase = this.purchaseRow(id);
    const items = this.sqlite.prepare(
      `SELECT pi.id, pi.product_id AS productId, TRIM(p.name || ' ' || p.model) AS productName,
              pi.handset_id AS handsetId, COALESCE(h.imei1,'') AS imei1,
              COALESCE(h.imei2,'') AS imei2, COALESCE(h.serial_number,'') AS serialNumber,
              pi.quantity, pi.unit_price_paisa AS unitPricePaisa, pi.line_total_paisa AS lineTotalPaisa
       FROM purchase_items pi
       JOIN products p ON p.id=pi.product_id
       LEFT JOIN handsets h ON h.id=pi.handset_id
       WHERE pi.purchase_id=? ORDER BY pi.rowid`,
    ).all(id) as PurchaseDetail['items'];
    return { purchase, items };
  }

  supplierDetail(id: string): SupplierDetail {
    this.requireAuth();
    const supplier = this.supplierRow(id);
    const created = this.sqlite.prepare('SELECT created_at AS createdAt FROM suppliers WHERE id=?')
      .get(id) as { createdAt: string };
    type RawEntry = {
      id: string; date: string; kind: 'opening' | 'purchase' | 'payment';
      reference: string; description: string; debitPaisa: number; creditPaisa: number; sortKey: string;
    };
    const raw: RawEntry[] = [];
    if (supplier.openingBalancePaisa > 0) {
      raw.push({
        id: `opening-${id}`, date: created.createdAt.slice(0, 10), kind: 'opening',
        reference: 'Opening', description: 'Opening balance payable',
        debitPaisa: 0, creditPaisa: supplier.openingBalancePaisa, sortKey: created.createdAt,
      });
    }
    const purchases = this.sqlite.prepare(
      `SELECT id, invoice_no AS invoiceNo, supplier_invoice_no AS supplierInvoiceNo,
              date, total_paisa AS totalPaisa, created_at AS createdAt
       FROM purchases WHERE supplier_id=? AND status='posted' ORDER BY date, created_at`,
    ).all(id) as { id: string; invoiceNo: string; supplierInvoiceNo: string; date: string; totalPaisa: number; createdAt: string }[];
    for (const purchase of purchases) {
      raw.push({
        id: `purchase-${purchase.id}`, date: purchase.date, kind: 'purchase',
        reference: purchase.invoiceNo,
        description: purchase.supplierInvoiceNo ? `Supplier invoice ${purchase.supplierInvoiceNo}` : 'Purchase invoice',
        debitPaisa: 0, creditPaisa: purchase.totalPaisa, sortKey: `${purchase.date} ${purchase.createdAt}`,
      });
    }
    const payments = this.sqlite.prepare(
      `SELECT pay.id, pay.date, pay.method, pay.amount_paisa AS amountPaisa,
              pay.reference, pay.notes, pay.created_at AS createdAt, p.invoice_no AS invoiceNo
       FROM payments pay LEFT JOIN purchases p ON p.id=pay.purchase_id
       WHERE pay.party_type='supplier' AND pay.party_id=? AND pay.direction='out'
       ORDER BY pay.date, pay.created_at`,
    ).all(id) as { id: string; date: string; method: string; amountPaisa: number; reference: string; notes: string; createdAt: string; invoiceNo: string | null }[];
    for (const payment of payments) {
      raw.push({
        id: `payment-${payment.id}`, date: payment.date, kind: 'payment',
        reference: payment.invoiceNo || payment.reference || 'Payment',
        description: `Paid by ${payment.method}${payment.notes ? ` — ${payment.notes}` : ''}`,
        debitPaisa: payment.amountPaisa, creditPaisa: 0, sortKey: `${payment.date} ${payment.createdAt}`,
      });
    }
    raw.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    let balance = 0;
    const ledger = raw.map((entry) => {
      balance += entry.creditPaisa - entry.debitPaisa;
      const { sortKey: _sortKey, ...rest } = entry;
      return { ...rest, balancePaisa: balance };
    }).reverse();
    return {
      supplier,
      ledger,
      purchases: this.listPurchases().filter((purchase) => purchase.supplierId === id),
    };
  }

  private allocateAdjustment(lineTotals: number[], adjustment: number): number[] {
    if (adjustment === 0) return lineTotals.map(() => 0);
    const sign = adjustment < 0 ? -1 : 1;
    const amount = Math.abs(adjustment);
    const subtotal = lineTotals.reduce((sum, value) => sum + value, 0);
    if (subtotal <= 0) throw new Error('Purchase items must have a positive total.');
    const exact = lineTotals.map((value) => (amount * value) / subtotal);
    const allocated = exact.map((value) => Math.floor(value));
    let remainder = amount - allocated.reduce((sum, value) => sum + value, 0);
    const order = exact
      .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
      .sort((a, b) => b.fraction - a.fraction);
    for (const item of order) {
      if (remainder <= 0) break;
      allocated[item.index] += 1;
      remainder -= 1;
    }
    return allocated.map((value) => value * sign);
  }

  createPurchase(input: PurchaseInput): PurchaseDetail {
    this.requireAuth();
    const supplier = this.supplierRow(input.supplierId);
    if (!supplier.isActive) throw new Error('This supplier is inactive. Reactivate the supplier before purchasing.');
    if (input.lines.length === 0) throw new Error('Add at least one purchase item.');

    const prepared = input.lines.map((line) => {
      const product = this.productRow(line.productId);
      if (!product.isActive) throw new Error(`Product "${product.name}" is inactive.`);
      if (line.unitPricePaisa <= 0) throw new Error(`Enter a purchase price for ${product.name}.`);
      if (product.trackImei) {
        if (line.quantity !== 1) throw new Error('Each IMEI handset must be its own purchase line with quantity 1.');
        const imei1 = this.normalizeImei(line.imei1, 'IMEI 1', true)!;
        const imei2 = this.normalizeImei(line.imei2, 'IMEI 2', false);
        if (imei2 && imei1 === imei2) throw new Error('IMEI 1 and IMEI 2 cannot be the same number.');
        return { line, product, imei1, imei2, lineTotal: line.unitPricePaisa };
      }
      if (line.quantity <= 0) throw new Error(`Enter a quantity for ${product.name}.`);
      return { line, product, imei1: null, imei2: null, lineTotal: line.quantity * line.unitPricePaisa };
    });

    const seenImeis = new Set<string>();
    for (const item of prepared) {
      for (const imei of [item.imei1, item.imei2].filter(Boolean) as string[]) {
        if (seenImeis.has(imei)) throw new Error(`IMEI ${imei} appears more than once in this purchase.`);
        seenImeis.add(imei);
        const existing = this.sqlite.prepare('SELECT handset_id AS handsetId FROM imei_registry WHERE imei=?')
          .get(imei) as { handsetId: string } | undefined;
        if (existing) throw new Error(`IMEI ${imei} is already registered to another handset.`);
      }
    }

    const subtotal = prepared.reduce((sum, item) => sum + item.lineTotal, 0);
    const adjustment = input.additionalCostPaisa + input.taxPaisa - input.discountPaisa;
    const total = subtotal + adjustment;
    if (total <= 0) throw new Error('Purchase total must be greater than zero.');
    if (input.discountPaisa > subtotal + input.additionalCostPaisa + input.taxPaisa) {
      throw new Error('Discount cannot be greater than the purchase amount.');
    }
    if (input.paidPaisa < 0 || input.paidPaisa > total) {
      throw new Error('Paid amount cannot be greater than the purchase total.');
    }
    const allocations = this.allocateAdjustment(prepared.map((item) => item.lineTotal), adjustment);
    const purchaseId = randomUUID();
    const ts = now();

    this.sqlite.transaction(() => {
      const invoiceNo = `PUR-${String(this.nextNumber('PUR')).padStart(6, '0')}`;
      this.sqlite.prepare(
        `INSERT INTO purchases(id,invoice_no,supplier_invoice_no,supplier_id,date,subtotal_paisa,
           discount_paisa,additional_cost_paisa,tax_paisa,total_paisa,paid_paisa,status,notes,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,'posted',?,?,?)`,
      ).run(purchaseId, invoiceNo, input.supplierInvoiceNo.trim(), input.supplierId, input.date,
        subtotal, input.discountPaisa, input.additionalCostPaisa, input.taxPaisa, total,
        input.paidPaisa, input.notes.trim(), ts, ts);

      prepared.forEach((item, index) => {
        const landedLineTotal = item.lineTotal + allocations[index];
        let handsetId: string | null = null;
        if (item.product.trackImei) {
          handsetId = randomUUID();
          const landedUnitPrice = landedLineTotal;
          this.sqlite.prepare(
            `INSERT INTO handsets(id,product_id,imei1,imei2,serial_number,status,purchase_price_paisa,
               additional_cost_paisa,selling_price_paisa,supplier_id,purchase_id,purchase_date,notes,created_at,updated_at)
             VALUES (?,?,?,?,?,'in_stock',?,?,?,?,?,?,?,?,?)`,
          ).run(handsetId, item.product.id, item.imei1, item.imei2, item.line.serialNumber.trim(),
            landedUnitPrice, 0,
            item.line.sellingPricePaisa || item.product.defaultSellingPaisa,
            input.supplierId, purchaseId, input.date, '', ts, ts);
          const register = this.sqlite.prepare('INSERT INTO imei_registry(imei,handset_id,slot) VALUES (?,?,?)');
          register.run(item.imei1, handsetId, 1);
          if (item.imei2) register.run(item.imei2, handsetId, 2);
          this.sqlite.prepare(
            `INSERT INTO stock_movements(id,product_id,handset_id,kind,quantity_delta,reference_type,reference_id,created_at)
             VALUES (?,?,?,'purchase',1,'purchase',?,?)`,
          ).run(randomUUID(), item.product.id, handsetId, purchaseId, ts);
          this.audit('handset_created', 'handset', handsetId, `IMEI ${item.imei1} · purchased on ${invoiceNo}`);
        } else {
          const currentProduct = this.productRow(item.product.id);
          const oldQuantity = currentProduct.quantityOnHand;
          const oldAvg = currentProduct.avgCostPaisa > 0 ? currentProduct.avgCostPaisa : currentProduct.defaultPurchasePaisa;
          const newQuantity = oldQuantity + item.line.quantity;
          const newAvg = Math.round(((oldQuantity * oldAvg) + landedLineTotal) / newQuantity);
          this.sqlite.prepare('UPDATE products SET quantity_on_hand=?, avg_cost_paisa=?, updated_at=? WHERE id=?')
            .run(newQuantity, newAvg, ts, item.product.id);
          this.sqlite.prepare(
            `INSERT INTO stock_movements(id,product_id,kind,quantity_delta,reference_type,reference_id,created_at)
             VALUES (?,?, 'purchase', ?, 'purchase', ?, ?)`,
          ).run(randomUUID(), item.product.id, item.line.quantity, purchaseId, ts);
        }
        this.sqlite.prepare(
          `INSERT INTO purchase_items(id,purchase_id,product_id,handset_id,quantity,unit_price_paisa,line_total_paisa)
           VALUES (?,?,?,?,?,?,?)`,
        ).run(randomUUID(), purchaseId, item.product.id, handsetId,
          item.product.trackImei ? 1 : item.line.quantity, item.line.unitPricePaisa, item.lineTotal);
      });

      this.postJournal({
        date: input.date, sourceType: 'purchase', sourceId: purchaseId,
        description: `Purchase ${invoiceNo} from ${supplier.name}`,
        lines: [
          { accountCode: '1200', debitPaisa: total },
          { accountCode: '2000', creditPaisa: total, partyType: 'supplier', partyId: input.supplierId },
        ],
      });

      if (input.paidPaisa > 0) {
        this.sqlite.prepare(
          `INSERT INTO payments(id,direction,party_type,party_id,purchase_id,method,amount_paisa,date,reference,notes,created_at)
           VALUES (?,'out','supplier',?,?,?,?,?,?,?,?)`,
        ).run(randomUUID(), input.supplierId, purchaseId, input.paymentMethod,
          input.paidPaisa, input.date, invoiceNo, 'Paid with purchase', ts);
        this.postJournal({
          date: input.date, sourceType: 'supplier_payment', sourceId: purchaseId,
          description: `Payment to ${supplier.name} for ${invoiceNo}`,
          lines: [
            { accountCode: '2000', debitPaisa: input.paidPaisa, partyType: 'supplier', partyId: input.supplierId },
            { accountCode: this.paymentAccount(input.paymentMethod), creditPaisa: input.paidPaisa },
          ],
        });
      }
      this.audit('purchase_created', 'purchase', purchaseId, `${invoiceNo} · ${supplier.name}`);
    })();

    return this.purchaseDetail(purchaseId);
  }

  paySupplier(input: SupplierPaymentInput): Supplier {
    this.requireAuth();
    const supplier = this.supplierRow(input.supplierId);
    if (input.amountPaisa <= 0) throw new Error('Payment amount must be greater than zero.');
    if (input.amountPaisa > supplier.balancePaisa) {
      throw new Error(`Payment is greater than the supplier balance of ${supplier.balancePaisa} paisa.`);
    }
    let targetPurchase: Purchase | null = null;
    if (input.purchaseId) {
      targetPurchase = this.purchaseRow(input.purchaseId);
      if (targetPurchase.supplierId !== input.supplierId) throw new Error('This purchase belongs to another supplier.');
      if (input.amountPaisa > targetPurchase.balancePaisa) {
        throw new Error('Payment is greater than this purchase invoice balance.');
      }
    }
    const ts = now();
    this.sqlite.transaction(() => {
      this.sqlite.prepare(
        `INSERT INTO payments(id,direction,party_type,party_id,purchase_id,method,amount_paisa,date,reference,notes,created_at)
         VALUES (?,'out','supplier',?,?,?,?,?,?,?,?)`,
      ).run(randomUUID(), input.supplierId, input.purchaseId ?? null, input.method,
        input.amountPaisa, input.date, input.reference.trim(), input.notes.trim(), ts);
      this.postJournal({
        date: input.date, sourceType: 'supplier_payment', sourceId: input.purchaseId ?? input.supplierId,
        description: `Payment to ${supplier.name}${targetPurchase ? ` for ${targetPurchase.invoiceNo}` : ''}`,
        lines: [
          { accountCode: '2000', debitPaisa: input.amountPaisa, partyType: 'supplier', partyId: input.supplierId },
          { accountCode: this.paymentAccount(input.method), creditPaisa: input.amountPaisa },
        ],
      });

      // Allocate to invoice balances: chosen invoice, otherwise oldest unpaid first.
      let remaining = input.amountPaisa;
      const invoices = targetPurchase
        ? [targetPurchase]
        : this.sqlite.prepare(
            `SELECT id FROM purchases WHERE supplier_id=? AND status='posted' AND total_paisa>paid_paisa
             ORDER BY date, created_at`,
          ).all(input.supplierId).map((row) => this.purchaseRow((row as { id: string }).id));
      for (const invoice of invoices) {
        if (remaining <= 0) break;
        const allocation = Math.min(remaining, invoice.balancePaisa);
        this.sqlite.prepare('UPDATE purchases SET paid_paisa=paid_paisa+?, updated_at=? WHERE id=?')
          .run(allocation, ts, invoice.id);
        remaining -= allocation;
      }
      this.audit('supplier_payment', 'supplier', input.supplierId, `${input.method} payment`);
    })();
    return this.supplierRow(input.supplierId);
  }

  private customerRow(id: string): Customer {
    const row = this.sqlite.prepare(
      `SELECT c.id, c.name, c.phone, c.cnic, c.address,
              c.opening_balance_paisa AS openingBalancePaisa,
              c.opening_balance_paisa
                + COALESCE((SELECT SUM(total_paisa) FROM sales WHERE customer_id=c.id AND status='posted'),0)
                - COALESCE((SELECT SUM(amount_paisa) FROM payments WHERE party_type='customer' AND party_id=c.id AND direction='in'),0)
                - COALESCE((SELECT SUM(CASE WHEN kind='sale_return' THEN total_paisa-refund_paisa
                    ELSE total_paisa-exchange_new_price_paisa-refund_paisa END)
                    FROM returns WHERE customer_id=c.id AND kind IN ('sale_return','exchange') AND status='posted'),0)
                AS balancePaisa,
              COALESCE((SELECT SUM(total_paisa) FROM sales WHERE customer_id=c.id AND status='posted'),0) AS totalSalesPaisa,
              COALESCE((SELECT SUM(amount_paisa) FROM payments WHERE party_type='customer' AND party_id=c.id AND direction='in'),0) AS totalPaidPaisa,
              c.notes, c.is_active AS isActive
       FROM customers c WHERE c.id=?`,
    ).get(id) as (Omit<Customer, 'isActive'> & { isActive: number }) | undefined;
    if (!row) throw new Error('Customer not found.');
    return { ...row, isActive: row.isActive === 1 };
  }

  listCustomers(): Customer[] {
    this.requireAuth();
    const ids = this.sqlite.prepare('SELECT id FROM customers ORDER BY is_active DESC, name COLLATE NOCASE')
      .all() as { id: string }[];
    return ids.map((row) => this.customerRow(row.id));
  }

  saveCustomer(input: CustomerInput): Customer {
    this.requireAuth();
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (name.length < 2) throw new Error('Customer name must be at least 2 characters.');
    const phone = input.phone.trim();
    const cnic = input.cnic.trim();
    if (phone) {
      const duplicate = this.sqlite.prepare(
        'SELECT id FROM customers WHERE phone=? AND (? IS NULL OR id<>?)',
      ).get(phone, input.id ?? null, input.id ?? null) as { id: string } | undefined;
      if (duplicate) throw new Error(`A customer with phone ${phone} already exists.`);
    }
    if (cnic) {
      const duplicate = this.sqlite.prepare(
        'SELECT id FROM customers WHERE cnic=? AND (? IS NULL OR id<>?)',
      ).get(cnic, input.id ?? null, input.id ?? null) as { id: string } | undefined;
      if (duplicate) throw new Error('A customer with this CNIC already exists.');
    }
    const ts = now();

    if (input.id) {
      const existing = this.customerRow(input.id);
      const openingDifference = input.openingBalancePaisa - existing.openingBalancePaisa;
      if (openingDifference !== 0 && (existing.totalSalesPaisa > 0 || existing.totalPaidPaisa > 0)) {
        throw new Error('Opening balance is locked after sales or payments exist for this customer.');
      }
      this.sqlite.transaction(() => {
        this.sqlite.prepare(
          `UPDATE customers SET name=?, phone=?, cnic=?, address=?, opening_balance_paisa=?, notes=?, updated_at=?
           WHERE id=?`,
        ).run(name, phone, cnic, input.address.trim(), input.openingBalancePaisa, input.notes.trim(), ts, input.id);
        if (openingDifference !== 0) {
          const value = Math.abs(openingDifference);
          this.postJournal({
            date: today(), sourceType: 'customer_opening_correction', sourceId: input.id,
            description: `Customer opening balance correction: ${name}`,
            lines: openingDifference > 0
              ? [
                  { accountCode: '1100', debitPaisa: value, partyType: 'customer', partyId: input.id },
                  { accountCode: '3000', creditPaisa: value },
                ]
              : [
                  { accountCode: '3000', debitPaisa: value },
                  { accountCode: '1100', creditPaisa: value, partyType: 'customer', partyId: input.id },
                ],
          });
        }
        this.audit('customer_updated', 'customer', input.id!, name);
      })();
      return this.customerRow(input.id);
    }

    const id = randomUUID();
    this.sqlite.transaction(() => {
      this.sqlite.prepare(
        `INSERT INTO customers(id,name,phone,cnic,address,opening_balance_paisa,notes,is_active,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,1,?,?)`,
      ).run(id, name, phone, cnic, input.address.trim(), input.openingBalancePaisa, input.notes.trim(), ts, ts);
      if (input.openingBalancePaisa > 0) {
        this.postJournal({
          date: today(), sourceType: 'customer_opening_balance', sourceId: id,
          description: `Customer opening balance: ${name}`,
          lines: [
            { accountCode: '1100', debitPaisa: input.openingBalancePaisa, partyType: 'customer', partyId: id },
            { accountCode: '3000', creditPaisa: input.openingBalancePaisa },
          ],
        });
      }
      this.audit('customer_created', 'customer', id, name);
    })();
    return this.customerRow(id);
  }

  setCustomerActive(id: string, isActive: boolean): Customer {
    this.requireAuth();
    const result = this.sqlite.prepare('UPDATE customers SET is_active=?, updated_at=? WHERE id=?')
      .run(isActive ? 1 : 0, now(), id);
    if (result.changes === 0) throw new Error('Customer not found.');
    this.audit(isActive ? 'customer_activated' : 'customer_deactivated', 'customer', id, '');
    return this.customerRow(id);
  }

  private saleRow(id: string): Sale {
    const row = this.sqlite.prepare(
      `SELECT s.id, s.invoice_no AS invoiceNo, s.customer_id AS customerId,
              COALESCE(c.name,'Walk-in Customer') AS customerName, COALESCE(c.phone,'') AS customerPhone,
              s.date, s.subtotal_paisa AS subtotalPaisa, s.discount_paisa AS discountPaisa,
              s.tax_paisa AS taxPaisa, s.total_paisa AS totalPaisa, s.cost_paisa AS costPaisa,
              (s.subtotal_paisa-s.discount_paisa)-s.cost_paisa
                - COALESCE((SELECT SUM(ri.quantity*(ri.unit_value_paisa-ri.unit_cost_paisa))
                    FROM return_items ri JOIN returns r ON r.id=ri.return_id
                    WHERE r.sale_id=s.id AND r.kind='sale_return' AND r.status='posted'),0)
                - COALESCE((SELECT SUM((r.total_paisa-ri.unit_cost_paisa)
                    - (r.exchange_new_price_paisa-(h.purchase_price_paisa+h.additional_cost_paisa)))
                    FROM returns r
                    JOIN return_items ri ON ri.return_id=r.id
                    JOIN handsets h ON h.id=r.exchange_handset_id
                    WHERE r.sale_id=s.id AND r.kind='exchange' AND r.status='posted'),0)
                AS grossProfitPaisa,
              s.paid_paisa AS paidPaisa,
              s.total_paisa-s.paid_paisa
                - COALESCE((SELECT SUM(CASE WHEN kind='sale_return' THEN total_paisa-refund_paisa
                    ELSE total_paisa-exchange_new_price_paisa-refund_paisa END)
                    FROM returns WHERE sale_id=s.id AND kind IN ('sale_return','exchange') AND status='posted'),0)
                AS balancePaisa,
              s.status, s.notes,
              (SELECT COUNT(*) FROM sale_items WHERE sale_id=s.id) AS itemCount,
              (SELECT COUNT(*) FROM sale_items WHERE sale_id=s.id AND handset_id IS NOT NULL) AS handsetCount
       FROM sales s LEFT JOIN customers c ON c.id=s.customer_id WHERE s.id=?`,
    ).get(id) as Sale | undefined;
    if (!row) throw new Error('Sale not found.');
    return row;
  }

  listSales(): Sale[] {
    this.requireAuth();
    const ids = this.sqlite.prepare(
      "SELECT id FROM sales WHERE status='posted' ORDER BY date DESC, created_at DESC",
    ).all() as { id: string }[];
    return ids.map((row) => this.saleRow(row.id));
  }

  saleOverview(): SaleOverview {
    this.requireAuth();
    const customers = this.listCustomers();
    const sales = this.listSales();
    return {
      customers,
      sales,
      handsets: this.listHandsets().filter((handset) => handset.status === 'in_stock' || handset.status === 'reserved'),
      products: this.listProducts().filter((product) => product.isActive && !product.trackImei),
      totals: {
        saleCount: sales.length,
        totalSalesPaisa: sales.reduce((sum, sale) => sum + sale.totalPaisa, 0),
        totalProfitPaisa: sales.reduce((sum, sale) => sum + sale.grossProfitPaisa, 0),
        totalReceivablePaisa: customers.reduce((sum, customer) => sum + Math.max(0, customer.balancePaisa), 0),
        customerCount: customers.filter((customer) => customer.isActive).length,
      },
    };
  }

  saleDetail(id: string): SaleDetail {
    this.requireAuth();
    const sale = this.saleRow(id);
    const items = this.sqlite.prepare(
      `SELECT si.id, si.product_id AS productId, TRIM(p.name || ' ' || p.model) AS productName,
              si.handset_id AS handsetId, COALESCE(h.imei1,'') AS imei1,
              COALESCE(h.imei2,'') AS imei2, COALESCE(h.serial_number,'') AS serialNumber,
              si.quantity, si.unit_price_paisa AS unitPricePaisa,
              si.unit_cost_paisa AS unitCostPaisa, si.line_total_paisa AS lineTotalPaisa,
              si.line_total_paisa-(si.quantity*si.unit_cost_paisa) AS lineProfitPaisa
       FROM sale_items si
       JOIN products p ON p.id=si.product_id
       LEFT JOIN handsets h ON h.id=si.handset_id
       WHERE si.sale_id=? ORDER BY si.rowid`,
    ).all(id) as SaleDetail['items'];
    return { sale, items, shop: this.state().shop };
  }

  customerDetail(id: string): CustomerDetail {
    this.requireAuth();
    const customer = this.customerRow(id);
    const created = this.sqlite.prepare('SELECT created_at AS createdAt FROM customers WHERE id=?')
      .get(id) as { createdAt: string };
    type RawEntry = {
      id: string; date: string; kind: 'opening' | 'sale' | 'payment';
      reference: string; description: string; debitPaisa: number; creditPaisa: number; sortKey: string;
    };
    const raw: RawEntry[] = [];
    if (customer.openingBalancePaisa > 0) {
      raw.push({
        id: `opening-${id}`, date: created.createdAt.slice(0, 10), kind: 'opening',
        reference: 'Opening', description: 'Opening balance receivable',
        debitPaisa: customer.openingBalancePaisa, creditPaisa: 0, sortKey: created.createdAt,
      });
    }
    const sales = this.sqlite.prepare(
      `SELECT id, invoice_no AS invoiceNo, date, total_paisa AS totalPaisa, created_at AS createdAt
       FROM sales WHERE customer_id=? AND status='posted' ORDER BY date, created_at`,
    ).all(id) as { id: string; invoiceNo: string; date: string; totalPaisa: number; createdAt: string }[];
    for (const sale of sales) {
      raw.push({
        id: `sale-${sale.id}`, date: sale.date, kind: 'sale', reference: sale.invoiceNo,
        description: 'Sale invoice', debitPaisa: sale.totalPaisa, creditPaisa: 0,
        sortKey: `${sale.date} ${sale.createdAt}`,
      });
    }
    const payments = this.sqlite.prepare(
      `SELECT pay.id, pay.date, pay.method, pay.amount_paisa AS amountPaisa,
              pay.reference, pay.notes, pay.created_at AS createdAt, s.invoice_no AS invoiceNo
       FROM payments pay LEFT JOIN sales s ON s.id=pay.sale_id
       WHERE pay.party_type='customer' AND pay.party_id=? AND pay.direction='in'
       ORDER BY pay.date, pay.created_at`,
    ).all(id) as { id: string; date: string; method: string; amountPaisa: number; reference: string; notes: string; createdAt: string; invoiceNo: string | null }[];
    for (const payment of payments) {
      raw.push({
        id: `payment-${payment.id}`, date: payment.date, kind: 'payment',
        reference: payment.invoiceNo || payment.reference || 'Receipt',
        description: `Received by ${payment.method}${payment.notes ? ` — ${payment.notes}` : ''}`,
        debitPaisa: 0, creditPaisa: payment.amountPaisa, sortKey: `${payment.date} ${payment.createdAt}`,
      });
    }
    raw.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    let balance = 0;
    const ledger = raw.map((entry) => {
      balance += entry.debitPaisa - entry.creditPaisa;
      const { sortKey: _sortKey, ...rest } = entry;
      return { ...rest, balancePaisa: balance };
    }).reverse();
    return {
      customer,
      ledger,
      sales: this.listSales().filter((sale) => sale.customerId === id),
    };
  }

  createSale(input: SaleInput): SaleDetail {
    this.requireAuth();
    if (input.lines.length === 0) throw new Error('Add at least one item to the sale.');
    const customer = input.customerId ? this.customerRow(input.customerId) : null;
    if (customer && !customer.isActive) throw new Error('This customer is inactive. Reactivate the customer before selling on account.');

    const seenHandsets = new Set<string>();
    const accessoryQuantities = new Map<string, number>();
    const prepared = input.lines.map((line) => {
      const product = this.productRow(line.productId);
      if (!product.isActive) throw new Error(`Product "${product.name}" is inactive.`);
      if (line.unitPricePaisa <= 0) throw new Error(`Enter a selling price for ${product.name}.`);
      if (product.trackImei) {
        if (!line.handsetId) throw new Error(`Choose the exact IMEI handset for ${product.name}.`);
        if (seenHandsets.has(line.handsetId)) throw new Error('The same handset appears more than once in this sale.');
        seenHandsets.add(line.handsetId);
        const handset = this.handsetRow(line.handsetId);
        if (handset.productId !== product.id) throw new Error('Selected handset does not belong to this product.');
        if (handset.status !== 'in_stock' && handset.status !== 'reserved') {
          throw new Error(`IMEI ${handset.imei1} is ${handset.status.replaceAll('_', ' ')} and cannot be sold.`);
        }
        return {
          line, product, handset, quantity: 1,
          unitCostPaisa: handset.totalCostPaisa, lineTotal: line.unitPricePaisa,
        };
      }
      if (line.quantity <= 0) throw new Error(`Enter a quantity for ${product.name}.`);
      accessoryQuantities.set(product.id, (accessoryQuantities.get(product.id) ?? 0) + line.quantity);
      const unitCostPaisa = product.avgCostPaisa > 0 ? product.avgCostPaisa : product.defaultPurchasePaisa;
      return {
        line, product, handset: null, quantity: line.quantity,
        unitCostPaisa, lineTotal: line.quantity * line.unitPricePaisa,
      };
    });
    for (const [productId, quantity] of accessoryQuantities) {
      const product = this.productRow(productId);
      if (quantity > product.quantityOnHand) {
        throw new Error(`Only ${product.quantityOnHand} unit(s) of ${product.name} are in stock.`);
      }
    }

    const subtotal = prepared.reduce((sum, item) => sum + item.lineTotal, 0);
    const revenue = subtotal - input.discountPaisa;
    const total = revenue + input.taxPaisa;
    if (revenue < 0) throw new Error('Discount cannot be greater than the sale subtotal.');
    if (total <= 0) throw new Error('Sale total must be greater than zero.');
    if (input.paidPaisa < 0 || input.paidPaisa > total) {
      throw new Error('Paid amount cannot be greater than the sale total.');
    }
    if (!customer && input.paidPaisa < total) {
      throw new Error('Choose a customer for a credit/partial-payment sale, or collect the full amount from a walk-in customer.');
    }
    const cost = prepared.reduce((sum, item) => sum + item.quantity * item.unitCostPaisa, 0);
    const saleId = randomUUID();
    const ts = now();

    this.sqlite.transaction(() => {
      const invoiceNo = `INV-${String(this.nextNumber('INV')).padStart(6, '0')}`;
      this.sqlite.prepare(
        `INSERT INTO sales(id,invoice_no,customer_id,date,subtotal_paisa,discount_paisa,tax_paisa,
           total_paisa,cost_paisa,paid_paisa,status,notes,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,'posted',?,?,?)`,
      ).run(saleId, invoiceNo, input.customerId, input.date, subtotal, input.discountPaisa,
        input.taxPaisa, total, cost, input.paidPaisa, input.notes.trim(), ts, ts);

      for (const item of prepared) {
        if (item.handset) {
          const result = this.sqlite.prepare(
            `UPDATE handsets SET status='sold', sale_id=?, selling_price_paisa=?, updated_at=?
             WHERE id=? AND status IN ('in_stock','reserved')`,
          ).run(saleId, item.line.unitPricePaisa, ts, item.handset.id);
          if (result.changes === 0) throw new Error(`IMEI ${item.handset.imei1} is no longer available.`);
          this.sqlite.prepare(
            `INSERT INTO stock_movements(id,product_id,handset_id,kind,quantity_delta,reference_type,reference_id,created_at)
             VALUES (?,?,?,'sale',-1,'sale',?,?)`,
          ).run(randomUUID(), item.product.id, item.handset.id, saleId, ts);
          this.audit('handset_sold', 'handset', item.handset.id, `IMEI ${item.handset.imei1} · sold on ${invoiceNo}`);
        } else {
          const result = this.sqlite.prepare(
            'UPDATE products SET quantity_on_hand=quantity_on_hand-?, updated_at=? WHERE id=? AND quantity_on_hand>=?',
          ).run(item.quantity, ts, item.product.id, item.quantity);
          if (result.changes === 0) throw new Error(`Not enough stock for ${item.product.name}.`);
          this.sqlite.prepare(
            `INSERT INTO stock_movements(id,product_id,kind,quantity_delta,reference_type,reference_id,created_at)
             VALUES (?,?, 'sale', ?, 'sale', ?, ?)`,
          ).run(randomUUID(), item.product.id, -item.quantity, saleId, ts);
        }
        this.sqlite.prepare(
          `INSERT INTO sale_items(id,sale_id,product_id,handset_id,quantity,unit_price_paisa,unit_cost_paisa,line_total_paisa)
           VALUES (?,?,?,?,?,?,?,?)`,
        ).run(randomUUID(), saleId, item.product.id, item.handset?.id ?? null, item.quantity,
          item.line.unitPricePaisa, item.unitCostPaisa, item.lineTotal);
      }

      const balance = total - input.paidPaisa;
      this.postJournal({
        date: input.date, sourceType: 'sale', sourceId: saleId,
        description: `Sale ${invoiceNo} to ${customer?.name ?? 'Walk-in Customer'}`,
        lines: [
          ...(input.paidPaisa > 0
            ? [{ accountCode: this.paymentAccount(input.paymentMethod), debitPaisa: input.paidPaisa }]
            : []),
          ...(balance > 0 && customer
            ? [{ accountCode: '1100', debitPaisa: balance, partyType: 'customer', partyId: customer.id }]
            : []),
          ...(revenue > 0 ? [{ accountCode: '4000', creditPaisa: revenue }] : []),
          ...(input.taxPaisa > 0 ? [{ accountCode: '2100', creditPaisa: input.taxPaisa }] : []),
        ],
      });
      if (cost > 0) {
        this.postJournal({
          date: input.date, sourceType: 'sale_cost', sourceId: saleId,
          description: `Cost of sale ${invoiceNo}`,
          lines: [
            { accountCode: '5000', debitPaisa: cost },
            { accountCode: '1200', creditPaisa: cost },
          ],
        });
      }
      if (input.paidPaisa > 0) {
        this.sqlite.prepare(
          `INSERT INTO payments(id,direction,party_type,party_id,sale_id,method,amount_paisa,date,reference,notes,created_at)
           VALUES (?,'in','customer',?,?,?,?,?,?,?,?)`,
        ).run(randomUUID(), input.customerId, saleId, input.paymentMethod,
          input.paidPaisa, input.date, invoiceNo, 'Received with sale', ts);
      }
      this.audit('sale_created', 'sale', saleId, `${invoiceNo} · ${customer?.name ?? 'Walk-in Customer'}`);
    })();

    return this.saleDetail(saleId);
  }

  receiveCustomerPayment(input: CustomerPaymentInput): Customer {
    this.requireAuth();
    const customer = this.customerRow(input.customerId);
    if (input.amountPaisa <= 0) throw new Error('Receipt amount must be greater than zero.');
    if (input.amountPaisa > customer.balancePaisa) {
      throw new Error('Receipt is greater than the customer balance.');
    }
    let targetSale: Sale | null = null;
    if (input.saleId) {
      targetSale = this.saleRow(input.saleId);
      if (targetSale.customerId !== input.customerId) throw new Error('This sale belongs to another customer.');
      if (input.amountPaisa > targetSale.balancePaisa) {
        throw new Error('Receipt is greater than this sale invoice balance.');
      }
    }
    const ts = now();
    this.sqlite.transaction(() => {
      this.sqlite.prepare(
        `INSERT INTO payments(id,direction,party_type,party_id,sale_id,method,amount_paisa,date,reference,notes,created_at)
         VALUES (?,'in','customer',?,?,?,?,?,?,?,?)`,
      ).run(randomUUID(), input.customerId, input.saleId ?? null, input.method,
        input.amountPaisa, input.date, input.reference.trim(), input.notes.trim(), ts);
      this.postJournal({
        date: input.date, sourceType: 'customer_payment', sourceId: input.saleId ?? input.customerId,
        description: `Receipt from ${customer.name}${targetSale ? ` for ${targetSale.invoiceNo}` : ''}`,
        lines: [
          { accountCode: this.paymentAccount(input.method), debitPaisa: input.amountPaisa },
          { accountCode: '1100', creditPaisa: input.amountPaisa, partyType: 'customer', partyId: input.customerId },
        ],
      });
      let remaining = input.amountPaisa;
      const invoices = targetSale
        ? [targetSale]
        : this.sqlite.prepare(
            `SELECT id FROM sales WHERE customer_id=? AND status='posted' AND total_paisa>paid_paisa
             ORDER BY date, created_at`,
          ).all(input.customerId).map((row) => this.saleRow((row as { id: string }).id));
      for (const invoice of invoices) {
        if (remaining <= 0) break;
        const allocation = Math.min(remaining, invoice.balancePaisa);
        this.sqlite.prepare('UPDATE sales SET paid_paisa=paid_paisa+?, updated_at=? WHERE id=?')
          .run(allocation, ts, invoice.id);
        remaining -= allocation;
      }
      this.audit('customer_payment', 'customer', input.customerId, `${input.method} receipt`);
    })();
    return this.customerRow(input.customerId);
  }

  private moneyAccounts(): MoneyAccount[] {
    const definitions: { method: PaymentMethod; code: string; name: string }[] = [
      { method: 'cash', code: '1000', name: 'Cash in Hand' },
      { method: 'bank', code: '1010', name: 'Bank Account' },
      { method: 'easypaisa', code: '1020', name: 'Easypaisa' },
      { method: 'jazzcash', code: '1030', name: 'JazzCash' },
    ];
    return definitions.map((definition) => {
      const row = this.sqlite.prepare(
        `SELECT COALESCE(SUM(jl.debit_paisa),0) AS totalInPaisa,
                COALESCE(SUM(jl.credit_paisa),0) AS totalOutPaisa,
                COALESCE(SUM(jl.debit_paisa-jl.credit_paisa),0) AS balancePaisa
         FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id WHERE a.code=?`,
      ).get(definition.code) as { totalInPaisa: number; totalOutPaisa: number; balancePaisa: number };
      return { ...definition, ...row };
    });
  }

  paymentOverview(): PaymentOverview {
    this.requireAuth();
    const accounts = this.moneyAccounts();
    const payments = this.sqlite.prepare(
      `SELECT pay.id, pay.direction, pay.party_type AS partyType, pay.party_id AS partyId,
              CASE
                WHEN pay.party_type='customer' THEN COALESCE(c.name,'Walk-in Customer')
                WHEN pay.party_type='supplier' THEN COALESCE(s.name,'Supplier')
                WHEN pay.party_type='owner' THEN 'Owner Capital'
                WHEN pay.party_type='transfer' THEN 'Internal Transfer'
                ELSE pay.party_type
              END AS partyName,
              pay.sale_id AS saleId, pay.purchase_id AS purchaseId,
              COALESCE(sale.invoice_no, pur.invoice_no, '') AS invoiceNo,
              pay.method, pay.amount_paisa AS amountPaisa, pay.date,
              pay.reference, pay.notes, pay.created_at AS createdAt
       FROM payments pay
       LEFT JOIN customers c ON c.id=pay.party_id AND pay.party_type='customer'
       LEFT JOIN suppliers s ON s.id=pay.party_id AND pay.party_type='supplier'
       LEFT JOIN sales sale ON sale.id=pay.sale_id
       LEFT JOIN purchases pur ON pur.id=pay.purchase_id
       ORDER BY pay.date DESC, pay.created_at DESC`,
    ).all() as PaymentRecord[];
    const customers = this.listCustomers();
    const suppliers = this.listSuppliers();
    return {
      accounts,
      payments,
      customers,
      suppliers,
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

  accountLedger(method: PaymentMethod): AccountLedgerEntry[] {
    this.requireAuth();
    const code = this.paymentAccount(method);
    const rows = this.sqlite.prepare(
      `SELECT jl.id, je.date, je.voucher_no AS voucherNo, je.source_type AS sourceType,
              je.description, jl.debit_paisa AS debitPaisa, jl.credit_paisa AS creditPaisa
       FROM journal_lines jl
       JOIN journal_entries je ON je.id=jl.entry_id
       JOIN accounts a ON a.id=jl.account_id
       WHERE a.code=? AND je.status='posted'
       ORDER BY je.date, je.created_at, jl.rowid`,
    ).all(code) as Omit<AccountLedgerEntry, 'balancePaisa'>[];
    let balance = 0;
    return rows.map((row) => {
      balance += row.debitPaisa - row.creditPaisa;
      return { ...row, balancePaisa: balance };
    }).reverse();
  }

  private moneyBalance(method: PaymentMethod): number {
    return this.moneyAccounts().find((account) => account.method === method)?.balancePaisa ?? 0;
  }

  transferMoney(input: MoneyTransferInput): PaymentOverview {
    this.requireAuth();
    if (input.fromMethod === input.toMethod) throw new Error('Choose two different accounts for the transfer.');
    if (input.amountPaisa <= 0) throw new Error('Transfer amount must be greater than zero.');
    const balance = this.moneyBalance(input.fromMethod);
    if (input.amountPaisa > balance) {
      throw new Error(`Only ${formatMoneyForError(balance)} is available in the selected account.`);
    }
    const ts = now();
    const transferId = randomUUID();
    this.sqlite.transaction(() => {
      this.postJournal({
        date: input.date, sourceType: 'money_transfer', sourceId: transferId,
        description: `Transfer from ${input.fromMethod} to ${input.toMethod}${input.notes.trim() ? ` — ${input.notes.trim()}` : ''}`,
        lines: [
          { accountCode: this.paymentAccount(input.toMethod), debitPaisa: input.amountPaisa },
          { accountCode: this.paymentAccount(input.fromMethod), creditPaisa: input.amountPaisa },
        ],
      });
      const insert = this.sqlite.prepare(
        `INSERT INTO payments(id,direction,party_type,party_id,method,amount_paisa,date,reference,notes,created_at)
         VALUES (? ,?,'transfer',NULL,?,?,?,?,?,?)`,
      );
      insert.run(randomUUID(), 'out', input.fromMethod, input.amountPaisa, input.date,
        input.reference.trim(), `Transfer to ${input.toMethod}`, ts);
      insert.run(randomUUID(), 'in', input.toMethod, input.amountPaisa, input.date,
        input.reference.trim(), `Transfer from ${input.fromMethod}`, ts);
      this.audit('money_transfer', 'payment', transferId, `${input.fromMethod} to ${input.toMethod}`);
    })();
    return this.paymentOverview();
  }

  recordOwnerCapital(input: OwnerCapitalInput): PaymentOverview {
    this.requireAuth();
    if (input.amountPaisa <= 0) throw new Error('Amount must be greater than zero.');
    if (input.kind === 'withdrawal') {
      const balance = this.moneyBalance(input.method);
      if (input.amountPaisa > balance) {
        throw new Error(`Only ${formatMoneyForError(balance)} is available in the selected account.`);
      }
    }
    const ts = now();
    const recordId = randomUUID();
    this.sqlite.transaction(() => {
      this.postJournal({
        date: input.date,
        sourceType: input.kind === 'deposit' ? 'owner_capital_deposit' : 'owner_capital_withdrawal',
        sourceId: recordId,
        description: input.kind === 'deposit'
          ? `Owner capital deposit by ${input.method}`
          : `Owner capital withdrawal by ${input.method}`,
        lines: input.kind === 'deposit'
          ? [
              { accountCode: this.paymentAccount(input.method), debitPaisa: input.amountPaisa },
              { accountCode: '3000', creditPaisa: input.amountPaisa },
            ]
          : [
              { accountCode: '3000', debitPaisa: input.amountPaisa },
              { accountCode: this.paymentAccount(input.method), creditPaisa: input.amountPaisa },
            ],
      });
      this.sqlite.prepare(
        `INSERT INTO payments(id,direction,party_type,party_id,method,amount_paisa,date,reference,notes,created_at)
         VALUES (? ,?,'owner',NULL,?,?,?,?,?,?)`,
      ).run(recordId, input.kind === 'deposit' ? 'in' : 'out', input.method,
        input.amountPaisa, input.date, input.reference.trim(),
        input.notes.trim() || (input.kind === 'deposit' ? 'Owner capital deposit' : 'Owner capital withdrawal'), ts);
      this.audit(`owner_capital_${input.kind}`, 'payment', recordId, input.method);
    })();
    return this.paymentOverview();
  }

  private chartAccounts(toDate: string): ChartAccount[] {
    const rows = this.sqlite.prepare(
      `SELECT a.id, a.code, a.name, a.type, a.is_system AS isSystem, a.is_active AS isActive,
              COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.debit_paisa ELSE 0 END),0) AS debitPaisa,
              COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.credit_paisa ELSE 0 END),0) AS creditPaisa
       FROM accounts a
       LEFT JOIN journal_lines jl ON jl.account_id=a.id
       LEFT JOIN journal_entries je ON je.id=jl.entry_id AND je.status='posted' AND je.date<=?
       GROUP BY a.id ORDER BY a.code`,
    ).all(toDate) as (Omit<ChartAccount, 'isSystem' | 'isActive' | 'balancePaisa'> & { isSystem: number; isActive: number })[];
    return rows.map((row) => ({
      ...row,
      isSystem: row.isSystem === 1,
      isActive: row.isActive === 1,
      balancePaisa: row.debitPaisa - row.creditPaisa,
    }));
  }

  private journalSummary(id: string): JournalEntrySummary {
    const row = this.sqlite.prepare(
      `SELECT je.id, je.voucher_no AS voucherNo, je.date, je.source_type AS sourceType,
              je.source_id AS sourceId, je.description, je.status,
              je.reversal_of_id AS reversalOfId,
              (SELECT id FROM journal_entries WHERE reversal_of_id=je.id LIMIT 1) AS reversedById,
              COALESCE(SUM(jl.debit_paisa),0) AS totalDebitPaisa,
              COALESCE(SUM(jl.credit_paisa),0) AS totalCreditPaisa,
              COUNT(jl.id) AS lineCount, je.created_at AS createdAt
       FROM journal_entries je LEFT JOIN journal_lines jl ON jl.entry_id=je.id
       WHERE je.id=? GROUP BY je.id`,
    ).get(id) as JournalEntrySummary | undefined;
    if (!row) throw new Error('Journal entry not found.');
    return row;
  }

  accountingOverview(fromDate = '0000-01-01', toDate = '9999-12-31'): AccountingOverview {
    this.requireAuth();
    const accounts = this.chartAccounts(toDate);
    const journalIds = this.sqlite.prepare(
      `SELECT id FROM journal_entries WHERE status='posted' AND date BETWEEN ? AND ?
       ORDER BY date DESC, created_at DESC LIMIT 500`,
    ).all(fromDate, toDate) as { id: string }[];
    const journals = journalIds.map((row) => this.journalSummary(row.id));

    const trialLines = accounts
      .filter((account) => account.balancePaisa !== 0)
      .map((account) => ({
        code: account.code,
        name: account.name,
        amountPaisa: Math.abs(account.balancePaisa),
        debitPaisa: account.balancePaisa > 0 ? account.balancePaisa : 0,
        creditPaisa: account.balancePaisa < 0 ? -account.balancePaisa : 0,
      }));
    const totalDebitPaisa = trialLines.reduce((sum, line) => sum + line.debitPaisa, 0);
    const totalCreditPaisa = trialLines.reduce((sum, line) => sum + line.creditPaisa, 0);

    const periodRows = this.sqlite.prepare(
      `SELECT a.code, a.name, a.type,
              COALESCE(SUM(jl.debit_paisa-jl.credit_paisa),0) AS balancePaisa
       FROM accounts a
       JOIN journal_lines jl ON jl.account_id=a.id
       JOIN journal_entries je ON je.id=jl.entry_id
       WHERE je.status='posted' AND je.date BETWEEN ? AND ? AND a.type IN ('income','expense')
       GROUP BY a.id ORDER BY a.code`,
    ).all(fromDate, toDate) as { code: string; name: string; type: AccountType; balancePaisa: number }[];
    const income = periodRows.filter((row) => row.type === 'income' && row.balancePaisa !== 0)
      .map((row) => ({ code: row.code, name: row.name, amountPaisa: -row.balancePaisa }));
    const expenses = periodRows.filter((row) => row.type === 'expense' && row.balancePaisa !== 0)
      .map((row) => ({ code: row.code, name: row.name, amountPaisa: row.balancePaisa }));
    const totalIncomePaisa = income.reduce((sum, line) => sum + line.amountPaisa, 0);
    const totalExpensesPaisa = expenses.reduce((sum, line) => sum + line.amountPaisa, 0);

    const statementLines = (type: AccountType, sign: 1 | -1): StatementLine[] => accounts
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
      fromDate,
      toDate,
      accounts,
      journals,
      trialBalance: {
        lines: trialLines,
        totalDebitPaisa,
        totalCreditPaisa,
        differencePaisa: totalDebitPaisa - totalCreditPaisa,
      },
      profitAndLoss: {
        income,
        expenses,
        totalIncomePaisa,
        totalExpensesPaisa,
        netProfitPaisa: totalIncomePaisa - totalExpensesPaisa,
      },
      balanceSheet: {
        assets,
        liabilities,
        equity,
        totalAssetsPaisa,
        totalLiabilitiesPaisa,
        totalEquityPaisa,
        retainedEarningsPaisa,
        totalLiabilitiesAndEquityPaisa,
        differencePaisa: totalAssetsPaisa - totalLiabilitiesAndEquityPaisa,
      },
    };
  }

  saveAccount(input: AccountInput): ChartAccount {
    this.requireAuth();
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (!/^[A-Z0-9-]{3,12}$/.test(code)) throw new Error('Account code must be 3–12 letters, numbers or hyphens.');
    if (name.length < 2) throw new Error('Account name must be at least 2 characters.');
    const existing = this.sqlite.prepare('SELECT id FROM accounts WHERE code=?').get(code);
    if (existing) throw new Error(`Account code ${code} already exists.`);
    const id = randomUUID();
    this.sqlite.prepare(
      'INSERT INTO accounts(id,code,name,type,is_system,is_active) VALUES (?,?,?,?,0,1)',
    ).run(id, code, name, input.type);
    this.audit('account_created', 'account', id, `${code} ${name}`);
    return this.chartAccounts('9999-12-31').find((account) => account.id === id)!;
  }

  journalDetail(id: string): JournalEntryDetail {
    this.requireAuth();
    const entry = this.journalSummary(id);
    const lines = this.sqlite.prepare(
      `SELECT jl.id, jl.account_id AS accountId, a.code AS accountCode, a.name AS accountName,
              a.type AS accountType, jl.debit_paisa AS debitPaisa,
              jl.credit_paisa AS creditPaisa, jl.memo
       FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id
       WHERE jl.entry_id=? ORDER BY jl.rowid`,
    ).all(id) as JournalLine[];
    return { entry, lines };
  }

  createManualJournal(input: ManualJournalInput): JournalEntryDetail {
    this.requireAuth();
    if (input.description.trim().length < 3) throw new Error('Enter a journal description.');
    if (input.lines.length < 2) throw new Error('A journal entry needs at least two lines.');
    for (const line of input.lines) {
      const account = this.sqlite.prepare('SELECT is_active AS isActive FROM accounts WHERE code=?')
        .get(line.accountCode) as { isActive: number } | undefined;
      if (!account) throw new Error(`Account ${line.accountCode} does not exist.`);
      if (account.isActive !== 1) throw new Error(`Account ${line.accountCode} is inactive.`);
      if (line.debitPaisa < 0 || line.creditPaisa < 0) throw new Error('Journal amounts cannot be negative.');
      if ((line.debitPaisa > 0) === (line.creditPaisa > 0)) {
        throw new Error('Each journal line must have either a debit or a credit amount.');
      }
    }
    const debit = input.lines.reduce((sum, line) => sum + line.debitPaisa, 0);
    const credit = input.lines.reduce((sum, line) => sum + line.creditPaisa, 0);
    if (debit !== credit) {
      throw new Error(`Journal does not balance: debit ${formatMoneyForError(debit)}, credit ${formatMoneyForError(credit)}.`);
    }
    let entryId = '';
    this.sqlite.transaction(() => {
      entryId = this.postJournal({
        date: input.date,
        sourceType: 'manual_journal',
        description: input.description.trim(),
        lines: input.lines.map((line) => ({
          accountCode: line.accountCode,
          debitPaisa: line.debitPaisa || undefined,
          creditPaisa: line.creditPaisa || undefined,
          memo: line.memo.trim(),
        })),
      });
      this.audit('manual_journal_created', 'journal', entryId, input.description.trim());
    })();
    return this.journalDetail(entryId);
  }

  reverseJournal(id: string, date: string, reason: string): JournalEntryDetail {
    this.requireAuth();
    const original = this.journalDetail(id);
    if (original.entry.sourceType !== 'manual_journal') {
      throw new Error('Only manual journal entries can be reversed here. Operational entries are corrected through their own module so stock and party balances stay reconciled.');
    }
    if (original.entry.reversedById) throw new Error('This journal entry has already been reversed.');
    if (reason.trim().length < 3) throw new Error('Enter a reason for the reversal.');
    let reversalId = '';
    this.sqlite.transaction(() => {
      reversalId = this.postJournal({
        date,
        sourceType: 'manual_journal',
        sourceId: id,
        description: `Reversal of ${original.entry.voucherNo}: ${reason.trim()}`,
        lines: original.lines.map((line) => ({
          accountCode: line.accountCode,
          debitPaisa: line.creditPaisa || undefined,
          creditPaisa: line.debitPaisa || undefined,
          memo: `Reversal of ${original.entry.voucherNo}`,
        })),
      });
      this.sqlite.prepare('UPDATE journal_entries SET reversal_of_id=? WHERE id=?').run(id, reversalId);
      this.audit('journal_reversed', 'journal', reversalId, `${original.entry.voucherNo}: ${reason.trim()}`);
    })();
    return this.journalDetail(reversalId);
  }

  expenseOverview(): ExpenseOverview {
    this.requireAuth();
    const categories = this.sqlite.prepare(
      `SELECT c.id, c.name, a.code AS accountCode, c.is_active AS isActive,
              COALESCE(SUM(CASE WHEN e.status='posted' THEN e.amount_paisa ELSE 0 END),0) AS totalPaisa
       FROM expense_categories c
       LEFT JOIN accounts a ON a.id=c.account_id
       LEFT JOIN expenses e ON e.category_id=c.id
       GROUP BY c.id ORDER BY c.is_active DESC, c.name COLLATE NOCASE`,
    ).all() as (Omit<ExpenseCategory, 'isActive'> & { isActive: number })[];
    const expenses = this.sqlite.prepare(
      `SELECT e.id, e.category_id AS categoryId, c.name AS categoryName, e.date,
              e.amount_paisa AS amountPaisa, e.method, e.description, e.status,
              e.created_at AS createdAt
       FROM expenses e JOIN expense_categories c ON c.id=e.category_id
       ORDER BY e.date DESC, e.created_at DESC`,
    ).all() as Expense[];
    const posted = expenses.filter((expense) => expense.status === 'posted');
    const currentMonth = today().slice(0, 7);
    return {
      categories: categories.map((category) => ({ ...category, isActive: category.isActive === 1 })),
      expenses,
      totals: {
        totalPaisa: posted.reduce((sum, expense) => sum + expense.amountPaisa, 0),
        thisMonthPaisa: posted.filter((expense) => expense.date.startsWith(currentMonth))
          .reduce((sum, expense) => sum + expense.amountPaisa, 0),
        todayPaisa: posted.filter((expense) => expense.date === today())
          .reduce((sum, expense) => sum + expense.amountPaisa, 0),
        count: posted.length,
      },
    };
  }

  saveExpenseCategory(nameInput: string): ExpenseCategory {
    this.requireAuth();
    const name = nameInput.trim().replace(/\s+/g, ' ');
    if (name.length < 2) throw new Error('Expense category name must be at least 2 characters.');
    const duplicate = this.sqlite.prepare(
      'SELECT id FROM expense_categories WHERE name=? COLLATE NOCASE',
    ).get(name);
    if (duplicate) throw new Error(`Expense category "${name}" already exists.`);
    let categoryId = '';
    this.sqlite.transaction(() => {
      const used = this.sqlite.prepare(
        "SELECT code FROM accounts WHERE code LIKE '62%' ORDER BY code DESC LIMIT 1",
      ).get() as { code: string } | undefined;
      const next = used ? Number(used.code) + 10 : 6200;
      const code = String(next);
      const accountId = randomUUID();
      this.sqlite.prepare(
        "INSERT INTO accounts(id,code,name,type,is_system,is_active) VALUES (?,?,?,'expense',0,1)",
      ).run(accountId, code, `${name} Expense`);
      categoryId = randomUUID();
      this.sqlite.prepare(
        'INSERT INTO expense_categories(id,name,account_id,is_active) VALUES (?,?,?,1)',
      ).run(categoryId, name, accountId);
      this.audit('expense_category_created', 'expense_category', categoryId, name);
    })();
    return this.expenseOverview().categories.find((category) => category.id === categoryId)!;
  }

  createExpense(input: ExpenseInput): Expense {
    this.requireAuth();
    if (input.amountPaisa <= 0) throw new Error('Expense amount must be greater than zero.');
    const category = this.sqlite.prepare(
      `SELECT c.name, c.is_active AS isActive, a.code AS accountCode
       FROM expense_categories c JOIN accounts a ON a.id=c.account_id WHERE c.id=?`,
    ).get(input.categoryId) as { name: string; isActive: number; accountCode: string } | undefined;
    if (!category) throw new Error('Expense category not found.');
    if (category.isActive !== 1) throw new Error('This expense category is inactive.');
    const id = randomUUID();
    const ts = now();
    this.sqlite.transaction(() => {
      this.sqlite.prepare(
        `INSERT INTO expenses(id,category_id,date,amount_paisa,method,description,status,created_at,updated_at)
         VALUES (?,?,?,?,?,?,'posted',?,?)`,
      ).run(id, input.categoryId, input.date, input.amountPaisa, input.method, input.description.trim(), ts, ts);
      this.postJournal({
        date: input.date, sourceType: 'expense', sourceId: id,
        description: `${category.name} expense${input.description.trim() ? ` — ${input.description.trim()}` : ''}`,
        lines: [
          { accountCode: category.accountCode, debitPaisa: input.amountPaisa },
          { accountCode: this.paymentAccount(input.method), creditPaisa: input.amountPaisa },
        ],
      });
      this.sqlite.prepare(
        `INSERT INTO payments(id,direction,party_type,party_id,method,amount_paisa,date,reference,notes,created_at)
         VALUES (?,'out','expense',NULL,?,?,?,?,?,?)`,
      ).run(randomUUID(), input.method, input.amountPaisa, input.date, category.name, input.description.trim(), ts);
      this.audit('expense_created', 'expense', id, category.name);
    })();
    return this.expenseOverview().expenses.find((expense) => expense.id === id)!;
  }

  voidExpense(id: string, reason: string): Expense {
    this.requireAuth();
    if (reason.trim().length < 3) throw new Error('Enter a reason for voiding this expense.');
    const expense = this.expenseOverview().expenses.find((item) => item.id === id);
    if (!expense) throw new Error('Expense not found.');
    if (expense.status !== 'posted') throw new Error('This expense has already been voided.');
    const category = this.expenseOverview().categories.find((item) => item.id === expense.categoryId)!;
    const ts = now();
    this.sqlite.transaction(() => {
      this.sqlite.prepare("UPDATE expenses SET status='voided', updated_at=? WHERE id=?").run(ts, id);
      this.postJournal({
        date: today(), sourceType: 'expense_void', sourceId: id,
        description: `Void ${expense.categoryName} expense: ${reason.trim()}`,
        lines: [
          { accountCode: this.paymentAccount(expense.method), debitPaisa: expense.amountPaisa },
          { accountCode: category.accountCode, creditPaisa: expense.amountPaisa },
        ],
      });
      this.sqlite.prepare(
        `INSERT INTO payments(id,direction,party_type,party_id,method,amount_paisa,date,reference,notes,created_at)
         VALUES (?,'in','expense',NULL,?,?,?,?,?,?)`,
      ).run(randomUUID(), expense.method, expense.amountPaisa, today(), expense.categoryName,
        `Void: ${reason.trim()}`, ts);
      this.audit('expense_voided', 'expense', id, reason.trim());
    })();
    return this.expenseOverview().expenses.find((item) => item.id === id)!;
  }

  private returnRecord(id: string): ReturnRecord {
    const row = this.sqlite.prepare(
      `SELECT r.id, r.return_no AS returnNo, r.kind, r.sale_id AS saleId,
              r.purchase_id AS purchaseId, r.customer_id AS customerId,
              r.supplier_id AS supplierId,
              COALESCE(c.name, s.name, 'Walk-in Customer') AS partyName,
              COALESCE(sale.invoice_no, pur.invoice_no, '') AS invoiceNo,
              r.date, r.total_paisa AS totalPaisa, r.refund_paisa AS refundPaisa,
              r.method, r.exchange_handset_id AS exchangeHandsetId,
              COALESCE(eh.imei1,'') AS exchangeImei,
              COALESCE(TRIM(ep.name || ' ' || ep.model),'') AS exchangeProductName,
              r.exchange_new_price_paisa AS exchangeNewPricePaisa,
              r.exchange_paid_paisa AS exchangePaidPaisa,
              r.status, r.notes
       FROM returns r
       LEFT JOIN customers c ON c.id=r.customer_id
       LEFT JOIN suppliers s ON s.id=r.supplier_id
       LEFT JOIN sales sale ON sale.id=r.sale_id
       LEFT JOIN purchases pur ON pur.id=r.purchase_id
       LEFT JOIN handsets eh ON eh.id=r.exchange_handset_id
       LEFT JOIN products ep ON ep.id=eh.product_id
       WHERE r.id=?`,
    ).get(id) as Omit<ReturnRecord, 'items'> | undefined;
    if (!row) throw new Error('Return not found.');
    const items = this.sqlite.prepare(
      `SELECT ri.id, ri.product_id AS productId, TRIM(p.name || ' ' || p.model) AS productName,
              ri.handset_id AS handsetId, COALESCE(h.imei1,'') AS imei1,
              ri.quantity, ri.unit_value_paisa AS unitValuePaisa,
              ri.unit_cost_paisa AS unitCostPaisa, ri.condition
       FROM return_items ri
       JOIN products p ON p.id=ri.product_id
       LEFT JOIN handsets h ON h.id=ri.handset_id
       WHERE ri.return_id=? ORDER BY ri.rowid`,
    ).all(id) as ReturnItem[];
    return { ...row, items };
  }

  returnOverview(): ReturnOverview {
    this.requireAuth();
    const ids = this.sqlite.prepare(
      "SELECT id FROM returns WHERE status='posted' ORDER BY date DESC, created_at DESC",
    ).all() as { id: string }[];
    const returns = ids.map((row) => this.returnRecord(row.id));
    return {
      returns,
      sales: this.listSales(),
      purchases: this.listPurchases(),
      availableHandsets: this.listHandsets()
        .filter((handset) => handset.status === 'in_stock' || handset.status === 'reserved'),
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
  }

  private alreadyReturnedQuantity(saleId: string | null, purchaseId: string | null, handsetId: string | null, productId: string): number {
    const row = this.sqlite.prepare(
      `SELECT COALESCE(SUM(ri.quantity),0) AS quantity
       FROM return_items ri JOIN returns r ON r.id=ri.return_id
       WHERE r.status='posted'
         AND ((? IS NOT NULL AND r.sale_id=?) OR (? IS NOT NULL AND r.purchase_id=?))
         AND ((? IS NOT NULL AND ri.handset_id=?) OR (? IS NULL AND ri.handset_id IS NULL AND ri.product_id=?))`,
    ).get(saleId, saleId, purchaseId, purchaseId, handsetId, handsetId, handsetId, productId) as { quantity: number };
    return row.quantity;
  }

  createSaleReturn(input: SaleReturnInput): ReturnRecord {
    this.requireAuth();
    const sale = this.saleRow(input.saleId);
    if (input.lines.length === 0) throw new Error('Select at least one item to return.');
    const detail = this.saleDetail(input.saleId);
    const prepared = input.lines.map((line) => {
      const sold = detail.items.find((item) => line.handsetId
        ? item.handsetId === line.handsetId
        : !item.handsetId && item.productId === line.productId);
      if (!sold) throw new Error('Returned item was not part of this sale invoice.');
      const already = this.alreadyReturnedQuantity(input.saleId, null, line.handsetId ?? null, line.productId);
      if (line.quantity <= 0 || already + line.quantity > sold.quantity) {
        throw new Error(`Return quantity for ${sold.productName} is greater than the quantity sold.`);
      }
      if (line.unitValuePaisa <= 0) throw new Error(`Enter a return value for ${sold.productName}.`);
      if (line.handsetId) {
        const handset = this.handsetRow(line.handsetId);
        if (handset.status !== 'sold' || handset.saleId !== input.saleId) {
          throw new Error(`IMEI ${handset.imei1} is not currently sold on this invoice.`);
        }
        if (line.condition === 'in_stock' && input.inspectionNote.trim().length < 3) {
          throw new Error('An inspection note is required before a returned handset goes back to sellable stock.');
        }
      }
      return { line, sold };
    });
    const total = prepared.reduce((sum, item) => sum + item.line.quantity * item.line.unitValuePaisa, 0);
    const cost = prepared.reduce((sum, item) => sum + item.line.quantity * item.sold.unitCostPaisa, 0);
    if (input.refundPaisa < 0 || input.refundPaisa > total) {
      throw new Error('Refund cannot be greater than the return value.');
    }
    if (!sale.customerId && input.refundPaisa !== total) {
      throw new Error('A walk-in customer return must be refunded in full.');
    }
    const returnId = randomUUID();
    const ts = now();
    this.sqlite.transaction(() => {
      const returnNo = `RET-${String(this.nextNumber('RET')).padStart(6, '0')}`;
      this.sqlite.prepare(
        `INSERT INTO returns(id,return_no,kind,sale_id,customer_id,date,total_paisa,refund_paisa,method,status,notes,created_at)
         VALUES (?,?, 'sale_return', ?, ?, ?, ?, ?, ?, 'posted', ?, ?)`,
      ).run(returnId, returnNo, input.saleId, sale.customerId, input.date, total,
        input.refundPaisa, input.method, input.notes.trim(), ts);
      for (const item of prepared) {
        this.sqlite.prepare(
          `INSERT INTO return_items(id,return_id,product_id,handset_id,quantity,unit_value_paisa,unit_cost_paisa,condition)
           VALUES (?,?,?,?,?,?,?,?)`,
        ).run(randomUUID(), returnId, item.line.productId, item.line.handsetId ?? null,
          item.line.quantity, item.line.unitValuePaisa, item.sold.unitCostPaisa, item.line.condition);
        if (item.line.handsetId) {
          this.sqlite.prepare(
            "UPDATE handsets SET status=?, sale_id=NULL, updated_at=? WHERE id=?",
          ).run(item.line.condition, ts, item.line.handsetId);
          this.sqlite.prepare(
            `INSERT INTO stock_movements(id,product_id,handset_id,kind,quantity_delta,reference_type,reference_id,created_at)
             VALUES (?,?,?,'sale_return',1,'return',?,?)`,
          ).run(randomUUID(), item.line.productId, item.line.handsetId, returnId, ts);
          this.audit('handset_returned', 'handset', item.line.handsetId,
            `${returnNo} · condition ${item.line.condition}${input.inspectionNote.trim() ? ` · ${input.inspectionNote.trim()}` : ''}`);
        } else {
          this.sqlite.prepare(
            'UPDATE products SET quantity_on_hand=quantity_on_hand+?, updated_at=? WHERE id=?',
          ).run(item.line.quantity, ts, item.line.productId);
          this.sqlite.prepare(
            `INSERT INTO stock_movements(id,product_id,kind,quantity_delta,reference_type,reference_id,created_at)
             VALUES (?,?, 'sale_return', ?, 'return', ?, ?)`,
          ).run(randomUUID(), item.line.productId, item.line.quantity, returnId, ts);
        }
      }
      const receivableReduction = total - input.refundPaisa;
      this.postJournal({
        date: input.date, sourceType: 'sale_return', sourceId: returnId,
        description: `Sale return ${returnNo} against ${sale.invoiceNo}`,
        lines: [
          { accountCode: '4010', debitPaisa: total },
          ...(input.refundPaisa > 0
            ? [{ accountCode: this.paymentAccount(input.method), creditPaisa: input.refundPaisa }]
            : []),
          ...(receivableReduction > 0 && sale.customerId
            ? [{ accountCode: '1100', creditPaisa: receivableReduction, partyType: 'customer', partyId: sale.customerId }]
            : []),
        ],
      });
      if (cost > 0) {
        this.postJournal({
          date: input.date, sourceType: 'sale_return_cost', sourceId: returnId,
          description: `Inventory returned on ${returnNo}`,
          lines: [
            { accountCode: '1200', debitPaisa: cost },
            { accountCode: '5000', creditPaisa: cost },
          ],
        });
      }
      if (input.refundPaisa > 0) {
        this.sqlite.prepare(
          `INSERT INTO payments(id,direction,party_type,party_id,sale_id,method,amount_paisa,date,reference,notes,created_at)
           VALUES (?,'out','customer',?,?,?,?,?,?,?,?)`,
        ).run(randomUUID(), sale.customerId, input.saleId, input.method,
          input.refundPaisa, input.date, returnNo, 'Sale return refund', ts);
      }
      this.audit('sale_return_created', 'return', returnId, returnNo);
    })();
    return this.returnRecord(returnId);
  }

  createPurchaseReturn(input: PurchaseReturnInput): ReturnRecord {
    this.requireAuth();
    const purchase = this.purchaseRow(input.purchaseId);
    if (input.lines.length === 0) throw new Error('Select at least one item to return.');
    const detail = this.purchaseDetail(input.purchaseId);
    const prepared = input.lines.map((line) => {
      const bought = detail.items.find((item) => line.handsetId
        ? item.handsetId === line.handsetId
        : !item.handsetId && item.productId === line.productId);
      if (!bought) throw new Error('Returned item was not part of this purchase invoice.');
      const already = this.alreadyReturnedQuantity(null, input.purchaseId, line.handsetId ?? null, line.productId);
      if (line.quantity <= 0 || already + line.quantity > bought.quantity) {
        throw new Error(`Return quantity for ${bought.productName} is greater than the quantity purchased.`);
      }
      if (line.unitValuePaisa <= 0) throw new Error(`Enter a return value for ${bought.productName}.`);
      let unitCostPaisa = bought.unitPricePaisa;
      if (line.handsetId) {
        const handset = this.handsetRow(line.handsetId);
        if (handset.purchaseId !== input.purchaseId) throw new Error('This handset was not purchased on this invoice.');
        if (handset.status === 'sold') throw new Error(`IMEI ${handset.imei1} has already been sold and cannot be returned to the supplier.`);
        unitCostPaisa = handset.totalCostPaisa;
      } else {
        const product = this.productRow(line.productId);
        if (product.quantityOnHand < line.quantity) {
          throw new Error(`Only ${product.quantityOnHand} unit(s) of ${product.name} are in stock.`);
        }
        unitCostPaisa = product.avgCostPaisa > 0 ? product.avgCostPaisa : bought.unitPricePaisa;
      }
      return { line, bought, unitCostPaisa };
    });
    const total = prepared.reduce((sum, item) => sum + item.line.quantity * item.line.unitValuePaisa, 0);
    const cost = prepared.reduce((sum, item) => sum + item.line.quantity * item.unitCostPaisa, 0);
    if (input.refundReceivedPaisa < 0 || input.refundReceivedPaisa > total) {
      throw new Error('Refund received cannot be greater than the return value.');
    }
    const returnId = randomUUID();
    const ts = now();
    this.sqlite.transaction(() => {
      const returnNo = `RET-${String(this.nextNumber('RET')).padStart(6, '0')}`;
      this.sqlite.prepare(
        `INSERT INTO returns(id,return_no,kind,purchase_id,supplier_id,date,total_paisa,refund_paisa,method,status,notes,created_at)
         VALUES (?,?, 'purchase_return', ?, ?, ?, ?, ?, ?, 'posted', ?, ?)`,
      ).run(returnId, returnNo, input.purchaseId, purchase.supplierId, input.date, total,
        input.refundReceivedPaisa, input.method, input.notes.trim(), ts);
      for (const item of prepared) {
        this.sqlite.prepare(
          `INSERT INTO return_items(id,return_id,product_id,handset_id,quantity,unit_value_paisa,unit_cost_paisa,condition)
           VALUES (?,?,?,?,?,?,?,'returned')`,
        ).run(randomUUID(), returnId, item.line.productId, item.line.handsetId ?? null,
          item.line.quantity, item.line.unitValuePaisa, item.unitCostPaisa);
        if (item.line.handsetId) {
          this.sqlite.prepare(
            "UPDATE handsets SET status='returned', updated_at=? WHERE id=?",
          ).run(ts, item.line.handsetId);
          this.sqlite.prepare(
            `INSERT INTO stock_movements(id,product_id,handset_id,kind,quantity_delta,reference_type,reference_id,created_at)
             VALUES (?,?,?,'purchase_return',-1,'return',?,?)`,
          ).run(randomUUID(), item.line.productId, item.line.handsetId, returnId, ts);
          this.audit('handset_returned_to_supplier', 'handset', item.line.handsetId, returnNo);
        } else {
          this.sqlite.prepare(
            'UPDATE products SET quantity_on_hand=quantity_on_hand-?, updated_at=? WHERE id=? AND quantity_on_hand>=?',
          ).run(item.line.quantity, ts, item.line.productId, item.line.quantity);
          this.sqlite.prepare(
            `INSERT INTO stock_movements(id,product_id,kind,quantity_delta,reference_type,reference_id,created_at)
             VALUES (?,?, 'purchase_return', ?, 'return', ?, ?)`,
          ).run(randomUUID(), item.line.productId, -item.line.quantity, returnId, ts);
        }
      }
      const payableReduction = total - input.refundReceivedPaisa;
      const difference = total - cost;
      this.postJournal({
        date: input.date, sourceType: 'purchase_return', sourceId: returnId,
        description: `Purchase return ${returnNo} against ${purchase.invoiceNo}`,
        lines: [
          ...(payableReduction > 0
            ? [{ accountCode: '2000', debitPaisa: payableReduction, partyType: 'supplier', partyId: purchase.supplierId }]
            : []),
          ...(input.refundReceivedPaisa > 0
            ? [{ accountCode: this.paymentAccount(input.method), debitPaisa: input.refundReceivedPaisa }]
            : []),
          ...(difference < 0 ? [{ accountCode: '5010', debitPaisa: -difference }] : []),
          { accountCode: '1200', creditPaisa: cost },
          ...(difference > 0 ? [{ accountCode: '5020', creditPaisa: difference }] : []),
        ],
      });
      if (input.refundReceivedPaisa > 0) {
        this.sqlite.prepare(
          `INSERT INTO payments(id,direction,party_type,party_id,purchase_id,method,amount_paisa,date,reference,notes,created_at)
           VALUES (?,'in','supplier',?,?,?,?,?,?,?,?)`,
        ).run(randomUUID(), purchase.supplierId, input.purchaseId, input.method,
          input.refundReceivedPaisa, input.date, returnNo, 'Purchase return refund received', ts);
      }
      this.audit('purchase_return_created', 'return', returnId, returnNo);
    })();
    return this.returnRecord(returnId);
  }

  createExchange(input: ExchangeInput): ReturnRecord {
    this.requireAuth();
    const sale = this.saleRow(input.saleId);
    const oldHandset = this.handsetRow(input.oldHandsetId);
    const newHandset = this.handsetRow(input.newHandsetId);
    if (oldHandset.status !== 'sold' || oldHandset.saleId !== input.saleId) {
      throw new Error('The old handset is not currently sold on this invoice.');
    }
    if (newHandset.status !== 'in_stock' && newHandset.status !== 'reserved') {
      throw new Error(`IMEI ${newHandset.imei1} is not available for exchange.`);
    }
    if (input.oldValuePaisa <= 0 || input.newPricePaisa <= 0) {
      throw new Error('Old handset value and new handset price must be greater than zero.');
    }
    if (input.condition === 'in_stock' && input.inspectionNote.trim().length < 3) {
      throw new Error('An inspection note is required before the exchanged handset goes back to sellable stock.');
    }
    const difference = input.newPricePaisa - input.oldValuePaisa;
    if (difference > 0 && (input.paidPaisa < 0 || input.paidPaisa > difference || input.refundPaisa !== 0)) {
      throw new Error('For a higher-priced exchange, record payment up to the difference and no refund.');
    }
    if (difference < 0 && (input.refundPaisa < 0 || input.refundPaisa > -difference || input.paidPaisa !== 0)) {
      throw new Error('For a lower-priced exchange, record refund up to the difference and no payment.');
    }
    if (difference === 0 && (input.paidPaisa !== 0 || input.refundPaisa !== 0)) {
      throw new Error('An equal-value exchange has no payment or refund.');
    }
    if (!sale.customerId && input.paidPaisa !== Math.max(0, difference)) {
      throw new Error('A walk-in exchange difference must be paid in full.');
    }
    const returnId = randomUUID();
    const ts = now();
    this.sqlite.transaction(() => {
      const returnNo = `RET-${String(this.nextNumber('RET')).padStart(6, '0')}`;
      this.sqlite.prepare(
        `INSERT INTO returns(id,return_no,kind,sale_id,customer_id,date,total_paisa,refund_paisa,method,
           exchange_handset_id,exchange_new_price_paisa,exchange_paid_paisa,status,notes,created_at)
         VALUES (?,?, 'exchange', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?)`,
      ).run(returnId, returnNo, input.saleId, sale.customerId, input.date, input.oldValuePaisa,
        input.refundPaisa, input.method, input.newHandsetId, input.newPricePaisa,
        input.paidPaisa, input.notes.trim(), ts);
      this.sqlite.prepare(
        `INSERT INTO return_items(id,return_id,product_id,handset_id,quantity,unit_value_paisa,unit_cost_paisa,condition)
         VALUES (?,?,?,?,1,?,?,?)`,
      ).run(randomUUID(), returnId, oldHandset.productId, oldHandset.id,
        input.oldValuePaisa, oldHandset.totalCostPaisa, input.condition);
      this.sqlite.prepare(
        'UPDATE handsets SET status=?, sale_id=NULL, updated_at=? WHERE id=?',
      ).run(input.condition, ts, oldHandset.id);
      this.sqlite.prepare(
        "UPDATE handsets SET status='sold', sale_id=?, selling_price_paisa=?, updated_at=? WHERE id=?",
      ).run(input.saleId, input.newPricePaisa, ts, newHandset.id);
      const movement = this.sqlite.prepare(
        `INSERT INTO stock_movements(id,product_id,handset_id,kind,quantity_delta,reference_type,reference_id,created_at)
         VALUES (?,?,?,'exchange',?,'return',?,?)`,
      );
      movement.run(randomUUID(), oldHandset.productId, oldHandset.id, 1, returnId, ts);
      movement.run(randomUUID(), newHandset.productId, newHandset.id, -1, returnId, ts);
      this.audit('handset_exchanged', 'handset', oldHandset.id,
        `${returnNo} · old IMEI ${oldHandset.imei1} for new IMEI ${newHandset.imei1}${input.inspectionNote.trim() ? ` · ${input.inspectionNote.trim()}` : ''}`);

      const receivableChange = difference - input.paidPaisa + input.refundPaisa;
      this.postJournal({
        date: input.date, sourceType: 'exchange', sourceId: returnId,
        description: `Exchange ${returnNo} against ${sale.invoiceNo}`,
        lines: [
          { accountCode: '4010', debitPaisa: input.oldValuePaisa },
          ...(input.paidPaisa > 0
            ? [{ accountCode: this.paymentAccount(input.method), debitPaisa: input.paidPaisa }]
            : []),
          ...(receivableChange > 0 && sale.customerId
            ? [{ accountCode: '1100', debitPaisa: receivableChange, partyType: 'customer', partyId: sale.customerId }]
            : []),
          { accountCode: '4000', creditPaisa: input.newPricePaisa },
          ...(input.refundPaisa > 0
            ? [{ accountCode: this.paymentAccount(input.method), creditPaisa: input.refundPaisa }]
            : []),
          ...(receivableChange < 0 && sale.customerId
            ? [{ accountCode: '1100', creditPaisa: -receivableChange, partyType: 'customer', partyId: sale.customerId }]
            : []),
        ],
      });
      this.postJournal({
        date: input.date, sourceType: 'exchange_cost', sourceId: returnId,
        description: `Exchange inventory cost ${returnNo}`,
        lines: [
          { accountCode: '1200', debitPaisa: oldHandset.totalCostPaisa },
          { accountCode: '5000', debitPaisa: newHandset.totalCostPaisa },
          { accountCode: '5000', creditPaisa: oldHandset.totalCostPaisa },
          { accountCode: '1200', creditPaisa: newHandset.totalCostPaisa },
        ],
      });
      if (input.paidPaisa > 0) {
        this.sqlite.prepare(
          `INSERT INTO payments(id,direction,party_type,party_id,sale_id,method,amount_paisa,date,reference,notes,created_at)
           VALUES (?,'in','customer',?,?,?,?,?,?,?,?)`,
        ).run(randomUUID(), sale.customerId, input.saleId, input.method,
          input.paidPaisa, input.date, returnNo, 'Exchange difference paid', ts);
      }
      if (input.refundPaisa > 0) {
        this.sqlite.prepare(
          `INSERT INTO payments(id,direction,party_type,party_id,sale_id,method,amount_paisa,date,reference,notes,created_at)
           VALUES (?,'out','customer',?,?,?,?,?,?,?,?)`,
        ).run(randomUUID(), sale.customerId, input.saleId, input.method,
          input.refundPaisa, input.date, returnNo, 'Exchange refund', ts);
      }
      this.audit('exchange_created', 'return', returnId, returnNo);
    })();
    return this.returnRecord(returnId);
  }

  reportOverview(fromDate: string, toDate: string): ReportOverview {
    this.requireAuth();
    if (fromDate > toDate) throw new Error('Report start date cannot be after the end date.');
    const one = (sql: string, ...params: unknown[]) =>
      (this.sqlite.prepare(sql).get(...params) as { v: number }).v ?? 0;
    const salesPaisa = one(
      "SELECT COALESCE(SUM(total_paisa),0) v FROM sales WHERE status='posted' AND date BETWEEN ? AND ?",
      fromDate, toDate,
    ) - one(
      "SELECT COALESCE(SUM(total_paisa),0) v FROM returns WHERE kind='sale_return' AND status='posted' AND date BETWEEN ? AND ?",
      fromDate, toDate,
    ) + one(
      "SELECT COALESCE(SUM(exchange_new_price_paisa-total_paisa),0) v FROM returns WHERE kind='exchange' AND status='posted' AND date BETWEEN ? AND ?",
      fromDate, toDate,
    );
    const purchasesPaisa = one(
      "SELECT COALESCE(SUM(total_paisa),0) v FROM purchases WHERE status='posted' AND date BETWEEN ? AND ?",
      fromDate, toDate,
    ) - one(
      "SELECT COALESCE(SUM(total_paisa),0) v FROM returns WHERE kind='purchase_return' AND status='posted' AND date BETWEEN ? AND ?",
      fromDate, toDate,
    );
    const accounting = this.accountingOverview(fromDate, toDate);
    const grossProfitPaisa = accounting.profitAndLoss.income
      .filter((line) => line.code === '4000' || line.code === '4010')
      .reduce((sum, line) => sum + line.amountPaisa, 0)
      - (accounting.profitAndLoss.expenses.find((line) => line.code === '5000')?.amountPaisa ?? 0);
    const expensesPaisa = one(
      "SELECT COALESCE(SUM(amount_paisa),0) v FROM expenses WHERE status='posted' AND date BETWEEN ? AND ?",
      fromDate, toDate,
    );
    const dailyMap = new Map<string, { date: string; salesPaisa: number; purchasesPaisa: number; expensesPaisa: number }>();
    const addDaily = (date: string, key: 'salesPaisa' | 'purchasesPaisa' | 'expensesPaisa', amount: number) => {
      const row = dailyMap.get(date) ?? { date, salesPaisa: 0, purchasesPaisa: 0, expensesPaisa: 0 };
      row[key] += amount;
      dailyMap.set(date, row);
    };
    for (const row of this.sqlite.prepare(
      "SELECT date, SUM(total_paisa) amount FROM sales WHERE status='posted' AND date BETWEEN ? AND ? GROUP BY date",
    ).all(fromDate, toDate) as { date: string; amount: number }[]) addDaily(row.date, 'salesPaisa', row.amount);
    for (const row of this.sqlite.prepare(
      "SELECT date, SUM(total_paisa) amount FROM purchases WHERE status='posted' AND date BETWEEN ? AND ? GROUP BY date",
    ).all(fromDate, toDate) as { date: string; amount: number }[]) addDaily(row.date, 'purchasesPaisa', row.amount);
    for (const row of this.sqlite.prepare(
      "SELECT date, SUM(amount_paisa) amount FROM expenses WHERE status='posted' AND date BETWEEN ? AND ? GROUP BY date",
    ).all(fromDate, toDate) as { date: string; amount: number }[]) addDaily(row.date, 'expensesPaisa', row.amount);

    const brandSales = this.sqlite.prepare(
      `SELECT b.name AS label, '' AS sublabel, SUM(si.quantity) AS quantity,
              SUM(si.quantity*si.unit_price_paisa) AS amountPaisa,
              SUM(si.quantity*(si.unit_price_paisa-si.unit_cost_paisa)) AS profitPaisa
       FROM sale_items si
       JOIN sales s ON s.id=si.sale_id AND s.status='posted' AND s.date BETWEEN ? AND ?
       JOIN products p ON p.id=si.product_id
       JOIN brands b ON b.id=p.brand_id
       GROUP BY b.id ORDER BY amountPaisa DESC`,
    ).all(fromDate, toDate) as ReportRow[];
    const productSales = this.sqlite.prepare(
      `SELECT TRIM(p.name || ' ' || p.model) AS label, b.name AS sublabel,
              SUM(si.quantity) AS quantity,
              SUM(si.quantity*si.unit_price_paisa) AS amountPaisa,
              SUM(si.quantity*(si.unit_price_paisa-si.unit_cost_paisa)) AS profitPaisa
       FROM sale_items si
       JOIN sales s ON s.id=si.sale_id AND s.status='posted' AND s.date BETWEEN ? AND ?
       JOIN products p ON p.id=si.product_id
       JOIN brands b ON b.id=p.brand_id
       GROUP BY p.id ORDER BY amountPaisa DESC LIMIT 20`,
    ).all(fromDate, toDate) as ReportRow[];
    const customerBalances = this.listCustomers()
      .filter((customer) => customer.balancePaisa !== 0)
      .sort((a, b) => b.balancePaisa - a.balancePaisa)
      .map((customer) => ({
        label: customer.name, sublabel: customer.phone, quantity: 0,
        amountPaisa: customer.balancePaisa, profitPaisa: 0,
      }));
    const supplierBalances = this.listSuppliers()
      .filter((supplier) => supplier.balancePaisa !== 0)
      .sort((a, b) => b.balancePaisa - a.balancePaisa)
      .map((supplier) => ({
        label: supplier.name, sublabel: supplier.phone, quantity: 0,
        amountPaisa: supplier.balancePaisa, profitPaisa: 0,
      }));
    const inventory = this.inventoryOverview();
    const lowStock = inventory.products
      .map((product) => ({
        product,
        quantity: product.trackImei ? product.availableHandsets : product.quantityOnHand,
      }))
      .filter(({ product, quantity }) => product.isActive && quantity <= product.reorderLevel)
      .map(({ product, quantity }) => ({
        label: `${product.brandName} ${product.name} ${product.model}`.trim(),
        sublabel: [product.ram, product.storage, product.color].filter(Boolean).join(' · '),
        quantity, amountPaisa: product.stockValuePaisa, profitPaisa: 0,
      }));
    const paymentMethods = this.sqlite.prepare(
      `SELECT method AS label, direction AS sublabel, COUNT(*) AS quantity,
              SUM(amount_paisa) AS amountPaisa, 0 AS profitPaisa
       FROM payments WHERE date BETWEEN ? AND ?
       GROUP BY method, direction ORDER BY amountPaisa DESC`,
    ).all(fromDate, toDate) as ReportRow[];
    const expenseCategories = this.sqlite.prepare(
      `SELECT c.name AS label, '' AS sublabel, COUNT(*) AS quantity,
              SUM(e.amount_paisa) AS amountPaisa, 0 AS profitPaisa
       FROM expenses e JOIN expense_categories c ON c.id=e.category_id
       WHERE e.status='posted' AND e.date BETWEEN ? AND ?
       GROUP BY c.id ORDER BY amountPaisa DESC`,
    ).all(fromDate, toDate) as ReportRow[];

    return {
      fromDate, toDate,
      totals: {
        salesPaisa, purchasesPaisa, grossProfitPaisa, expensesPaisa,
        netProfitPaisa: accounting.profitAndLoss.netProfitPaisa,
        saleCount: one(
          "SELECT COUNT(*) v FROM sales WHERE status='posted' AND date BETWEEN ? AND ?",
          fromDate, toDate,
        ),
        purchaseCount: one(
          "SELECT COUNT(*) v FROM purchases WHERE status='posted' AND date BETWEEN ? AND ?",
          fromDate, toDate,
        ),
        returnsPaisa: one(
          "SELECT COALESCE(SUM(total_paisa),0) v FROM returns WHERE status='posted' AND date BETWEEN ? AND ?",
          fromDate, toDate,
        ),
        inventoryValuePaisa: inventory.totals.stockValuePaisa,
        receivablePaisa: customerBalances.reduce((sum, row) => sum + Math.max(0, row.amountPaisa), 0),
        payablePaisa: supplierBalances.reduce((sum, row) => sum + Math.max(0, row.amountPaisa), 0),
      },
      daily: [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
      brandSales, productSales, customerBalances, supplierBalances,
      lowStock, paymentMethods, expenseCategories,
    };
  }

  private warrantyRow(id: string): Warranty {
    const row = this.sqlite.prepare(
      `SELECT w.id, w.handset_id AS handsetId, w.imei,
              COALESCE(TRIM(p.name || ' ' || p.model),'') AS productName,
              w.customer_id AS customerId, COALESCE(c.name,'') AS customerName,
              w.provider, COALESCE(w.start_date,'') AS startDate,
              COALESCE(w.expiry_date,'') AS expiryDate, w.status, w.notes
       FROM warranties w
       LEFT JOIN handsets h ON h.id=w.handset_id
       LEFT JOIN products p ON p.id=h.product_id
       LEFT JOIN customers c ON c.id=w.customer_id
       WHERE w.id=?`,
    ).get(id) as Omit<Warranty, 'daysRemaining'> | undefined;
    if (!row) throw new Error('Warranty not found.');
    const daysRemaining = row.expiryDate
      ? Math.ceil((Date.parse(`${row.expiryDate}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86400000)
      : 0;
    const status = row.status === 'active' && daysRemaining < 0 ? 'expired' : row.status;
    return { ...row, status, daysRemaining };
  }

  warrantyRepairOverview(): WarrantyRepairOverview {
    this.requireAuth();
    const warrantyIds = this.sqlite.prepare(
      'SELECT id FROM warranties ORDER BY expiry_date ASC, created_at DESC',
    ).all() as { id: string }[];
    const warranties = warrantyIds.map((row) => this.warrantyRow(row.id));
    const repairIds = this.sqlite.prepare(
      `SELECT id FROM repairs
       ORDER BY CASE status WHEN 'ready' THEN 0 WHEN 'received' THEN 1 WHEN 'in_progress' THEN 2
         WHEN 'waiting_parts' THEN 3 WHEN 'delivered' THEN 4 ELSE 5 END,
         received_date DESC, created_at DESC`,
    ).all() as { id: string }[];
    const repairs = repairIds.map((row) => this.repairRow(row.id));
    return {
      warranties,
      repairs,
      handsets: this.listHandsets(),
      customers: this.listCustomers().filter((customer) => customer.isActive),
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
  }

  createWarranty(input: WarrantyInput): Warranty {
    this.requireAuth();
    if (!input.expiryDate) throw new Error('Warranty expiry date is required.');
    if (input.startDate && input.expiryDate < input.startDate) {
      throw new Error('Warranty expiry cannot be before the start date.');
    }
    let handset: Handset | null = null;
    if (input.handsetId) handset = this.handsetRow(input.handsetId);
    else if (input.imei.trim()) handset = this.handsetDetail(input.imei.trim())?.handset ?? null;
    const imei = handset?.imei1 ?? input.imei.replace(/[\s-]/g, '');
    if (!imei) throw new Error('Select a handset or enter an IMEI.');
    let customerId = input.customerId || null;
    if (!customerId && handset?.saleId) {
      const sale = this.saleRow(handset.saleId);
      customerId = sale.customerId;
    }
    const id = randomUUID();
    this.sqlite.transaction(() => {
      this.sqlite.prepare(
        `INSERT INTO warranties(id,handset_id,imei,customer_id,provider,start_date,expiry_date,status,notes,created_at)
         VALUES (?,?,?,?,?,?,?,'active',?,?)`,
      ).run(id, handset?.id ?? null, imei, customerId, input.provider.trim(),
        input.startDate || today(), input.expiryDate, input.notes.trim(), now());
      if (handset) {
        this.sqlite.prepare('UPDATE handsets SET warranty_expiry=?, updated_at=? WHERE id=?')
          .run(input.expiryDate, now(), handset.id);
        this.audit('warranty_created', 'handset', handset.id, `IMEI ${imei} until ${input.expiryDate}`);
      }
    })();
    return this.warrantyRow(id);
  }

  setWarrantyStatus(id: string, status: WarrantyStatus): Warranty {
    this.requireAuth();
    const warranty = this.warrantyRow(id);
    this.sqlite.prepare('UPDATE warranties SET status=? WHERE id=?').run(status, id);
    this.audit('warranty_status', 'warranty', id, `${warranty.imei} -> ${status}`);
    return this.warrantyRow(id);
  }

  private repairRow(id: string): Repair {
    const row = this.sqlite.prepare(
      `SELECT r.id, r.job_no AS jobNo, r.customer_id AS customerId,
              CASE WHEN r.customer_name<>'' THEN r.customer_name ELSE COALESCE(c.name,'Walk-in Customer') END AS customerName,
              CASE WHEN r.customer_phone<>'' THEN r.customer_phone ELSE COALESCE(c.phone,'') END AS customerPhone,
              r.handset_id AS handsetId, r.imei, r.device, r.problem, r.technician,
              r.estimated_cost_paisa AS estimatedCostPaisa, r.cost_paisa AS costPaisa,
              r.paid_paisa AS paidPaisa, r.method, r.received_date AS receivedDate,
              COALESCE(r.delivery_date,'') AS deliveryDate, r.status, r.notes
       FROM repairs r LEFT JOIN customers c ON c.id=r.customer_id WHERE r.id=?`,
    ).get(id) as Omit<Repair, 'balancePaisa'> | undefined;
    if (!row) throw new Error('Repair job not found.');
    const charge = row.status === 'delivered' ? row.costPaisa : Math.max(row.costPaisa, row.estimatedCostPaisa);
    return { ...row, balancePaisa: charge - row.paidPaisa };
  }

  createRepair(input: RepairInput): Repair {
    this.requireAuth();
    if (input.problem.trim().length < 3) throw new Error('Enter the repair problem.');
    if (!input.customerId && input.customerName.trim().length < 2) {
      throw new Error('Select a customer or enter the customer name.');
    }
    if (input.estimatedCostPaisa < 0 || input.advancePaisa < 0) {
      throw new Error('Repair amounts cannot be negative.');
    }
    let handset: Handset | null = null;
    if (input.handsetId) handset = this.handsetRow(input.handsetId);
    else if (input.imei.trim()) handset = this.handsetDetail(input.imei.trim())?.handset ?? null;
    const customer = input.customerId ? this.customerRow(input.customerId) : null;
    const id = randomUUID();
    const ts = now();
    this.sqlite.transaction(() => {
      const jobNo = `JOB-${String(this.nextNumber('JOB')).padStart(6, '0')}`;
      this.sqlite.prepare(
        `INSERT INTO repairs(id,job_no,customer_id,customer_name,customer_phone,handset_id,imei,device,
           problem,technician,cost_paisa,estimated_cost_paisa,paid_paisa,method,received_date,
           delivery_date,status,previous_handset_status,notes,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?,'received',?,?,?,?)`,
      ).run(id, jobNo, customer?.id ?? null,
        input.customerName.trim() || customer?.name || '',
        input.customerPhone.trim() || customer?.phone || '',
        handset?.id ?? null, handset?.imei1 ?? input.imei.replace(/[\s-]/g, ''),
        input.device.trim() || handset?.productName || '', input.problem.trim(),
        input.technician.trim(), input.estimatedCostPaisa, input.advancePaisa,
        input.method, input.receivedDate, input.deliveryDate || null,
        handset?.status ?? '', input.notes.trim(), ts, ts);
      if (handset && ['in_stock', 'reserved', 'defective', 'returned'].includes(handset.status)) {
        this.sqlite.prepare("UPDATE handsets SET status='under_repair', updated_at=? WHERE id=?")
          .run(ts, handset.id);
        this.audit('handset_repair_received', 'handset', handset.id, jobNo);
      }
      if (input.advancePaisa > 0) {
        this.postJournal({
          date: input.receivedDate, sourceType: 'repair_advance', sourceId: id,
          description: `Repair advance ${jobNo}`,
          lines: [
            { accountCode: this.paymentAccount(input.method), debitPaisa: input.advancePaisa },
            {
              accountCode: '2020', creditPaisa: input.advancePaisa,
              partyType: customer ? 'customer' : undefined, partyId: customer?.id,
            },
          ],
        });
        this.sqlite.prepare(
          `INSERT INTO payments(id,direction,party_type,party_id,method,amount_paisa,date,reference,notes,created_at)
           VALUES (?,'in','customer',?,?,?,?,?,?,?)`,
        ).run(randomUUID(), customer?.id ?? null, input.method, input.advancePaisa,
          input.receivedDate, jobNo, 'Repair advance', ts);
      }
      this.audit('repair_created', 'repair', id, jobNo);
    })();
    return this.repairRow(id);
  }

  updateRepair(id: string, input: RepairUpdateInput): Repair {
    this.requireAuth();
    const repair = this.repairRow(id);
    if (repair.status === 'delivered' || repair.status === 'cancelled') {
      throw new Error(`This repair job is already ${repair.status}.`);
    }
    if (input.additionalPaidPaisa < 0 || input.finalCostPaisa < 0) {
      throw new Error('Repair amounts cannot be negative.');
    }
    const ts = now();
    this.sqlite.transaction(() => {
      const paidPaisa = repair.paidPaisa + input.additionalPaidPaisa;
      const finalCostPaisa = input.status === 'delivered'
        ? (input.finalCostPaisa > 0 ? input.finalCostPaisa : Math.max(repair.costPaisa, repair.estimatedCostPaisa))
        : Math.max(repair.costPaisa, input.finalCostPaisa);
      if (input.status === 'delivered' && paidPaisa > finalCostPaisa) {
        throw new Error('Repair payment cannot be greater than the final repair cost.');
      }
      this.sqlite.prepare(
        `UPDATE repairs SET status=?, technician=?, cost_paisa=?, paid_paisa=?, method=?,
           delivery_date=?, notes=?, updated_at=? WHERE id=?`,
      ).run(input.status, input.technician.trim() || repair.technician, finalCostPaisa,
        paidPaisa, input.method, input.deliveryDate || repair.deliveryDate || null,
        input.notes.trim() || repair.notes, ts, id);

      if (input.status === 'delivered') {
        const advance = Math.min(repair.paidPaisa, finalCostPaisa);
        const receivable = finalCostPaisa - paidPaisa;
        this.postJournal({
          date: input.deliveryDate || today(), sourceType: 'repair_income', sourceId: id,
          description: `Repair delivered ${repair.jobNo}`,
          lines: [
            ...(advance > 0 ? [{
              accountCode: '2020', debitPaisa: advance,
              partyType: repair.customerId ? 'customer' : undefined,
              partyId: repair.customerId ?? undefined,
            }] : []),
            ...(input.additionalPaidPaisa > 0
              ? [{ accountCode: this.paymentAccount(input.method), debitPaisa: input.additionalPaidPaisa }]
              : []),
            ...(receivable > 0 ? [{
              accountCode: '1100', debitPaisa: receivable,
              partyType: repair.customerId ? 'customer' : undefined,
              partyId: repair.customerId ?? undefined,
            }] : []),
            { accountCode: '4030', creditPaisa: finalCostPaisa },
          ],
        });
      } else if (input.additionalPaidPaisa > 0) {
        this.postJournal({
          date: today(), sourceType: 'repair_advance', sourceId: id,
          description: `Repair advance ${repair.jobNo}`,
          lines: [
            { accountCode: this.paymentAccount(input.method), debitPaisa: input.additionalPaidPaisa },
            {
              accountCode: '2020', creditPaisa: input.additionalPaidPaisa,
              partyType: repair.customerId ? 'customer' : undefined,
              partyId: repair.customerId ?? undefined,
            },
          ],
        });
      }
      if (input.additionalPaidPaisa > 0) {
        this.sqlite.prepare(
          `INSERT INTO payments(id,direction,party_type,party_id,method,amount_paisa,date,reference,notes,created_at)
           VALUES (?,'in','customer',?,?,?,?,?,?,?)`,
        ).run(randomUUID(), repair.customerId, input.method, input.additionalPaidPaisa,
          input.deliveryDate || today(), repair.jobNo, 'Repair payment', ts);
      }
      if (repair.handsetId && (input.status === 'delivered' || input.status === 'cancelled')) {
        const raw = this.sqlite.prepare(
          'SELECT previous_handset_status AS status FROM repairs WHERE id=?',
        ).get(id) as { status: string };
        const restore = ['in_stock', 'reserved', 'defective', 'returned'].includes(raw.status)
          ? raw.status : 'returned';
        this.sqlite.prepare('UPDATE handsets SET status=?, updated_at=? WHERE id=?')
          .run(restore, ts, repair.handsetId);
        this.audit('handset_repair_finished', 'handset', repair.handsetId,
          `${repair.jobNo} -> ${restore}`);
      }
      this.audit('repair_updated', 'repair', id, `${repair.jobNo} -> ${input.status}`);
    })();
    return this.repairRow(id);
  }

  private userRow(id: string): AppUser {
    const row = this.sqlite.prepare(
      `SELECT id, username, display_name AS displayName, role, permissions,
              is_active AS isActive, COALESCE(last_login_at,'') AS lastLoginAt,
              created_at AS createdAt
       FROM users WHERE id=?`,
    ).get(id) as (Omit<AppUser, 'permissions' | 'isActive'> & {
      permissions: string; isActive: number;
    }) | undefined;
    if (!row) throw new Error('User not found.');
    let permissions: string[] = [];
    try { permissions = JSON.parse(row.permissions) as string[]; } catch { permissions = []; }
    return { ...row, permissions, isActive: row.isActive === 1 };
  }

  adminOverview(): AdminOverview {
    this.requireAdmin();
    const ids = this.sqlite.prepare(
      'SELECT id FROM users ORDER BY is_active DESC, role, display_name COLLATE NOCASE',
    ).all() as { id: string }[];
    const audit = this.sqlite.prepare(
      `SELECT a.id, COALESCE(u.display_name,'System') AS userName, a.action,
              a.entity_type AS entityType, a.details, a.created_at AS createdAt
       FROM audit_log a LEFT JOIN users u ON u.id=a.user_id
       ORDER BY a.created_at DESC LIMIT 100`,
    ).all() as AuditEntry[];
    return {
      users: ids.map((row) => this.userRow(row.id)),
      audit,
      currentUser: this.sessionUser,
    };
  }

  saveUser(input: UserInput): AppUser {
    this.requireAdmin();
    const username = input.username.trim().toLowerCase();
    const displayName = input.displayName.trim();
    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
      throw new Error('Username must be 3–40 letters, numbers, dots, dashes or underscores.');
    }
    if (displayName.length < 2) throw new Error('Display name is required.');
    const duplicate = this.sqlite.prepare(
      'SELECT id FROM users WHERE username=? AND id<>?',
    ).get(username, input.id ?? '');
    if (duplicate) throw new Error(`Username "${username}" already exists.`);
    const defaultPermissions: Record<UserRole, string[]> = {
      admin: ['all'],
      manager: ['dashboard', 'inventory', 'products', 'imei', 'sales', 'purchases', 'customers', 'suppliers', 'accounting', 'expenses', 'returns', 'warranty', 'reports'],
      cashier: ['dashboard', 'inventory', 'imei', 'sales', 'customers', 'expenses', 'returns', 'warranty'],
    };
    const permissions = input.permissions.length > 0 ? input.permissions : defaultPermissions[input.role];
    const ts = now();
    let userId = input.id ?? '';
    this.sqlite.transaction(() => {
      if (input.id) {
        const existing = this.userRow(input.id);
        if (existing.id === this.sessionUser?.id && (!input.isActive || input.role !== 'admin')) {
          throw new Error('You cannot deactivate or demote your own admin account.');
        }
        if (existing.role === 'admin' && input.role !== 'admin') {
          const admins = this.sqlite.prepare(
            "SELECT COUNT(*) AS count FROM users WHERE role='admin' AND is_active=1",
          ).get() as { count: number };
          if (admins.count <= 1) throw new Error('At least one active admin user is required.');
        }
        this.sqlite.prepare(
          `UPDATE users SET username=?, display_name=?, role=?, permissions=?, is_active=?, updated_at=?
           WHERE id=?`,
        ).run(username, displayName, input.role, JSON.stringify(permissions),
          input.isActive ? 1 : 0, ts, input.id);
        if (input.password) {
          if (input.password.length < 8) throw new Error('Password must be at least 8 characters.');
          const salt = randomBytes(16).toString('hex');
          const hash = scryptSync(input.password, salt, 64).toString('hex');
          this.sqlite.prepare('UPDATE users SET password_hash=?, password_salt=? WHERE id=?')
            .run(hash, salt, input.id);
        }
        this.audit('user_updated', 'user', input.id, `${username} (${input.role})`);
      } else {
        if (input.password.length < 8) throw new Error('Password must be at least 8 characters.');
        userId = randomUUID();
        const salt = randomBytes(16).toString('hex');
        const hash = scryptSync(input.password, salt, 64).toString('hex');
        this.sqlite.prepare(
          `INSERT INTO users(id,username,display_name,role,password_hash,password_salt,
             is_active,permissions,created_at,updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)`,
        ).run(userId, username, displayName, input.role, hash, salt,
          input.isActive ? 1 : 0, JSON.stringify(permissions), ts, ts);
        this.audit('user_created', 'user', userId, `${username} (${input.role})`);
      }
    })();
    return this.userRow(userId);
  }

  resetUserPassword(id: string, password: string): AppUser {
    this.requireAdmin();
    if (password.length < 8) throw new Error('Password must be at least 8 characters.');
    const user = this.userRow(id);
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, 64).toString('hex');
    this.sqlite.prepare(
      'UPDATE users SET password_hash=?, password_salt=?, updated_at=? WHERE id=?',
    ).run(hash, salt, now(), id);
    this.audit('user_password_reset', 'user', id, user.username);
    return this.userRow(id);
  }

  updateShopProfile(profile: ShopProfile): AppState {
    this.requireAdmin();
    if (profile.shopName.trim().length < 2) throw new Error('Shop name is required.');
    const clean: ShopProfile = {
      shopName: profile.shopName.trim(),
      ownerName: profile.ownerName.trim(),
      phone: profile.phone.trim(),
      address: profile.address.trim(),
      currency: 'PKR',
      timezone: 'Asia/Karachi',
      financialYearStart: profile.financialYearStart,
    };
    this.setSetting('shop_profile', JSON.stringify(clean));
    this.audit('settings_updated', 'shop', null, clean.shopName);
    return this.state();
  }

  changeOwnPassword(currentPassword: string, newPassword: string): AppState {
    this.requireAuth();
    if (newPassword.length < 8) throw new Error('New password must be at least 8 characters.');
    const row = this.sqlite.prepare('SELECT * FROM users WHERE id=?')
      .get(this.sessionUser!.id) as {
        password_hash: string; password_salt: string; username: string;
      };
    const candidate = scryptSync(currentPassword, row.password_salt, 64);
    const stored = Buffer.from(row.password_hash, 'hex');
    if (candidate.length !== stored.length || !timingSafeEqual(candidate, stored)) {
      throw new Error('Current password is incorrect.');
    }
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(newPassword, salt, 64).toString('hex');
    this.sqlite.prepare(
      'UPDATE users SET password_hash=?, password_salt=?, updated_at=? WHERE id=?',
    ).run(hash, salt, now(), this.sessionUser!.id);
    this.audit('password_changed', 'user', this.sessionUser!.id, row.username);
    return this.state();
  }

  backupOverview(): BackupOverview {
    this.requireAdmin();
    const rows = this.sqlite.prepare(
      `SELECT id, path, kind, size_bytes AS sizeBytes, validated, created_at AS createdAt
       FROM backups ORDER BY created_at DESC LIMIT 50`,
    ).all() as (Omit<BackupRecord, 'fileName' | 'validated'> & { validated: number })[];
    return {
      databasePath: this.databasePath,
      databaseSizeBytes: existsSync(this.databasePath) ? statSync(this.databasePath).size : 0,
      autoBackup: this.getSetting('auto_backup') === '1',
      lastBackupAt: rows[0]?.createdAt ?? '',
      backups: rows.map((row) => ({
        ...row, fileName: basename(row.path), validated: row.validated === 1,
      })),
    };
  }

  private validateBackupFile(path: string): { sizeBytes: number } {
    if (!existsSync(path)) throw new Error('Backup file does not exist.');
    const sizeBytes = statSync(path).size;
    if (sizeBytes < 1024) throw new Error('Backup file is too small to be a MobileLedger database.');
    let check: Database.Database | null = null;
    try {
      check = new Database(path, { readonly: true, fileMustExist: true });
      const integrity = check.pragma('integrity_check', { simple: true }) as string;
      if (integrity !== 'ok') throw new Error(`Backup integrity check failed: ${integrity}`);
      const tables = check.prepare(
        "SELECT name FROM sqlite_master WHERE type='table'",
      ).all() as { name: string }[];
      const names = new Set(tables.map((table) => table.name));
      for (const required of ['settings', 'users', 'products', 'handsets', 'sales', 'purchases', 'journal_entries']) {
        if (!names.has(required)) throw new Error(`Backup is missing the ${required} table.`);
      }
      const setup = check.prepare("SELECT value FROM settings WHERE key='setup_complete'")
        .get() as { value: string } | undefined;
      if (setup?.value !== '1') throw new Error('Backup does not contain a completed MobileLedger shop.');
    } finally {
      check?.close();
    }
    return { sizeBytes };
  }

  async createBackupAt(path: string, kind = 'manual'): Promise<BackupRecord> {
    this.requireAdmin();
    mkdirSync(dirname(path), { recursive: true });
    await this.sqlite.backup(path);
    const { sizeBytes } = this.validateBackupFile(path);
    const id = randomUUID();
    const ts = now();
    this.sqlite.prepare(
      'INSERT INTO backups(id,path,kind,size_bytes,validated,created_at) VALUES (?,?,?,?,1,?)',
    ).run(id, path, kind, sizeBytes, ts);
    this.setSetting('last_backup_date', today());
    this.audit('backup_created', 'backup', id, basename(path));
    return {
      id, path, fileName: basename(path), kind, sizeBytes, validated: true, createdAt: ts,
    };
  }

  async maybeAutoBackup(): Promise<BackupRecord | null> {
    if (!this.sessionUser || this.sessionUser.role !== 'admin') return null;
    if (this.getSetting('auto_backup') !== '1') return null;
    if (this.getSetting('last_backup_date') === today()) return null;
    const dir = join(dirname(this.databasePath), 'backups');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    return this.createBackupAt(join(dir, `mobileledger-auto-${stamp}.db`), 'automatic');
  }

  setAutoBackup(enabled: boolean): BackupOverview {
    this.requireAdmin();
    this.setSetting('auto_backup', enabled ? '1' : '0');
    this.audit('auto_backup_changed', 'backup', null, enabled ? 'enabled' : 'disabled');
    return this.backupOverview();
  }

  async restoreBackupFrom(path: string): Promise<AppState> {
    this.requireAdmin();
    this.validateBackupFile(path);
    const safetyDir = join(dirname(this.databasePath), 'backups');
    mkdirSync(safetyDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safetyPath = join(safetyDir, `mobileledger-before-restore-${stamp}.db`);
    await this.sqlite.backup(safetyPath);
    this.validateBackupFile(safetyPath);
    this.audit('restore_started', 'backup', null, basename(path));
    this.sqlite.close();
    try {
      copyFileSync(path, this.databasePath);
      this.sqlite = this.openDatabase(this.databasePath);
      this.db = drizzle(this.sqlite, { schema });
    } catch (error) {
      copyFileSync(safetyPath, this.databasePath);
      this.sqlite = this.openDatabase(this.databasePath);
      this.db = drizzle(this.sqlite, { schema });
      throw error;
    }
    this.sessionUser = null;
    return this.state();
  }

  globalSearch(query: string): SearchResult[] {
    this.requireAuth();
    const q = `%${query.trim()}%`;
    if (query.trim().length < 2) return [];
    const handsets = this.sqlite.prepare(
      `SELECT h.id, p.name || ' ' || p.model title, 'IMEI ' || COALESCE(h.imei1,'') || ' · ' || h.status subtitle
       FROM handsets h JOIN products p ON p.id=h.product_id
       WHERE h.imei1 LIKE ? OR h.imei2 LIKE ? OR h.serial_number LIKE ? OR p.name LIKE ? OR p.model LIKE ? LIMIT 6`,
    ).all(q, q, q, q, q) as { id: string; title: string; subtitle: string }[];
    const products = this.sqlite.prepare(
      `SELECT id, name || ' ' || model title, category subtitle FROM products WHERE name LIKE ? OR model LIKE ? OR barcode LIKE ? LIMIT 6`,
    ).all(q, q, q) as { id: string; title: string; subtitle: string }[];
    const customers = this.sqlite.prepare(
      `SELECT id, name title, phone subtitle FROM customers WHERE name LIKE ? OR phone LIKE ? LIMIT 4`,
    ).all(q, q) as { id: string; title: string; subtitle: string }[];
    const suppliers = this.sqlite.prepare(
      `SELECT id, name title, phone subtitle FROM suppliers WHERE name LIKE ? OR company LIKE ? OR phone LIKE ? LIMIT 4`,
    ).all(q, q, q) as { id: string; title: string; subtitle: string }[];
    return [
      ...handsets.map((r) => ({ kind: 'handset' as const, ...r })),
      ...products.map((r) => ({ kind: 'product' as const, ...r })),
      ...customers.map((r) => ({ kind: 'customer' as const, ...r })),
      ...suppliers.map((r) => ({ kind: 'supplier' as const, ...r })),
    ];
  }

  close() { this.sqlite.close(); }
}
