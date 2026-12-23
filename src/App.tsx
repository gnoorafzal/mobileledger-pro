import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowLeftRight, BarChart3, Bell, Boxes, Calculator, ChevronDown, ChevronLeft, ChevronRight,
  CircleDollarSign, ClipboardList, DatabaseBackup, LayoutDashboard, LogOut, Moon, Package,
  Plus, Receipt, ScanBarcode, Search, Settings, ShieldCheck, ShoppingCart, Smartphone,
  Sun, Truck, UserRound, Users, Wallet, Wrench, X, type LucideIcon,
} from 'lucide-react';
import { api, isDesktop } from './lib/api';
import { formatDate, formatPkr, rupeesToPaisa } from './lib/format';
import type { AppState, DashboardSummary, SearchResult, SetupInput } from './lib/types';
import { InventoryPage, ProductsPage } from './components/Catalogue';
import { ImeiPage } from './components/Handsets';
import { PurchasesPage, SuppliersPage } from './components/Purchases';
import { CustomersPage, SalesPage } from './components/Sales';
import { AccountingPage } from './components/Accounting';
import { ExpensesPage, ReturnsPage } from './components/ExpensesReturns';
import { ReportsPage, WarrantyPage } from './components/ReportsWarranty';
import { BackupPage, SettingsPage, UsersPage } from './components/AdminPages';

type PageId =
  | 'dashboard' | 'inventory' | 'products' | 'imei' | 'sales' | 'purchases' | 'customers'
  | 'suppliers' | 'accounting' | 'expenses' | 'returns' | 'warranty' | 'reports' | 'users'
  | 'backup' | 'settings';

interface NavItem { id: PageId; label: string; icon: LucideIcon; stage: number }
const NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, stage: 1 },
  { id: 'inventory', label: 'Inventory', icon: Boxes, stage: 2 },
  { id: 'products', label: 'Products & Models', icon: Smartphone, stage: 2 },
  { id: 'imei', label: 'IMEI Management', icon: ScanBarcode, stage: 3 },
  { id: 'sales', label: 'Sales & POS', icon: ShoppingCart, stage: 5 },
  { id: 'purchases', label: 'Purchases', icon: Truck, stage: 4 },
  { id: 'customers', label: 'Customers', icon: Users, stage: 5 },
  { id: 'suppliers', label: 'Suppliers', icon: ClipboardList, stage: 4 },
  { id: 'accounting', label: 'Accounting', icon: Calculator, stage: 7 },
  { id: 'expenses', label: 'Expenses', icon: Receipt, stage: 8 },
  { id: 'returns', label: 'Returns & Exchanges', icon: ArrowLeftRight, stage: 8 },
  { id: 'warranty', label: 'Warranty & Repairs', icon: Wrench, stage: 9 },
  { id: 'reports', label: 'Reports', icon: BarChart3, stage: 9 },
  { id: 'users', label: 'Users & Permissions', icon: ShieldCheck, stage: 10 },
  { id: 'backup', label: 'Backup & Restore', icon: DatabaseBackup, stage: 10 },
  { id: 'settings', label: 'Settings', icon: Settings, stage: 10 },
];

