import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowLeftRight, Ban, CircleDollarSign, PackageMinus, PackagePlus, Plus, ReceiptText,
  RotateCcw, Search, Wallet, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatPkr, rupeesToPaisa } from '../lib/format';
import type {
  Expense, ExpenseOverview, Handset, PaymentMethod, PurchaseDetail, ReturnCondition,
  ReturnOverview, SaleDetail,
} from '../lib/types';

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-blue-950';
const labelClass = 'mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-slate-200';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/^Error invoking remote method '[^']+': Error: /, '');
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900 ${className}`}>{children}</section>;
}

function Kpi({ label, value, icon }: { label: string; value: string; icon: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="tnum mt-2 truncate text-xl font-bold tracking-tight">{value}</p>
        </div>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950">{icon}</span>
      </div>
    </Card>
  );
}

function Badge({ children, tone }: { children: ReactNode; tone: 'green' | 'amber' | 'red' | 'slate' | 'blue' }) {
  const tones = {
    green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    red: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
    slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    blue: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

function Modal({ title, subtitle, onClose, children, wide = false }: {
  title: string; subtitle?: string; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/50 p-4" onClick={onClose}>
      <div onClick={(event) => event.stopPropagation()} className={`mx-auto my-6 w-full ${wide ? 'max-w-5xl' : 'max-w-2xl'} rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900`}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold">{title}</h3>
            {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function MethodSelect({ value, onChange }: { value: PaymentMethod; onChange: (value: PaymentMethod) => void }) {
  return (
    <select className={inputClass} value={value} onChange={(event) => onChange(event.target.value as PaymentMethod)}>
      <option value="cash">Cash</option><option value="bank">Bank</option>
      <option value="easypaisa">Easypaisa</option><option value="jazzcash">JazzCash</option>
    </select>
  );
}

function ConditionSelect({ value, onChange }: { value: ReturnCondition; onChange: (value: ReturnCondition) => void }) {
  return (
    <select className={inputClass} value={value} onChange={(event) => onChange(event.target.value as ReturnCondition)}>
      <option value="returned">Returned — inspection pending</option>
      <option value="defective">Defective</option>
      <option value="in_stock">Inspected — back to sellable stock</option>
    </select>
  );
}

export function ExpensesPage({ onChanged }: { onChanged: () => void }) {
  const [overview, setOverview] = useState<ExpenseOverview | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [voiding, setVoiding] = useState<Expense | null>(null);

  const reload = useCallback(async () => {
    try {
      setOverview(await api.getExpenseOverview());
      setError('');
    } catch (err) { setError(errorMessage(err)); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const refresh = useCallback(async (text: string) => {
    await reload(); onChanged(); setMessage(text);
  }, [reload, onChanged]);

  const expenses = useMemo(() => {
    if (!overview) return [];
    const needle = search.trim().toLowerCase();
    return overview.expenses.filter((expense) =>
      (categoryFilter === 'all' || expense.categoryId === categoryFilter)
      && (!needle || `${expense.categoryName} ${expense.description} ${expense.method}`.toLowerCase().includes(needle)));
  }, [overview, search, categoryFilter]);

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading expenses…'}</p>;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">Expenses</h2>
            <Badge tone="green">Stage 8 · Working</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">Daily shop expenses paid from cash, bank, Easypaisa or JazzCash.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setAddingCategory(true)} className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <Plus size={17} />Category
          </button>
          <button onClick={() => setCreating(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
            <ReceiptText size={17} />Add Expense
          </button>
        </div>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Today" value={formatPkr(overview.totals.todayPaisa)} icon={<Wallet size={18} />} />
        <Kpi label="This Month" value={formatPkr(overview.totals.thisMonthPaisa)} icon={<ReceiptText size={18} />} />
        <Kpi label="Total Expenses" value={formatPkr(overview.totals.totalPaisa)} icon={<CircleDollarSign size={18} />} />
        <Kpi label="Expense Entries" value={String(overview.totals.count)} icon={<ReceiptText size={18} />} />
      </div>

      <div className="flex flex-wrap gap-2">
        {overview.categories.filter((category) => category.totalPaisa > 0).map((category) => (
          <button key={category.id} onClick={() => setCategoryFilter(category.id)}
            className="rounded-full border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900">
            {category.name} · <span className="tnum">{formatPkr(category.totalPaisa)}</span>
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="grid gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:grid-cols-[1fr_220px]">
          <div className="relative">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search expense…" className={`${inputClass} pl-10`} />
          </div>
          <select className={inputClass} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">All Categories</option>
            {overview.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
              <th className="px-5 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Category</th>
              <th className="px-4 py-3 font-semibold">Description</th><th className="px-4 py-3 font-semibold">Paid From</th>
              <th className="px-4 py-3 text-right font-semibold">Amount</th><th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Action</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {expenses.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-500">No expenses yet.</td></tr>
              ) : expenses.map((expense) => (
                <tr key={expense.id} className={expense.status !== 'posted' ? 'opacity-55' : ''}>
                  <td className="px-5 py-3.5">{formatDate(expense.date)}</td>
                  <td className="px-4 py-3.5 font-semibold">{expense.categoryName}</td>
                  <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{expense.description || '—'}</td>
                  <td className="px-4 py-3.5"><Badge tone="blue">{expense.method}</Badge></td>
                  <td className="tnum px-4 py-3.5 text-right font-bold">{formatPkr(expense.amountPaisa)}</td>
                  <td className="px-4 py-3.5"><Badge tone={expense.status === 'posted' ? 'green' : 'red'}>{expense.status}</Badge></td>
                  <td className="px-4 py-3.5 text-right">
                    <button disabled={expense.status !== 'posted'} onClick={() => setVoiding(expense)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">
                      <Ban size={14} />Void
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {creating && <ExpenseModal overview={overview} onClose={() => setCreating(false)} onSaved={refresh} />}
      {addingCategory && <CategoryModal onClose={() => setAddingCategory(false)} onSaved={refresh} />}
      {voiding && <VoidExpenseModal expense={voiding} onClose={() => setVoiding(null)} onSaved={refresh} />}
    </div>
  );
}

function ExpenseModal({ overview, onClose, onSaved }: {
  overview: ExpenseOverview;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [categoryId, setCategoryId] = useState(overview.categories.find((category) => category.isActive)?.id ?? '');
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.createExpense({
        categoryId, date, amountPaisa: rupeesToPaisa(amount), method, description,
      });
      await onSaved(`${saved.categoryName} expense of ${formatPkr(saved.amountPaisa)} recorded.`);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="Add Expense" subtitle="The amount is deducted from the selected account and added to profit & loss." onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label><span className={labelClass}>Category</span>
          <select className={inputClass} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {overview.categories.filter((category) => category.isActive).map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </label>
        <label><span className={labelClass}>Date</span>
          <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label><span className={labelClass}>Amount (PKR) *</span>
          <input inputMode="decimal" className={`${inputClass} tnum`} value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </label>
        <label><span className={labelClass}>Paid From</span><MethodSelect value={method} onChange={setMethod} /></label>
        <label className="sm:col-span-2"><span className={labelClass}>Description</span>
          <input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. December shop rent" />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Record Expense'}</button>
        </div>
      </form>
    </Modal>
  );
}

function CategoryModal({ onClose, onSaved }: {
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.saveExpenseCategory(name);
      await onSaved(`Expense category ${saved.name} added (${saved.accountCode}).`);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return (
    <Modal title="Add Expense Category" subtitle="A matching expense account is created in the chart of accounts." onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <label><span className={labelClass}>Category Name *</span>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Marketing" autoFocus />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Add Category'}</button>
        </div>
      </form>
    </Modal>
  );
}

function VoidExpenseModal({ expense, onClose, onSaved }: {
  expense: Expense;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await api.voidExpense(expense.id, reason);
      await onSaved(`${expense.categoryName} expense voided with a reversal entry.`);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return (
    <Modal title={`Void ${expense.categoryName} Expense`} subtitle={`${formatPkr(expense.amountPaisa)} will be returned to ${expense.method} through a reversal journal.`} onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <label><span className={labelClass}>Reason *</span>
          <textarea rows={3} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">{busy ? 'Voiding…' : 'Void Expense'}</button>
        </div>
      </form>
    </Modal>
  );
}

interface ReturnLineForm {
  key: string;
  productId: string;
  handsetId?: string;
  title: string;
  subtitle: string;
  maxQuantity: number;
  quantity: number;
  unitRupees: string;
  condition: ReturnCondition;
  selected: boolean;
}

export function ReturnsPage({ onChanged }: { onChanged: () => void }) {
  const [overview, setOverview] = useState<ReturnOverview | null>(null);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saleReturn, setSaleReturn] = useState(false);
  const [purchaseReturn, setPurchaseReturn] = useState(false);
  const [exchange, setExchange] = useState(false);

  const reload = useCallback(async () => {
    try {
      setOverview(await api.getReturnOverview());
      setError('');
    } catch (err) { setError(errorMessage(err)); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const refresh = useCallback(async (text: string) => {
    await reload(); onChanged(); setMessage(text);
  }, [reload, onChanged]);

  const returns = useMemo(() => {
    if (!overview) return [];
    const needle = search.trim().toLowerCase();
    return overview.returns.filter((item) =>
      !needle || `${item.returnNo} ${item.partyName} ${item.invoiceNo} ${item.kind}`.toLowerCase().includes(needle));
  }, [overview, search]);

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading returns…'}</p>;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">Returns &amp; Exchanges</h2>
            <Badge tone="green">Stage 8 · Working</Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">Customer returns with inspection, supplier returns, and handset exchanges with difference payment or refund.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setPurchaseReturn(true)} className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <PackageMinus size={17} />Supplier Return
          </button>
          <button onClick={() => setExchange(true)} className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <ArrowLeftRight size={17} />Exchange
          </button>
          <button onClick={() => setSaleReturn(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
            <RotateCcw size={17} />Customer Return
          </button>
        </div>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Customer Returns" value={formatPkr(overview.totals.saleReturnsPaisa)} icon={<RotateCcw size={18} />} />
        <Kpi label="Supplier Returns" value={formatPkr(overview.totals.purchaseReturnsPaisa)} icon={<PackageMinus size={18} />} />
        <Kpi label="Exchanges" value={String(overview.totals.exchanges)} icon={<ArrowLeftRight size={18} />} />
        <Kpi label="Refunds" value={formatPkr(overview.totals.refundsPaisa)} icon={<CircleDollarSign size={18} />} />
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="relative max-w-xl">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search return, party or invoice…" className={`${inputClass} pl-10`} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-sm">
            <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
              <th className="px-5 py-3 font-semibold">Return</th><th className="px-4 py-3 font-semibold">Type</th>
              <th className="px-4 py-3 font-semibold">Party / Invoice</th><th className="px-4 py-3 font-semibold">Items</th>
              <th className="px-4 py-3 font-semibold">Date</th><th className="px-4 py-3 text-right font-semibold">Value</th>
              <th className="px-4 py-3 text-right font-semibold">Refund</th><th className="px-4 py-3 font-semibold">Details</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {returns.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-500">No returns or exchanges yet.</td></tr>
              ) : returns.map((item) => (
                <tr key={item.id}>
                  <td className="px-5 py-3.5 font-semibold">{item.returnNo}</td>
                  <td className="px-4 py-3.5">
                    <Badge tone={item.kind === 'exchange' ? 'amber' : item.kind === 'sale_return' ? 'blue' : 'slate'}>
                      {item.kind.replaceAll('_', ' ')}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5"><p className="font-semibold">{item.partyName}</p><p className="text-xs text-slate-500">{item.invoiceNo}</p></td>
                  <td className="px-4 py-3.5">
                    {item.items.map((line) => (
                      <p key={line.id} className="text-[13px]">
                        {line.productName}{line.imei1 ? ` · IMEI ${line.imei1}` : ` · Qty ${line.quantity}`}
                        <span className="text-slate-500"> · {line.condition.replaceAll('_', ' ')}</span>
                      </p>
                    ))}
                  </td>
                  <td className="px-4 py-3.5">{formatDate(item.date)}</td>
                  <td className="tnum px-4 py-3.5 text-right font-semibold">{formatPkr(item.totalPaisa)}</td>
                  <td className="tnum px-4 py-3.5 text-right">{formatPkr(item.refundPaisa)}</td>
                  <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                    {item.kind === 'exchange'
                      ? `New: ${item.exchangeProductName} · IMEI ${item.exchangeImei} · ${formatPkr(item.exchangeNewPricePaisa)}${item.exchangePaidPaisa ? ` · Paid ${formatPkr(item.exchangePaidPaisa)}` : ''}`
                      : item.notes || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {saleReturn && <SaleReturnModal overview={overview} onClose={() => setSaleReturn(false)} onSaved={refresh} />}
      {purchaseReturn && <PurchaseReturnModal overview={overview} onClose={() => setPurchaseReturn(false)} onSaved={refresh} />}
      {exchange && <ExchangeModal overview={overview} onClose={() => setExchange(false)} onSaved={refresh} />}
    </div>
  );
}

function ReturnLinesEditor({ lines, setLines, showCondition }: {
  lines: ReturnLineForm[];
  setLines: (lines: ReturnLineForm[]) => void;
  showCondition: boolean;
}) {
  function update(key: string, patch: Partial<ReturnLineForm>) {
    setLines(lines.map((line) => line.key === key ? { ...line, ...patch } : line));
  }
  if (lines.length === 0) return <p className="rounded-lg bg-slate-50 px-4 py-5 text-center text-sm text-slate-500 dark:bg-slate-800/60">Select an invoice to load its items.</p>;
  return (
    <div className="grid gap-2">
      {lines.map((line) => (
        <div key={line.key} className={`grid items-end gap-3 rounded-xl border p-3 dark:border-slate-800 ${showCondition ? 'lg:grid-cols-[32px_1fr_90px_140px_220px]' : 'lg:grid-cols-[32px_1fr_90px_140px]'} ${line.selected ? 'border-blue-300 bg-blue-50/50 dark:bg-blue-950/30' : 'border-slate-200'}`}>
          <input type="checkbox" className="mb-3 h-4 w-4 accent-blue-600" checked={line.selected}
            onChange={(e) => update(line.key, { selected: e.target.checked })} />
          <div className="min-w-0 pb-1">
            <p className="truncate text-sm font-semibold">{line.title}</p>
            <p className="tnum truncate text-xs text-slate-500">{line.subtitle}</p>
          </div>
          <label><span className={labelClass}>Qty</span>
            <input inputMode="numeric" disabled={Boolean(line.handsetId)} className={`${inputClass} tnum text-center`} value={line.quantity}
              onChange={(e) => update(line.key, { quantity: Math.max(1, Math.min(line.maxQuantity, Math.floor(Number(e.target.value) || 1))) })} />
          </label>
          <label><span className={labelClass}>Return Value (PKR)</span>
            <input inputMode="decimal" className={`${inputClass} tnum`} value={line.unitRupees}
              onChange={(e) => update(line.key, { unitRupees: e.target.value })} />
          </label>
          {showCondition && line.handsetId ? (
            <label><span className={labelClass}>Condition</span>
              <ConditionSelect value={line.condition} onChange={(condition) => update(line.key, { condition })} />
            </label>
          ) : showCondition ? <span /> : null}
        </div>
      ))}
    </div>
  );
}

function SaleReturnModal({ overview, onClose, onSaved }: {
  overview: ReturnOverview;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [saleId, setSaleId] = useState('');
  const [detail, setDetail] = useState<SaleDetail | null>(null);
  const [lines, setLines] = useState<ReturnLineForm[]>([]);
  const [date, setDate] = useState(today());
  const [refund, setRefund] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [inspectionNote, setInspectionNote] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const selected = lines.filter((line) => line.selected);
  const total = selected.reduce((sum, line) => sum + line.quantity * rupeesToPaisa(line.unitRupees), 0);

  async function chooseSale(id: string) {
    setSaleId(id); setError('');
    if (!id) { setDetail(null); setLines([]); return; }
    try {
      const loaded = await api.getSaleDetail(id);
      setDetail(loaded);
      setLines(loaded.items.map((item) => ({
        key: item.id, productId: item.productId, handsetId: item.handsetId ?? undefined,
        title: item.productName,
        subtitle: item.imei1 ? `IMEI ${item.imei1}` : `Sold qty ${item.quantity}`,
        maxQuantity: item.quantity, quantity: item.quantity,
        unitRupees: String(item.unitPricePaisa / 100), condition: 'returned', selected: true,
      })));
    } catch (err) { setError(errorMessage(err)); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.createSaleReturn({
        saleId, date, refundPaisa: rupeesToPaisa(refund), method, inspectionNote, notes,
        lines: selected.map((line) => ({
          productId: line.productId, handsetId: line.handsetId, quantity: line.quantity,
          unitValuePaisa: rupeesToPaisa(line.unitRupees), condition: line.condition,
        })),
      });
      await onSaved(`Customer return ${saved.returnNo} recorded — value ${formatPkr(saved.totalPaisa)}, refund ${formatPkr(saved.refundPaisa)}.`);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="Customer Return" subtitle="Returned handsets stay out of sellable stock until inspected." onClose={onClose} wide>
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <label><span className={labelClass}>Sale Invoice</span>
          <select className={inputClass} value={saleId} onChange={(e) => void chooseSale(e.target.value)}>
            <option value="">Select sale invoice…</option>
            {overview.sales.map((sale) => (
              <option key={sale.id} value={sale.id}>{sale.invoiceNo} — {sale.customerName} — {formatPkr(sale.totalPaisa)}</option>
            ))}
          </select>
        </label>
        {detail && <p className="text-sm text-slate-500">Customer: <strong className="text-slate-800 dark:text-slate-100">{detail.sale.customerName}</strong> · Invoice balance {formatPkr(detail.sale.balancePaisa)}</p>}
        <ReturnLinesEditor lines={lines} setLines={setLines} showCondition />
        <div className="grid gap-4 sm:grid-cols-3">
          <label><span className={labelClass}>Return Date</span>
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label><span className={labelClass}>Refund Paid (PKR)</span>
            <input inputMode="decimal" className={`${inputClass} tnum`} value={refund} onChange={(e) => setRefund(e.target.value)} placeholder="0" />
          </label>
          <label><span className={labelClass}>Refund Method</span><MethodSelect value={method} onChange={setMethod} /></label>
        </div>
        <label><span className={labelClass}>Inspection Note</span>
          <input className={inputClass} value={inspectionNote} onChange={(e) => setInspectionNote(e.target.value)} placeholder="Required if handset goes back to sellable stock" />
        </label>
        <label><span className={labelClass}>Notes</span>
          <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reason for return" />
        </label>
        <p className="tnum text-sm">Return value <strong>{formatPkr(total)}</strong> · Refund <strong>{formatPkr(rupeesToPaisa(refund))}</strong> · Balance reduction <strong>{formatPkr(total - rupeesToPaisa(refund))}</strong></p>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy || selected.length === 0} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Record Return'}</button>
        </div>
      </form>
    </Modal>
  );
}

function PurchaseReturnModal({ overview, onClose, onSaved }: {
  overview: ReturnOverview;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [purchaseId, setPurchaseId] = useState('');
  const [detail, setDetail] = useState<PurchaseDetail | null>(null);
  const [lines, setLines] = useState<ReturnLineForm[]>([]);
  const [date, setDate] = useState(today());
  const [refund, setRefund] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const selected = lines.filter((line) => line.selected);
  const total = selected.reduce((sum, line) => sum + line.quantity * rupeesToPaisa(line.unitRupees), 0);

  async function choosePurchase(id: string) {
    setPurchaseId(id); setError('');
    if (!id) { setDetail(null); setLines([]); return; }
    try {
      const loaded = await api.getPurchaseDetail(id);
      setDetail(loaded);
      setLines(loaded.items.map((item) => ({
        key: item.id, productId: item.productId, handsetId: item.handsetId ?? undefined,
        title: item.productName,
        subtitle: item.imei1 ? `IMEI ${item.imei1}` : `Purchased qty ${item.quantity}`,
        maxQuantity: item.quantity, quantity: item.quantity,
        unitRupees: String(item.unitPricePaisa / 100), condition: 'returned', selected: true,
      })));
    } catch (err) { setError(errorMessage(err)); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.createPurchaseReturn({
        purchaseId, date, refundReceivedPaisa: rupeesToPaisa(refund), method, notes,
        lines: selected.map((line) => ({
          productId: line.productId, handsetId: line.handsetId, quantity: line.quantity,
          unitValuePaisa: rupeesToPaisa(line.unitRupees), condition: 'returned',
        })),
      });
      await onSaved(`Supplier return ${saved.returnNo} recorded — value ${formatPkr(saved.totalPaisa)}.`);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="Supplier Return" subtitle="Sold handsets cannot be returned to a supplier." onClose={onClose} wide>
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <label><span className={labelClass}>Purchase Invoice</span>
          <select className={inputClass} value={purchaseId} onChange={(e) => void choosePurchase(e.target.value)}>
            <option value="">Select purchase invoice…</option>
            {overview.purchases.map((purchase) => (
              <option key={purchase.id} value={purchase.id}>{purchase.invoiceNo} — {purchase.supplierName} — {formatPkr(purchase.totalPaisa)}</option>
            ))}
          </select>
        </label>
        {detail && <p className="text-sm text-slate-500">Supplier: <strong className="text-slate-800 dark:text-slate-100">{detail.purchase.supplierName}</strong> · Invoice balance {formatPkr(detail.purchase.balancePaisa)}</p>}
        <ReturnLinesEditor lines={lines} setLines={setLines} showCondition={false} />
        <div className="grid gap-4 sm:grid-cols-3">
          <label><span className={labelClass}>Return Date</span>
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label><span className={labelClass}>Refund Received (PKR)</span>
            <input inputMode="decimal" className={`${inputClass} tnum`} value={refund} onChange={(e) => setRefund(e.target.value)} placeholder="0" />
          </label>
          <label><span className={labelClass}>Refund Method</span><MethodSelect value={method} onChange={setMethod} /></label>
        </div>
        <label><span className={labelClass}>Notes</span>
          <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reason for return" />
        </label>
        <p className="tnum text-sm">Return value <strong>{formatPkr(total)}</strong> · Payable reduction <strong>{formatPkr(total - rupeesToPaisa(refund))}</strong></p>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy || selected.length === 0} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Record Return'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ExchangeModal({ overview, onClose, onSaved }: {
  overview: ReturnOverview;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [saleId, setSaleId] = useState('');
  const [detail, setDetail] = useState<SaleDetail | null>(null);
  const [oldHandsetId, setOldHandsetId] = useState('');
  const [newHandsetId, setNewHandsetId] = useState('');
  const [oldValue, setOldValue] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [paid, setPaid] = useState('');
  const [refund, setRefund] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [condition, setCondition] = useState<ReturnCondition>('returned');
  const [inspectionNote, setInspectionNote] = useState('');
  const [date, setDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const difference = rupeesToPaisa(newPrice) - rupeesToPaisa(oldValue);
  const soldHandsets = detail?.items.filter((item) => item.handsetId) ?? [];

  async function chooseSale(id: string) {
    setSaleId(id); setOldHandsetId(''); setError('');
    if (!id) { setDetail(null); return; }
    try {
      const loaded = await api.getSaleDetail(id);
      setDetail(loaded);
      const first = loaded.items.find((item) => item.handsetId);
      if (first?.handsetId) {
        setOldHandsetId(first.handsetId);
        setOldValue(String(first.unitPricePaisa / 100));
      }
    } catch (err) { setError(errorMessage(err)); }
  }

  function chooseNewHandset(id: string) {
    setNewHandsetId(id);
    const handset: Handset | undefined = overview.availableHandsets.find((item) => item.id === id);
    if (handset?.sellingPricePaisa) setNewPrice(String(handset.sellingPricePaisa / 100));
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.createExchange({
        saleId, oldHandsetId, newHandsetId,
        oldValuePaisa: rupeesToPaisa(oldValue), newPricePaisa: rupeesToPaisa(newPrice),
        paidPaisa: rupeesToPaisa(paid), refundPaisa: rupeesToPaisa(refund),
        method, condition, inspectionNote, date, notes,
      });
      await onSaved(`Exchange ${saved.returnNo} recorded — new IMEI ${saved.exchangeImei}.`);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="Handset Exchange" subtitle="Old handset comes back, new handset goes out, difference is paid, refunded or added to customer balance." onClose={onClose} wide>
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <label><span className={labelClass}>Original Sale Invoice</span>
            <select className={inputClass} value={saleId} onChange={(e) => void chooseSale(e.target.value)}>
              <option value="">Select sale invoice…</option>
              {overview.sales.filter((sale) => sale.handsetCount > 0).map((sale) => (
                <option key={sale.id} value={sale.id}>{sale.invoiceNo} — {sale.customerName}</option>
              ))}
            </select>
          </label>
          <label><span className={labelClass}>Old Handset (coming back)</span>
            <select className={inputClass} value={oldHandsetId} onChange={(e) => {
              setOldHandsetId(e.target.value);
              const item = soldHandsets.find((sold) => sold.handsetId === e.target.value);
              if (item) setOldValue(String(item.unitPricePaisa / 100));
            }}>
              <option value="">Select old handset…</option>
              {soldHandsets.map((item) => (
                <option key={item.id} value={item.handsetId ?? ''}>{item.productName} — IMEI {item.imei1}</option>
              ))}
            </select>
          </label>
          <label><span className={labelClass}>New Handset (going out)</span>
            <select className={inputClass} value={newHandsetId} onChange={(e) => chooseNewHandset(e.target.value)}>
              <option value="">Select new handset…</option>
              {overview.availableHandsets.map((handset) => (
                <option key={handset.id} value={handset.id}>{handset.brandName} {handset.productName} — IMEI {handset.imei1}</option>
              ))}
            </select>
          </label>
          <label><span className={labelClass}>Old Handset Condition</span>
            <ConditionSelect value={condition} onChange={setCondition} />
          </label>
          <label><span className={labelClass}>Old Handset Value (PKR)</span>
            <input inputMode="decimal" className={`${inputClass} tnum`} value={oldValue} onChange={(e) => setOldValue(e.target.value)} />
          </label>
          <label><span className={labelClass}>New Handset Price (PKR)</span>
            <input inputMode="decimal" className={`${inputClass} tnum`} value={newPrice} onChange={(e) => setNewPrice(e.target.value)} />
          </label>
          <label><span className={labelClass}>Difference Paid (PKR)</span>
            <input inputMode="decimal" className={`${inputClass} tnum`} value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="0" />
          </label>
          <label><span className={labelClass}>Refund Given (PKR)</span>
            <input inputMode="decimal" className={`${inputClass} tnum`} value={refund} onChange={(e) => setRefund(e.target.value)} placeholder="0" />
          </label>
          <label><span className={labelClass}>Payment Method</span><MethodSelect value={method} onChange={setMethod} /></label>
          <label><span className={labelClass}>Exchange Date</span>
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <label><span className={labelClass}>Inspection Note</span>
          <input className={inputClass} value={inspectionNote} onChange={(e) => setInspectionNote(e.target.value)} placeholder="Required if old handset goes back to sellable stock" />
        </label>
        <label><span className={labelClass}>Notes</span>
          <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <p className="tnum rounded-lg bg-slate-50 px-4 py-3 text-sm dark:bg-slate-800/60">
          Difference: <strong>{formatPkr(difference)}</strong>
          {difference > 0 ? ' — customer pays extra or it is added to balance.'
            : difference < 0 ? ' — refund the customer or reduce balance.'
              : ' — equal value exchange.'}
        </p>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy || !oldHandsetId || !newHandsetId} className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            <PackagePlus size={16} />{busy ? 'Saving…' : 'Complete Exchange'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