interface ModuleMeta {
  description: string;
  action: string;
  columns: string[];
  empty: string;
  features: string[];
}
const MODULES: Record<Exclude<PageId, 'dashboard'>, ModuleMeta> = {
  inventory: { description: 'Every handset and accessory, tracked from purchase to sale.', action: 'Add Stock', columns: ['Product', 'IMEI / SKU', 'Status', 'Purchase Cost', 'Selling Price'], empty: 'No stock yet. Purchased handsets and accessories will appear here.', features: ['In stock / reserved / sold / defective', 'Inventory purchase & selling value', 'Low-stock alerts for accessories'] },
  products: { description: 'Brands, models, variants and accessory catalogue.', action: 'Add Product', columns: ['Brand', 'Product / Model', 'Variant', 'Category', 'Status'], empty: 'No products yet. Your brand and model catalogue will appear here.', features: ['Apple, Samsung, Xiaomi and custom brands', 'RAM, storage, colour and condition', 'Barcode and warranty information'] },
  imei: { description: 'Search any IMEI to see its complete purchase, stock, sale and return history.', action: 'Register Handset', columns: ['IMEI', 'Product', 'Status', 'Supplier', 'Purchase Date'], empty: 'No handsets registered yet. Duplicate IMEIs are blocked by the database.', features: ['Unique IMEI 1 + IMEI 2 registry', 'Full handset history', 'Sold handsets cannot be sold again'] },
  sales: { description: 'Fast POS for mobiles and accessories, cash or credit.', action: 'New Sale', columns: ['Invoice', 'Customer', 'Items', 'Total', 'Balance'], empty: 'No sales yet. Completed POS invoices will appear here.', features: ['Search by name, model, IMEI or barcode', 'Cash, bank, Easypaisa, JazzCash, card', 'Printable invoice and actual profit'] },
  purchases: { description: 'Supplier purchases with IMEI entry and partial payments.', action: 'Add Purchase', columns: ['Invoice', 'Supplier', 'Items', 'Total', 'Balance'], empty: 'No purchases yet. Supplier invoices will appear here.', features: ['Multiple products and IMEIs per invoice', 'Discounts, extra costs and taxes', 'Inventory, ledger and accounts update together'] },
  customers: { description: 'Customer balances, purchase history, payments and ledgers.', action: 'Add Customer', columns: ['Customer', 'Phone', 'Total Purchases', 'Payments', 'Balance'], empty: 'No customers yet. Customer records and ledgers will appear here.', features: ['Opening balance and optional CNIC', 'Receive payment against invoices', 'Complete customer ledger'] },
  suppliers: { description: 'Supplier payables, purchase history, payments and ledgers.', action: 'Add Supplier', columns: ['Supplier', 'Company', 'Total Purchases', 'Payments', 'Payable'], empty: 'No suppliers yet. Supplier records and ledgers will appear here.', features: ['Full and partial payments', 'Purchase returns', 'Complete supplier ledger'] },
  accounting: { description: 'Genuine double-entry accounting. Every transaction posts balanced journal entries.', action: 'Journal Voucher', columns: ['Account', 'Type', 'Debit', 'Credit', 'Balance'], empty: 'Opening balances and posted entries will appear here.', features: ['Chart of accounts and general ledger', 'Cash book, bank book, trial balance', 'Profit & loss, balance sheet, cash flow'] },
  expenses: { description: 'Daily shop expenses by category, with receipts and monthly reports.', action: 'Add Expense', columns: ['Date', 'Category', 'Description', 'Method', 'Amount'], empty: 'No expenses yet. Rent, electricity, salary and other costs will appear here.', features: ['Shop rent, electricity, internet, salary', 'Payment method and receipt attachment', 'Monthly expense reports'] },
  returns: { description: 'Sale returns, purchase returns, exchanges and refunds with full history.', action: 'New Return', columns: ['Return No.', 'Type', 'Party', 'Amount', 'Status'], empty: 'No returns or exchanges yet.', features: ['Full and partial returns', 'Exchange tracks both handsets', 'Defective units never auto-return to sellable stock'] },
  warranty: { description: 'Warranty tracking and repair jobs by IMEI.', action: 'New Repair Job', columns: ['Job / IMEI', 'Customer', 'Problem / Provider', 'Status', 'Date'], empty: 'No warranty or repair records yet.', features: ['Warranty provider and expiry', 'Technician, cost and delivery date', 'Repair status tracking'] },
  reports: { description: 'Sales, profit, inventory, ledger and financial reports with PDF, Excel and print.', action: 'Generate Report', columns: ['Report', 'Period', 'Generated', 'Format', 'Status'], empty: 'No reports generated yet.', features: ['Daily and monthly sales and profit', 'Stock valuation and IMEI reports', 'Trial balance, P&L, balance sheet, cash flow'] },
  users: { description: 'Staff accounts, roles and permissions for your shop.', action: 'Add User', columns: ['User', 'Username', 'Role', 'Status', 'Last Login'], empty: 'Only the admin account exists so far.', features: ['Admin, manager and cashier roles', 'Module-level permissions', 'Audit log of important actions'] },
  backup: { description: 'Automatic and manual local backups, USB backup and safe restore.', action: 'Backup Now', columns: ['Backup', 'Type', 'Size', 'Validated', 'Created'], empty: 'No backups yet. Backups are stored locally; restore never overwrites an unvalidated database.', features: ['Automatic local backups', 'USB backup and backup history', 'Validated restore and crash recovery'] },
  settings: { description: 'Shop profile, currency, financial year and appearance.', action: 'Save Settings', columns: ['Setting', 'Value'], empty: '', features: ['PKR and Asia/Karachi by default', 'Light and dark theme', 'Financial year management'] },
};

function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/^Error invoking remote method '[^']+': Error: /, '');
}

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-sm">
        <Smartphone size={21} strokeWidth={2.2} />
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className="truncate text-[15px] font-bold tracking-tight text-white">MobileLedger <span className="text-blue-300">Pro</span></div>
          <div className="truncate text-[11px] text-slate-400">Mobile retail ERP</div>
        </div>
      )}
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-slate-200">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-blue-950';

function defaultFinancialYearStart(): string {
  const now = new Date();
  const year = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return `${year}-07-01`;
}

function SetupWizard({ onDone }: { onDone: (state: AppState) => void }) {
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    shopName: '', ownerName: '', phone: '', address: '', currency: 'PKR',
    financialYearStart: defaultFinancialYearStart(), adminUsername: 'admin',
    adminPassword: '', confirmPassword: '', openingCash: '', openingBank: '',
  });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const steps = ['Shop Details', 'Admin Account', 'Opening Balances'];
  function next() {
    setError('');
    if (step === 0 && (form.shopName.trim().length < 2 || form.ownerName.trim().length < 2)) {
      setError('Please enter the shop name and owner name.'); return;
    }
    if (step === 1) {
      if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(form.adminUsername.trim())) { setError('Username must be 3–40 letters, numbers, dots, dashes or underscores.'); return; }
      if (form.adminPassword.length < 8) { setError('Password must be at least 8 characters.'); return; }
      if (form.adminPassword !== form.confirmPassword) { setError('Passwords do not match.'); return; }
    }
    setStep((value) => Math.min(2, value + 1));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step < 2) { next(); return; }
    setBusy(true); setError('');
    const input: SetupInput = {
      shopName: form.shopName.trim(), ownerName: form.ownerName.trim(), phone: form.phone.trim(),
      address: form.address.trim(), currency: form.currency, financialYearStart: form.financialYearStart,
      adminUsername: form.adminUsername.trim(), adminPassword: form.adminPassword,
      openingCashPaisa: rupeesToPaisa(form.openingCash), openingBankPaisa: rupeesToPaisa(form.openingBank),
    };
    try { onDone(await api.completeSetup(input)); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <div className="grid min-h-full lg:grid-cols-[minmax(380px,44%)_1fr]">
      <section className="flex flex-col justify-between bg-[#172554] p-8 text-white lg:p-12">
        <Logo />
        <div className="py-14">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-blue-300">Welcome to MobileLedger Pro</p>
          <h1 className="max-w-xl text-4xl font-bold leading-tight tracking-tight lg:text-5xl">Smart Business Management for Mobile Retailers.</h1>
          <p className="mt-5 max-w-lg text-[15px] leading-7 text-slate-300">
            IMEI-level inventory, purchases, POS sales, customer and supplier ledgers, real profit and complete accounting — offline, on your own computer.
          </p>
          <div className="mt-9 grid max-w-lg gap-3 text-sm text-slate-200">
            {['Every handset tracked by IMEI', 'Actual profit from actual purchase cost', 'Double-entry accounts that always balance', 'Your data stays in your shop'].map((item) => (
              <div key={item} className="flex items-center gap-3"><span className="grid h-6 w-6 place-items-center rounded-full bg-blue-600/25 text-blue-300"><ShieldCheck size={14} /></span>{item}</div>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-400">{isDesktop ? 'Data is stored locally in SQLite on this computer.' : 'Browser preview: data is kept in this browser. The Windows app uses local SQLite.'}</p>
      </section>

      <section className="flex items-center justify-center bg-[#F8FAFC] p-6 dark:bg-slate-950 lg:p-12">
        <form onSubmit={submit} className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-7 flex items-center gap-2">
            {steps.map((label, index) => (
              <div key={label} className="flex flex-1 items-center gap-2">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${index <= step ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>{index + 1}</span>
                <span className={`hidden text-xs font-semibold sm:block ${index === step ? 'text-slate-900 dark:text-white' : 'text-slate-500'}`}>{label}</span>
                {index < steps.length - 1 && <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />}
              </div>
            ))}
          </div>

          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Field label="Shop Name"><input className={inputClass} value={form.shopName} onChange={set('shopName')} placeholder="e.g. Noor Mobile Centre" autoFocus /></Field></div>
              <Field label="Owner Name"><input className={inputClass} value={form.ownerName} onChange={set('ownerName')} placeholder="Owner full name" /></Field>
              <Field label="Phone Number"><input className={inputClass} value={form.phone} onChange={set('phone')} placeholder="03xx-xxxxxxx" /></Field>
              <div className="sm:col-span-2"><Field label="Shop Address"><textarea className={inputClass} rows={2} value={form.address} onChange={set('address')} placeholder="Market, city" /></Field></div>
              <Field label="Currency"><select className={inputClass} value={form.currency} onChange={set('currency')}><option value="PKR">PKR — Pakistani Rupee</option></select></Field>
              <Field label="Financial Year Start"><input type="date" className={inputClass} value={form.financialYearStart} onChange={set('financialYearStart')} /></Field>
            </div>
          )}
          {step === 1 && (
            <div className="grid gap-4">
              <Field label="Admin Username"><input className={inputClass} value={form.adminUsername} onChange={set('adminUsername')} autoComplete="username" /></Field>
              <Field label="Admin Password" hint="At least 8 characters. Stored only as a secure hash on this computer.">
                <input type="password" className={inputClass} value={form.adminPassword} onChange={set('adminPassword')} autoComplete="new-password" />
              </Field>
              <Field label="Confirm Password"><input type="password" className={inputClass} value={form.confirmPassword} onChange={set('confirmPassword')} autoComplete="new-password" /></Field>
            </div>
          )}
          {step === 2 && (
            <div className="grid gap-4">
              <p className="rounded-lg bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-900 dark:bg-blue-950 dark:text-blue-100">
                Enter the cash and bank balance your shop starts with today. These become your opening journal entry against Owner Capital. Leave blank for zero.
              </p>
              <Field label="Opening Cash in Hand (PKR)"><input inputMode="decimal" className={`${inputClass} tnum`} value={form.openingCash} onChange={set('openingCash')} placeholder="0" /></Field>
              <Field label="Opening Bank Balance (PKR)"><input inputMode="decimal" className={`${inputClass} tnum`} value={form.openingBank} onChange={set('openingBank')} placeholder="0" /></Field>
              <div className="rounded-lg border border-slate-200 p-4 text-sm dark:border-slate-800">
                <div className="flex justify-between py-1"><span className="text-slate-500">Shop</span><strong>{form.shopName || '—'}</strong></div>
                <div className="flex justify-between py-1"><span className="text-slate-500">Owner</span><strong>{form.ownerName || '—'}</strong></div>
                <div className="flex justify-between py-1"><span className="text-slate-500">Admin</span><strong>{form.adminUsername}</strong></div>
                <div className="flex justify-between py-1"><span className="text-slate-500">Opening total</span><strong className="tnum">{formatPkr(rupeesToPaisa(form.openingCash) + rupeesToPaisa(form.openingBank))}</strong></div>
              </div>
            </div>
          )}

          {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
          <div className="mt-7 flex items-center justify-between gap-3">
            <button type="button" disabled={step === 0 || busy} onClick={() => setStep((v) => Math.max(0, v - 1))} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-40 dark:border-slate-700">Back</button>
            <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50">
              {busy ? 'Creating your shop…' : step < 2 ? 'Continue' : 'Create Shop & Open Dashboard'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function Login({ state, onDone }: { state: AppState; onDone: (state: AppState) => void }) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try { onDone(await api.login(username, password)); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return (
    <div className="grid min-h-full place-items-center bg-[#172554] p-6">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl dark:bg-slate-900">
        <div className="mb-7 rounded-xl bg-[#172554] p-4"><Logo /></div>
        <h1 className="text-xl font-bold">{state.shop?.shopName ?? 'MobileLedger Pro'}</h1>
        <p className="mt-1 text-sm text-slate-500">Sign in to continue. No internet needed.</p>
        <div className="mt-6 grid gap-4">
          <Field label="Username"><input className={inputClass} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus /></Field>
          <Field label="Password"><input type="password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
        </div>
        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <button disabled={busy} className="mt-6 w-full rounded-lg bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Signing in…' : 'Sign In'}</button>
      </form>
    </div>
  );
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900 ${className}`}>{children}</section>;
}

function StatCard({ label, value, icon: Icon, tone }: { label: string; value: string; icon: LucideIcon; tone: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="tnum mt-2 truncate text-xl font-bold tracking-tight text-slate-900 dark:text-white">{value}</p>
        </div>
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${tone}`}><Icon size={18} /></span>
      </div>
    </Card>
  );
}

function EmptyRow({ text }: { text: string }) {
  return <div className="px-5 py-8 text-center text-sm text-slate-500">{text}</div>;
}

function Dashboard({ summary, range, setRange, navigate }: {
  summary: DashboardSummary; range: string; setRange: (range: string) => void; navigate: (page: PageId) => void;
}) {
  const maxMonthly = Math.max(1, ...summary.monthly.flatMap((m) => [m.salesPaisa, m.purchasesPaisa]));
  const maxExpense = Math.max(1, ...summary.expenseBreakdown.map((e) => e.amountPaisa));
  const ranges: [string, string][] = [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This Week'], ['month', 'This Month'], ['year', 'This Year']];
  const cards = [
    { label: 'Sales', value: formatPkr(summary.todaySalesPaisa), icon: ShoppingCart, tone: 'bg-blue-50 text-blue-600 dark:bg-blue-950' },
    { label: 'Purchases', value: formatPkr(summary.todayPurchasesPaisa), icon: Truck, tone: 'bg-violet-50 text-violet-600 dark:bg-violet-950' },
    { label: 'Gross Profit', value: formatPkr(summary.todayGrossProfitPaisa), icon: CircleDollarSign, tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950' },
    { label: 'Net Profit', value: formatPkr(summary.todayNetProfitPaisa), icon: Wallet, tone: 'bg-teal-50 text-teal-600 dark:bg-teal-950' },
    { label: 'Expenses', value: formatPkr(summary.totalExpensesPaisa), icon: Receipt, tone: 'bg-amber-50 text-amber-600 dark:bg-amber-950' },
    { label: 'Cash in Hand', value: formatPkr(summary.cashInHandPaisa), icon: Wallet, tone: 'bg-sky-50 text-sky-600 dark:bg-sky-950' },
    { label: 'Bank Balance', value: formatPkr(summary.bankBalancePaisa), icon: Calculator, tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950' },
    { label: 'Customer Receivables', value: formatPkr(summary.customerReceivablesPaisa), icon: Users, tone: 'bg-rose-50 text-rose-600 dark:bg-rose-950' },
    { label: 'Supplier Payables', value: formatPkr(summary.supplierPayablesPaisa), icon: ClipboardList, tone: 'bg-orange-50 text-orange-600 dark:bg-orange-950' },
  ];
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Business Overview</h2>
          <p className="text-sm text-slate-500">Real figures from your local database. A fresh shop correctly starts at zero.</p>
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {ranges.map(([value, label]) => (
            <button key={value} onClick={() => setRange(value)} className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${range === value ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{label}</button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        {cards.map((card) => <StatCard key={card.label} {...card} />)}
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="font-bold">Inventory Summary</h3><p className="text-sm text-slate-500">Handsets by status and stock value.</p></div>
          <button onClick={() => navigate('inventory')} className="text-sm font-semibold text-blue-600 hover:text-blue-700">Open Inventory</button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-7">
          {[
            ['Total Mobiles', summary.inventory.total], ['Available', summary.inventory.available],
            ['Sold', summary.inventory.sold], ['Reserved', summary.inventory.reserved],
            ['Defective', summary.inventory.defective],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
              <p className="text-xs font-semibold text-slate-500">{label}</p>
              <p className="tnum mt-1 text-lg font-bold">{value}</p>
            </div>
          ))}
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60"><p className="text-xs font-semibold text-slate-500">Purchase Value</p><p className="tnum mt-1 truncate text-base font-bold">{formatPkr(summary.inventory.purchaseValuePaisa)}</p></div>
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60"><p className="text-xs font-semibold text-slate-500">Est. Selling Value</p><p className="tnum mt-1 truncate text-base font-bold">{formatPkr(summary.inventory.estimatedSellingValuePaisa)}</p></div>
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="flex items-center justify-between">
            <div><h3 className="font-bold">Sales vs Purchases</h3><p className="text-sm text-slate-500">Last six months, from posted invoices.</p></div>
            <div className="flex gap-4 text-xs font-semibold text-slate-500"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-blue-600" />Sales</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-slate-300" />Purchases</span></div>
          </div>
          <div className="mt-6 grid h-52 grid-cols-6 items-end gap-3 border-b border-slate-200 pb-0 dark:border-slate-800">
            {summary.monthly.map((month) => (
              <div key={month.month} className="flex h-full flex-col items-center justify-end gap-2">
                <div className="flex h-40 items-end gap-1.5">
                  <div title={`Sales ${formatPkr(month.salesPaisa)}`} className="w-5 rounded-t bg-blue-600" style={{ height: `${Math.max(2, (month.salesPaisa / maxMonthly) * 100)}%` }} />
                  <div title={`Purchases ${formatPkr(month.purchasesPaisa)}`} className="w-5 rounded-t bg-slate-300 dark:bg-slate-600" style={{ height: `${Math.max(2, (month.purchasesPaisa / maxMonthly) * 100)}%` }} />
                </div>
                <span className="text-xs font-medium text-slate-500">{new Date(`${month.month}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short' })}</span>
              </div>
            ))}
          </div>
          <p className="tnum mt-3 text-sm text-slate-500">Six-month gross profit: <strong className="text-slate-900 dark:text-white">{formatPkr(summary.monthly.reduce((sum, m) => sum + m.profitPaisa, 0))}</strong></p>
        </Card>

        <Card className="p-5">
          <h3 className="font-bold">Expenses Breakdown</h3>
          <p className="text-sm text-slate-500">Selected period by category.</p>
          {summary.expenseBreakdown.length === 0 ? <EmptyRow text="No expenses in this period." /> : (
            <div className="mt-5 grid gap-4">
              {summary.expenseBreakdown.map((item) => (
                <div key={item.category}>
                  <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{item.category}</span><span className="tnum font-semibold">{formatPkr(item.amountPaisa)}</span></div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-amber-500" style={{ width: `${(item.amountPaisa / maxExpense) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-800">
            <h4 className="text-sm font-bold">Best Selling Brands</h4>
            {summary.bestBrands.length === 0 ? <p className="mt-2 text-sm text-slate-500">Brand sales will rank here after your first sale.</p> :
              summary.bestBrands.map((brand) => <div key={brand.brand} className="mt-2 flex justify-between text-sm"><span>{brand.brand}</span><strong className="tnum">{brand.units} units</strong></div>)}
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800"><h3 className="font-bold">Recent Sales</h3><button onClick={() => navigate('sales')} className="text-sm font-semibold text-blue-600">View all</button></div>
          {summary.recentSales.length === 0 ? <EmptyRow text="No sales yet." /> : summary.recentSales.map((sale) => (
            <div key={sale.id} className="flex items-center justify-between border-b border-slate-50 px-5 py-3 text-sm last:border-0 dark:border-slate-800/60">
              <div><p className="font-semibold">{sale.invoiceNo}</p><p className="text-slate-500">{sale.customer} · {formatDate(sale.date)}</p></div>
              <strong className="tnum">{formatPkr(sale.totalPaisa)}</strong>
            </div>
          ))}
        </Card>
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800"><h3 className="font-bold">Recent Purchases</h3><button onClick={() => navigate('purchases')} className="text-sm font-semibold text-blue-600">View all</button></div>
          {summary.recentPurchases.length === 0 ? <EmptyRow text="No purchases yet." /> : summary.recentPurchases.map((purchase) => (
            <div key={purchase.id} className="flex items-center justify-between border-b border-slate-50 px-5 py-3 text-sm last:border-0 dark:border-slate-800/60">
              <div><p className="font-semibold">{purchase.invoiceNo}</p><p className="text-slate-500">{purchase.supplier} · {formatDate(purchase.date)}</p></div>
              <strong className="tnum">{formatPkr(purchase.totalPaisa)}</strong>
            </div>
          ))}
        </Card>
        <Card>
          <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800"><h3 className="font-bold">Low Stock Alerts</h3></div>
          {summary.lowStock.length === 0 ? <EmptyRow text="No low-stock accessories." /> : summary.lowStock.map((item) => (
            <div key={item.product} className="flex justify-between px-5 py-3 text-sm"><span>{item.product}</span><strong className="tnum text-amber-600">{item.quantity} left</strong></div>
          ))}
        </Card>
        <Card>
          <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800"><h3 className="font-bold">Outstanding Customer Balances</h3></div>
          {summary.outstandingCustomers.length === 0 ? <EmptyRow text="No customer balances outstanding." /> : summary.outstandingCustomers.map((item) => (
            <div key={item.customer} className="flex justify-between px-5 py-3 text-sm"><span>{item.customer}</span><strong className="tnum text-red-600">{formatPkr(item.balancePaisa)}</strong></div>
          ))}
        </Card>
      </div>
    </div>
  );
}

function StageModal({ page, onClose }: { page: PageId; onClose: () => void }) {
  const nav = NAV.find((item) => item.id === page)!;
  const meta = page === 'dashboard' ? null : MODULES[page];
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-wide text-blue-600">Stage {nav.stage}</p><h3 className="mt-1 text-lg font-bold">{nav.label}</h3></div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
        </div>
        <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
          This module's database tables and page are ready. Its working forms and transactions are built and tested in Stage {nav.stage}, so nothing here pretends to save data before it really does.
        </p>
        {meta && <ul className="mt-4 grid gap-2 text-sm">{meta.features.map((feature) => <li key={feature} className="flex gap-2"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-600" />{feature}</li>)}</ul>}
        <button onClick={onClose} className="mt-6 w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">Understood</button>
      </div>
    </div>
  );
}

function ModulePage({ page, state, summary, onTheme }: {
  page: Exclude<PageId, 'dashboard'>; state: AppState; summary: DashboardSummary;
  onTheme: (theme: 'light' | 'dark') => void;
}) {
  const nav = NAV.find((item) => item.id === page)!;
  const meta = MODULES[page];
  const [modal, setModal] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searched, setSearched] = useState(false);

  async function runSearch(event: FormEvent) {
    event.preventDefault();
    setResults(await api.globalSearch(query));
    setSearched(true);
  }

  const kpis: [string, string][] = (() => {
    if (page === 'inventory' || page === 'imei') return [
      ['Total Handsets', String(summary.inventory.total)], ['Available', String(summary.inventory.available)],
      ['Sold', String(summary.inventory.sold)], ['Stock Purchase Value', formatPkr(summary.inventory.purchaseValuePaisa)],
    ];
    if (page === 'accounting') return [
      ['Cash in Hand', formatPkr(summary.cashInHandPaisa)], ['Bank Balance', formatPkr(summary.bankBalancePaisa)],
      ['Receivables', formatPkr(summary.customerReceivablesPaisa)], ['Payables', formatPkr(summary.supplierPayablesPaisa)],
    ];
    if (page === 'sales') return [['Sales (period)', formatPkr(summary.todaySalesPaisa)], ['Gross Profit', formatPkr(summary.todayGrossProfitPaisa)], ['Receivables', formatPkr(summary.customerReceivablesPaisa)], ['Recent Invoices', String(summary.recentSales.length)]];
    if (page === 'purchases' || page === 'suppliers') return [['Purchases (period)', formatPkr(summary.todayPurchasesPaisa)], ['Supplier Payables', formatPkr(summary.supplierPayablesPaisa)], ['Recent Purchases', String(summary.recentPurchases.length)], ['Stock Value', formatPkr(summary.inventory.purchaseValuePaisa)]];
    if (page === 'expenses') return [['Expenses (period)', formatPkr(summary.totalExpensesPaisa)], ['Categories Used', String(summary.expenseBreakdown.length)], ['Cash in Hand', formatPkr(summary.cashInHandPaisa)], ['Bank Balance', formatPkr(summary.bankBalancePaisa)]];
    if (page === 'customers') return [['Receivables', formatPkr(summary.customerReceivablesPaisa)], ['Outstanding Customers', String(summary.outstandingCustomers.length)], ['Sales (period)', formatPkr(summary.todaySalesPaisa)], ['Recent Invoices', String(summary.recentSales.length)]];
    return meta.features.slice(0, 3).map((feature, index) => [`Included ${index + 1}`, feature] as [string, string])
      .concat([['Build Stage', `Stage ${nav.stage}`]]);
  })();

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2"><h2 className="text-xl font-bold tracking-tight">{nav.label}</h2><span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">Stage {nav.stage}</span></div>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">{meta.description}</p>
        </div>
        {page !== 'settings' && (
          <button onClick={() => setModal(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"><Plus size={17} />{meta.action}</button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(([label, value]) => (
          <Card key={label} className="p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="tnum mt-2 text-lg font-bold leading-snug">{value}</p></Card>
        ))}
      </div>

      {(page === 'imei' || page === 'customers' || page === 'suppliers' || page === 'products') && (
        <Card className="p-5">
          <h3 className="font-bold">{page === 'imei' ? 'IMEI Search' : 'Search Records'}</h3>
          <p className="mt-1 text-sm text-slate-500">Searches the real local database across handsets, products, customers and suppliers.</p>
          <form onSubmit={runSearch} className="mt-4 flex gap-2">
            <div className="relative flex-1"><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={page === 'imei' ? 'Enter IMEI, serial, model…' : 'Search name, phone, model…'} className={`${inputClass} pl-10`} />
            </div>
            <button className="rounded-lg bg-[#172554] px-4 text-sm font-semibold text-white">Search</button>
          </form>
          {searched && (results.length === 0
            ? <p className="mt-4 text-sm text-slate-500">No matching records found.</p>
            : <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">{results.map((result) => (
              <div key={`${result.kind}-${result.id}`} className="flex justify-between py-3 text-sm"><div><p className="font-semibold">{result.title}</p><p className="text-slate-500">{result.subtitle}</p></div><span className="text-xs font-bold uppercase text-blue-600">{result.kind}</span></div>
            ))}</div>)}
        </Card>
      )}

      {page === 'settings' ? (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card className="p-5">
            <h3 className="font-bold">Shop Profile</h3>
            <dl className="mt-4 grid gap-3 text-sm">
              {[['Shop Name', state.shop?.shopName], ['Owner', state.shop?.ownerName], ['Phone', state.shop?.phone || '—'],
                ['Address', state.shop?.address || '—'], ['Currency', state.shop?.currency], ['Time Zone', state.shop?.timezone],
                ['Financial Year Start', state.shop ? formatDate(state.shop.financialYearStart) : '—'],
                ['Storage', state.storage === 'sqlite' ? 'Local SQLite (Windows AppData)' : 'Browser preview storage'],
              ].map(([label, value]) => <div key={label} className="flex justify-between gap-6 border-b border-slate-50 pb-2 last:border-0 dark:border-slate-800"><dt className="text-slate-500">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>)}
            </dl>
          </Card>
          <Card className="p-5">
            <h3 className="font-bold">Appearance</h3>
            <p className="mt-1 text-sm text-slate-500">Theme is saved in your local database.</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button onClick={() => onTheme('light')} className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-semibold ${state.theme === 'light' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950' : 'border-slate-200 dark:border-slate-800'}`}><Sun size={17} />Light</button>
              <button onClick={() => onTheme('dark')} className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-semibold ${state.theme === 'dark' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950' : 'border-slate-200 dark:border-slate-800'}`}><Moon size={17} />Dark</button>
            </div>
          </Card>
        </div>
      ) : page === 'users' ? (
        <Card>
          <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800"><h3 className="font-bold">Current User</h3></div>
          <div className="flex items-center gap-4 px-5 py-4">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950"><UserRound size={20} /></span>
            <div><p className="font-semibold">{state.user?.displayName}</p><p className="text-sm text-slate-500">@{state.user?.username} · {state.user?.role} · Active</p></div>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <h3 className="font-bold">{nav.label} Records</h3>
            <span className="text-sm text-slate-500">Search, filters, sorting and pagination arrive with Stage {nav.stage} transactions.</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">{meta.columns.map((column) => <th key={column} className="px-5 py-3 font-semibold">{column}</th>)}</tr></thead>
              <tbody><tr><td colSpan={meta.columns.length}><EmptyRow text={meta.empty} /></td></tr></tbody>
            </table>
          </div>
        </Card>
      )}

      <Card className="p-5">
        <h3 className="font-bold">What this module includes</h3>
        <div className="mt-3 grid gap-2 text-sm text-slate-600 dark:text-slate-300 md:grid-cols-3">
          {meta.features.map((feature) => <div key={feature} className="flex gap-2"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-600" />{feature}</div>)}
        </div>
      </Card>
      {modal && <StageModal page={page} onClose={() => setModal(false)} />}
    </div>
  );
}

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [page, setPage] = useState<PageId>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [range, setRange] = useState('today');
  const [loadError, setLoadError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menu, setMenu] = useState<'quick' | 'alerts' | 'profile' | null>(null);
  const searchTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    api.getState().then(setState).catch((err) => setLoadError(errorMessage(err)));
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', state?.theme === 'dark');
  }, [state?.theme]);

  useEffect(() => {
    if (state?.authenticated) {
      api.getDashboard(range).then(setSummary).catch((err) => setLoadError(errorMessage(err)));
    }
  }, [state?.authenticated, range]);

  const currentNav = useMemo(() => NAV.find((item) => item.id === page)!, [page]);
  const alertCount = (summary?.lowStock.length ?? 0) + (summary?.outstandingCustomers.length ?? 0);

  function onSearch(value: string) {
    setSearchQuery(value);
    window.clearTimeout(searchTimer.current);
    if (value.trim().length < 2) { setSearchResults([]); setSearchOpen(false); return; }
    searchTimer.current = window.setTimeout(() => {
      api.globalSearch(value).then((results) => { setSearchResults(results); setSearchOpen(true); }).catch(() => setSearchResults([]));
    }, 250);
  }

  function refreshSummary() {
    api.getDashboard(range).then(setSummary).catch((err) => setLoadError(errorMessage(err)));
  }

  async function changeTheme(theme: 'light' | 'dark') {
    const next = await api.setTheme(theme);
    setState((current) => current ? { ...next, authenticated: true, user: current.user } : next);
  }

  if (loadError) return <div className="grid min-h-full place-items-center p-6"><Card className="max-w-md p-6"><h1 className="font-bold text-red-600">MobileLedger Pro could not start</h1><p className="mt-2 text-sm text-slate-600">{loadError}</p></Card></div>;
  if (!state) return <div className="grid min-h-full place-items-center bg-[#172554] text-white"><div className="text-center"><Logo /><p className="mt-5 text-sm text-slate-300">Opening your shop…</p></div></div>;
  if (!state.setupComplete) return <SetupWizard onDone={setState} />;
  if (!state.authenticated) return <Login state={state} onDone={setState} />;
  if (!summary) return <div className="grid min-h-full place-items-center bg-[#F8FAFC] dark:bg-slate-950"><p className="text-sm font-medium text-slate-500">Loading dashboard…</p></div>;

  return (
    <div className="flex h-full bg-[#F8FAFC] text-slate-900 dark:bg-slate-950 dark:text-white">
      <aside className={`flex shrink-0 flex-col bg-[#172554] text-white transition-all ${collapsed ? 'w-[76px]' : 'w-[248px]'}`}>
        <div className="flex h-[68px] items-center justify-between border-b border-white/10 px-4">
          <Logo compact={collapsed} />
          <button onClick={() => setCollapsed((v) => !v)} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10">
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <div className="grid gap-1">
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = page === item.id;
              return (
                <button key={item.id} onClick={() => setPage(item.id)} title={collapsed ? item.label : undefined}
                  className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13.5px] font-medium transition ${active ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-white/[0.07] hover:text-white'} ${collapsed ? 'justify-center px-0' : ''}`}>
                  {active && <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r bg-blue-300" />}
                  <Icon size={18} className="shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        </nav>
        {!collapsed && (
          <div className="border-t border-white/10 p-4 text-xs leading-5 text-slate-400">
            <p className="font-semibold text-slate-200">{state.shop?.shopName}</p>
            <p>{state.storage === 'sqlite' ? 'Offline · Local SQLite' : 'Browser preview storage'}</p>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-30 flex h-[68px] shrink-0 items-center gap-4 border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-[170px]">
            <h1 className="truncate text-[17px] font-bold tracking-tight">{currentNav.label}</h1>
            <p className="text-xs text-slate-500">Home / {currentNav.label}</p>
          </div>

          <div className="relative mx-auto w-full max-w-xl">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={searchQuery} onChange={(e) => onSearch(e.target.value)} onFocus={() => searchResults.length && setSearchOpen(true)}
              placeholder="Search IMEI, product, customer, supplier…" className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:focus:ring-blue-950" />
            {searchOpen && (
              <div className="absolute left-0 right-0 top-[calc(100%+8px)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {searchResults.length === 0 ? <p className="px-4 py-4 text-sm text-slate-500">No matching records.</p> : searchResults.map((result) => (
                  <button key={`${result.kind}-${result.id}`} onClick={() => { setPage(result.kind === 'handset' ? 'imei' : result.kind === 'product' ? 'products' : result.kind === 'customer' ? 'customers' : 'suppliers'); setSearchOpen(false); }}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
                    <span><span className="block font-semibold">{result.title}</span><span className="text-slate-500">{result.subtitle}</span></span>
                    <span className="text-xs font-bold uppercase text-blue-600">{result.kind}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative">
            <button onClick={() => setMenu(menu === 'quick' ? null : 'quick')} className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"><Plus size={17} />Quick Action<ChevronDown size={15} /></button>
            {menu === 'quick' && (
              <div className="absolute right-0 top-[calc(100%+8px)] w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {([['sales', 'New Sale'], ['purchases', 'Add Purchase'], ['expenses', 'Add Expense'], ['customers', 'Add Customer'], ['imei', 'IMEI Search']] as [PageId, string][]).map(([target, label]) => (
                  <button key={target} onClick={() => { setPage(target); setMenu(null); }} className="block w-full px-4 py-2.5 text-left text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800">{label}</button>
                ))}
              </div>
            )}
          </div>

          <div className="relative">
            <button onClick={() => setMenu(menu === 'alerts' ? null : 'alerts')} className="relative rounded-lg border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800" title="Notifications">
              <Bell size={18} />
              {alertCount > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">{alertCount}</span>}
            </button>
            {menu === 'alerts' && (
              <div className="absolute right-0 top-[calc(100%+8px)] w-72 rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <h3 className="text-sm font-bold">Notifications</h3>
                {alertCount === 0 ? <p className="mt-2 text-sm text-slate-500">No alerts. Low stock and outstanding balances will appear here.</p> : (
                  <div className="mt-2 grid gap-2 text-sm">
                    {summary.lowStock.map((item) => <p key={item.product} className="text-amber-700 dark:text-amber-300">Low stock: {item.product} ({item.quantity})</p>)}
                    {summary.outstandingCustomers.map((item) => <p key={item.customer} className="text-red-700 dark:text-red-300">{item.customer} owes {formatPkr(item.balancePaisa)}</p>)}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="relative">
            <button onClick={() => setMenu(menu === 'profile' ? null : 'profile')} className="flex items-center gap-2.5 rounded-lg py-1.5 pl-1.5 pr-2 hover:bg-slate-50 dark:hover:bg-slate-800">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-[#172554] text-sm font-bold text-white">{(state.user?.displayName ?? 'A').slice(0, 1).toUpperCase()}</span>
              <span className="hidden text-left xl:block"><span className="block max-w-[130px] truncate text-sm font-semibold">{state.user?.displayName}</span><span className="block text-xs capitalize text-slate-500">{state.user?.role}</span></span>
              <ChevronDown size={15} className="text-slate-400" />
            </button>
            {menu === 'profile' && (
              <div className="absolute right-0 top-[calc(100%+8px)] w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <button onClick={() => { setPage('settings'); setMenu(null); }} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"><Settings size={16} />Settings</button>
                <button onClick={() => { void changeTheme(state.theme === 'dark' ? 'light' : 'dark'); setMenu(null); }} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800">{state.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}{state.theme === 'dark' ? 'Light Theme' : 'Dark Theme'}</button>
                <button onClick={async () => { setState(await api.logout()); setSummary(null); setMenu(null); }} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950"><LogOut size={16} />Sign Out</button>
              </div>
            )}
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto p-6" onClick={() => { setMenu(null); setSearchOpen(false); }}>
          <div className="mx-auto max-w-[1500px]">
            {page === 'dashboard'
              ? <Dashboard summary={summary} range={range} setRange={setRange} navigate={setPage} />
              : page === 'products'
                ? <ProductsPage onChanged={refreshSummary} />
                : page === 'inventory'
                  ? <InventoryPage onChanged={refreshSummary} onOpenImei={() => setPage('imei')} />
                  : page === 'imei'
                    ? <ImeiPage onChanged={refreshSummary} onOpenProducts={() => setPage('products')} />
                    : page === 'purchases'
                      ? <PurchasesPage onChanged={refreshSummary} onOpenSuppliers={() => setPage('suppliers')} />
                      : page === 'suppliers'
                        ? <SuppliersPage onChanged={refreshSummary} />
                        : page === 'sales'
                          ? <SalesPage onChanged={refreshSummary} onOpenCustomers={() => setPage('customers')} />
                          : page === 'customers'
                            ? <CustomersPage onChanged={refreshSummary} />
                            : page === 'accounting'
                              ? <AccountingPage onChanged={refreshSummary} />
                              : page === 'expenses'
                                ? <ExpensesPage onChanged={refreshSummary} />
                                : page === 'returns'
                                  ? <ReturnsPage onChanged={refreshSummary} />
                                  : page === 'reports'
                                    ? <ReportsPage />
                                    : page === 'warranty'
                                      ? <WarrantyPage onChanged={refreshSummary} />
                                      : page === 'users'
                                        ? <UsersPage />
                                        : page === 'backup'
                                          ? <BackupPage onRestored={setState} />
                                          : page === 'settings'
                                            ? <SettingsPage state={state} onState={setState} onTheme={(theme) => void changeTheme(theme)} />
                                            : <ModulePage page={page} state={state} summary={summary} onTheme={(theme) => void changeTheme(theme)} />}
          </div>
        </main>
      </div>
    </div>
  );
}
