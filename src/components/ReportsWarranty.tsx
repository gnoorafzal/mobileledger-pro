import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  BarChart3, CalendarDays, CircleDollarSign, Download, PackageCheck, Plus,
  ShieldCheck, ShoppingBag, TrendingUp, Wrench, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatPkr, rupeesToPaisa } from '../lib/format';
import type {
  PaymentMethod, Repair, RepairStatus, ReportOverview, ReportRow,
  Warranty, WarrantyRepairOverview, WarrantyStatus,
} from '../lib/types';

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-blue-950';
const labelClass = 'mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-slate-200';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
const monthStart = () => `${today().slice(0, 7)}-01`;

function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/^Error invoking remote method '[^']+': Error: /, '');
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900 ${className}`}>{children}</section>;
}

function Kpi({ label, value, icon, tone = '' }: { label: string; value: string; icon: ReactNode; tone?: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className={`tnum mt-2 truncate text-xl font-bold tracking-tight ${tone}`}>{value}</p>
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
      <div onClick={(event) => event.stopPropagation()} className={`mx-auto my-6 w-full ${wide ? 'max-w-4xl' : 'max-w-2xl'} rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900`}>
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

function ReportTable({ title, rows, quantityLabel = 'Qty', showProfit = false }: {
  title: string;
  rows: ReportRow[];
  quantityLabel?: string;
  showProfit?: boolean;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-100 p-4 dark:border-slate-800"><h3 className="font-bold">{title}</h3></div>
      <div className="max-h-96 overflow-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="sticky top-0"><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800">
            <th className="px-4 py-3 font-semibold">Name</th>
            <th className="px-4 py-3 text-right font-semibold">{quantityLabel}</th>
            <th className="px-4 py-3 text-right font-semibold">Amount</th>
            {showProfit && <th className="px-4 py-3 text-right font-semibold">Profit</th>}
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.length === 0 ? (
              <tr><td colSpan={showProfit ? 4 : 3} className="px-4 py-8 text-center text-slate-500">No data in this period.</td></tr>
            ) : rows.map((row, index) => (
              <tr key={`${row.label}-${row.sublabel}-${index}`}>
                <td className="px-4 py-3">
                  <p className="font-semibold">{row.label}</p>
                  {row.sublabel && <p className="text-xs text-slate-500">{row.sublabel}</p>}
                </td>
                <td className="tnum px-4 py-3 text-right">{row.quantity}</td>
                <td className="tnum px-4 py-3 text-right font-semibold">{formatPkr(row.amountPaisa)}</td>
                {showProfit && <td className="tnum px-4 py-3 text-right">{formatPkr(row.profitPaisa)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function ReportsPage() {
  const [fromDate, setFromDate] = useState(monthStart());
  const [toDate, setToDate] = useState(today());
  const [overview, setOverview] = useState<ReportOverview | null>(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setOverview(await api.getReportOverview(fromDate, toDate));
      setError('');
    } catch (err) { setError(errorMessage(err)); }
  }, [fromDate, toDate]);
  useEffect(() => { void reload(); }, [reload]);

  function exportCsv() {
    if (!overview) return;
    const lines = [
      ['MobileLedger Pro Report', `${overview.fromDate} to ${overview.toDate}`],
      [],
      ['Metric', 'Amount PKR'],
      ['Sales', overview.totals.salesPaisa / 100],
      ['Purchases', overview.totals.purchasesPaisa / 100],
      ['Gross Profit', overview.totals.grossProfitPaisa / 100],
      ['Expenses', overview.totals.expensesPaisa / 100],
      ['Net Profit', overview.totals.netProfitPaisa / 100],
      ['Inventory Value', overview.totals.inventoryValuePaisa / 100],
      ['Receivable', overview.totals.receivablePaisa / 100],
      ['Payable', overview.totals.payablePaisa / 100],
      [],
      ['Daily', 'Sales PKR', 'Purchases PKR', 'Expenses PKR'],
      ...overview.daily.map((row) => [row.date, row.salesPaisa / 100, row.purchasesPaisa / 100, row.expensesPaisa / 100]),
      [],
      ['Brand Sales', 'Quantity', 'Amount PKR', 'Profit PKR'],
      ...overview.brandSales.map((row) => [row.label, row.quantity, row.amountPaisa / 100, row.profitPaisa / 100]),
      [],
      ['Product Sales', 'Quantity', 'Amount PKR', 'Profit PKR'],
      ...overview.productSales.map((row) => [row.label, row.quantity, row.amountPaisa / 100, row.profitPaisa / 100]),
    ];
    const csv = lines.map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `mobileledger-report-${overview.fromDate}-to-${overview.toDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading reports…'}</p>;
  const maxDaily = Math.max(1, ...overview.daily.map((row) => Math.max(row.salesPaisa, row.purchasesPaisa)));

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">Reports</h2>
            <Badge tone="green">Stage 9 · Working</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">Sales, purchases, profit, expenses, balances and stock — from real shop data.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label><span className={labelClass}>From</span>
            <input type="date" className={inputClass} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>
          <label><span className={labelClass}>To</span>
            <input type="date" className={inputClass} value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
          <button onClick={() => { setFromDate(today()); setToDate(today()); }} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Today</button>
          <button onClick={() => { setFromDate(monthStart()); setToDate(today()); }} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">This Month</button>
          <button onClick={exportCsv} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
            <Download size={17} />Export CSV
          </button>
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={`Sales (${overview.totals.saleCount})`} value={formatPkr(overview.totals.salesPaisa)} icon={<ShoppingBag size={18} />} />
        <Kpi label={`Purchases (${overview.totals.purchaseCount})`} value={formatPkr(overview.totals.purchasesPaisa)} icon={<PackageCheck size={18} />} />
        <Kpi label="Gross Profit" value={formatPkr(overview.totals.grossProfitPaisa)} icon={<TrendingUp size={18} />} tone={overview.totals.grossProfitPaisa >= 0 ? 'text-emerald-600' : 'text-red-600'} />
        <Kpi label="Net Profit" value={formatPkr(overview.totals.netProfitPaisa)} icon={<CircleDollarSign size={18} />} tone={overview.totals.netProfitPaisa >= 0 ? 'text-emerald-600' : 'text-red-600'} />
        <Kpi label="Expenses" value={formatPkr(overview.totals.expensesPaisa)} icon={<BarChart3 size={18} />} />
        <Kpi label="Returns" value={formatPkr(overview.totals.returnsPaisa)} icon={<BarChart3 size={18} />} />
        <Kpi label="Inventory Value" value={formatPkr(overview.totals.inventoryValuePaisa)} icon={<PackageCheck size={18} />} />
        <Kpi label="Receivable / Payable" value={`${formatPkr(overview.totals.receivablePaisa)} / ${formatPkr(overview.totals.payablePaisa)}`} icon={<CircleDollarSign size={18} />} />
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-bold">Daily Sales vs Purchases</h3>
          <span className="flex items-center gap-4 text-xs font-medium text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />Sales</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-slate-300" />Purchases</span>
          </span>
        </div>
        {overview.daily.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No sales or purchases in this period.</p>
        ) : (
          <div className="mt-5 grid gap-3">
            {overview.daily.map((row) => (
              <div key={row.date} className="grid items-center gap-3 text-sm sm:grid-cols-[110px_1fr_150px]">
                <span className="font-medium">{formatDate(row.date)}</span>
                <span className="grid gap-1">
                  <span className="h-2.5 rounded-full bg-blue-600" style={{ width: `${Math.max(1, (row.salesPaisa / maxDaily) * 100)}%` }} />
                  <span className="h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" style={{ width: `${Math.max(1, (row.purchasesPaisa / maxDaily) * 100)}%` }} />
                </span>
                <span className="tnum text-right text-[13px] text-slate-500">{formatPkr(row.salesPaisa)} / {formatPkr(row.purchasesPaisa)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <ReportTable title="Brand Sales" rows={overview.brandSales} showProfit />
        <ReportTable title="Product Sales" rows={overview.productSales} showProfit />
        <ReportTable title="Customer Balances" rows={overview.customerBalances} quantityLabel="—" />
        <ReportTable title="Supplier Balances" rows={overview.supplierBalances} quantityLabel="—" />
        <ReportTable title="Expense Categories" rows={overview.expenseCategories} quantityLabel="Entries" />
        <ReportTable title="Payment Methods" rows={overview.paymentMethods} quantityLabel="Entries" />
      </div>

      <ReportTable title="Low Stock" rows={overview.lowStock} quantityLabel="In Stock" />
    </div>
  );
}

const REPAIR_LABELS: Record<RepairStatus, string> = {
  received: 'Received',
  in_progress: 'In Progress',
  waiting_parts: 'Waiting Parts',
  ready: 'Ready',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function WarrantyPage({ onChanged }: { onChanged: () => void }) {
  const [overview, setOverview] = useState<WarrantyRepairOverview | null>(null);
  const [tab, setTab] = useState<'repairs' | 'warranties'>('repairs');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [creatingWarranty, setCreatingWarranty] = useState(false);
  const [creatingRepair, setCreatingRepair] = useState(false);
  const [updating, setUpdating] = useState<Repair | null>(null);

  const reload = useCallback(async () => {
    try {
      setOverview(await api.getWarrantyRepairOverview());
      setError('');
    } catch (err) { setError(errorMessage(err)); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const refresh = useCallback(async (text: string) => {
    await reload(); onChanged(); setMessage(text);
  }, [reload, onChanged]);

  async function setWarrantyStatus(warranty: Warranty, status: WarrantyStatus) {
    setError('');
    try {
      await api.setWarrantyStatus(warranty.id, status);
      await refresh(`Warranty for IMEI ${warranty.imei} marked ${status}.`);
    } catch (err) { setError(errorMessage(err)); }
  }

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading warranty and repairs…'}</p>;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">Warranty &amp; Repairs</h2>
            <Badge tone="green">Stage 9 · Working</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">Warranty expiry tracking and repair jobs from received to delivered.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setCreatingWarranty(true)} className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <ShieldCheck size={17} />Add Warranty
          </button>
          <button onClick={() => setCreatingRepair(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
            <Wrench size={17} />New Repair Job
          </button>
        </div>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Open Repair Jobs" value={String(overview.totals.openRepairs)} icon={<Wrench size={18} />} />
        <Kpi label="Ready for Delivery" value={String(overview.totals.readyRepairs)} icon={<PackageCheck size={18} />} />
        <Kpi label="Active Warranties" value={String(overview.totals.activeWarranties)} icon={<ShieldCheck size={18} />} />
        <Kpi label="Expiring in 30 Days" value={String(overview.totals.expiringSoon)} icon={<CalendarDays size={18} />} tone={overview.totals.expiringSoon > 0 ? 'text-amber-600' : ''} />
      </div>

      <div className="flex gap-2">
        {([['repairs', 'Repair Jobs'], ['warranties', 'Warranties']] as const).map(([value, label]) => (
          <button key={value} onClick={() => setTab(value)}
            className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${tab === value ? 'bg-blue-600 text-white' : 'border border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'repairs' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-left text-sm">
              <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
                <th className="px-5 py-3 font-semibold">Job</th><th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Device / IMEI</th><th className="px-4 py-3 font-semibold">Problem</th>
                <th className="px-4 py-3 font-semibold">Received</th><th className="px-4 py-3 text-right font-semibold">Cost</th>
                <th className="px-4 py-3 text-right font-semibold">Paid / Balance</th><th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Action</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.repairs.length === 0 ? (
                  <tr><td colSpan={9} className="px-5 py-10 text-center text-slate-500">No repair jobs yet.</td></tr>
                ) : overview.repairs.map((repair) => (
                  <tr key={repair.id}>
                    <td className="px-5 py-3.5 font-semibold">{repair.jobNo}</td>
                    <td className="px-4 py-3.5"><p className="font-semibold">{repair.customerName}</p><p className="text-xs text-slate-500">{repair.customerPhone}</p></td>
                    <td className="px-4 py-3.5"><p className="font-semibold">{repair.device || 'Device'}</p><p className="tnum text-xs text-slate-500">{repair.imei}</p></td>
                    <td className="max-w-xs truncate px-4 py-3.5 text-slate-600 dark:text-slate-300">{repair.problem}</td>
                    <td className="px-4 py-3.5">{formatDate(repair.receivedDate)}</td>
                    <td className="tnum px-4 py-3.5 text-right font-semibold">{formatPkr(Math.max(repair.costPaisa, repair.estimatedCostPaisa))}</td>
                    <td className="tnum px-4 py-3.5 text-right">{formatPkr(repair.paidPaisa)} / {formatPkr(repair.balancePaisa)}</td>
                    <td className="px-4 py-3.5">
                      <Badge tone={repair.status === 'ready' ? 'green' : repair.status === 'delivered' ? 'blue' : repair.status === 'cancelled' ? 'red' : 'amber'}>
                        {REPAIR_LABELS[repair.status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button disabled={repair.status === 'delivered' || repair.status === 'cancelled'}
                        onClick={() => setUpdating(repair)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">
                        Update
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
                <th className="px-5 py-3 font-semibold">IMEI / Product</th><th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Provider</th><th className="px-4 py-3 font-semibold">Start</th>
                <th className="px-4 py-3 font-semibold">Expiry</th><th className="px-4 py-3 font-semibold">Remaining</th>
                <th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 text-right font-semibold">Action</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.warranties.length === 0 ? (
                  <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-500">No warranties yet.</td></tr>
                ) : overview.warranties.map((warranty) => (
                  <tr key={warranty.id}>
                    <td className="px-5 py-3.5"><p className="tnum font-semibold">{warranty.imei}</p><p className="text-xs text-slate-500">{warranty.productName}</p></td>
                    <td className="px-4 py-3.5">{warranty.customerName || '—'}</td>
                    <td className="px-4 py-3.5">{warranty.provider || 'Shop warranty'}</td>
                    <td className="px-4 py-3.5">{formatDate(warranty.startDate)}</td>
                    <td className="px-4 py-3.5 font-semibold">{formatDate(warranty.expiryDate)}</td>
                    <td className="px-4 py-3.5">
                      {warranty.daysRemaining < 0
                        ? <Badge tone="red">Expired {-warranty.daysRemaining}d ago</Badge>
                        : warranty.daysRemaining <= 30
                          ? <Badge tone="amber">{warranty.daysRemaining} days</Badge>
                          : <Badge tone="green">{warranty.daysRemaining} days</Badge>}
                    </td>
                    <td className="px-4 py-3.5"><Badge tone={warranty.status === 'active' ? 'green' : warranty.status === 'claimed' ? 'amber' : 'slate'}>{warranty.status}</Badge></td>
                    <td className="px-4 py-3.5 text-right">
                      <select aria-label="Warranty status" value={warranty.status}
                        onChange={(event) => void setWarrantyStatus(warranty, event.target.value as WarrantyStatus)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] font-semibold dark:border-slate-700 dark:bg-slate-900">
                        <option value="active">Active</option><option value="claimed">Claimed</option>
                        <option value="expired">Expired</option><option value="void">Void</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {creatingWarranty && <WarrantyModal overview={overview} onClose={() => setCreatingWarranty(false)} onSaved={refresh} />}
      {creatingRepair && <RepairModal overview={overview} onClose={() => setCreatingRepair(false)} onSaved={refresh} />}
      {updating && <RepairUpdateModal repair={updating} onClose={() => setUpdating(null)} onSaved={refresh} />}
    </div>
  );
}

function WarrantyModal({ overview, onClose, onSaved }: {
  overview: WarrantyRepairOverview;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [handsetId, setHandsetId] = useState('');
  const [imei, setImei] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [provider, setProvider] = useState('');
  const [startDate, setStartDate] = useState(today());
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.createWarranty({
        handsetId: handsetId || undefined, imei, customerId: customerId || undefined,
        provider, startDate, expiryDate, notes,
      });
      await onSaved(`Warranty saved for IMEI ${saved.imei} until ${formatDate(saved.expiryDate)}.`);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="Add Warranty" subtitle="Select a handset or enter an IMEI. Customer is picked from the sale when available." onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2"><span className={labelClass}>Handset</span>
          <select className={inputClass} value={handsetId} onChange={(e) => setHandsetId(e.target.value)}>
            <option value="">Select handset…</option>
            {overview.handsets.map((handset) => (
              <option key={handset.id} value={handset.id}>{handset.brandName} {handset.productName} — IMEI {handset.imei1}</option>
            ))}
          </select>
        </label>
        <label><span className={labelClass}>Or IMEI</span>
          <input className={`${inputClass} tnum`} value={imei} onChange={(e) => setImei(e.target.value)} placeholder="IMEI number" />
        </label>
        <label><span className={labelClass}>Customer</span>
          <select className={inputClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">From sale / none</option>
            {overview.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
          </select>
        </label>
        <label><span className={labelClass}>Provider</span>
          <input className={inputClass} value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="e.g. Samsung Pakistan / Shop" />
        </label>
        <label><span className={labelClass}>Start Date</span>
          <input type="date" className={inputClass} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </label>
        <label><span className={labelClass}>Expiry Date *</span>
          <input type="date" className={inputClass} value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
        </label>
        <label><span className={labelClass}>Notes</span>
          <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Save Warranty'}</button>
        </div>
      </form>
    </Modal>
  );
}

function RepairModal({ overview, onClose, onSaved }: {
  overview: WarrantyRepairOverview;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [handsetId, setHandsetId] = useState('');
  const [imei, setImei] = useState('');
  const [device, setDevice] = useState('');
  const [problem, setProblem] = useState('');
  const [technician, setTechnician] = useState('');
  const [estimated, setEstimated] = useState('');
  const [advance, setAdvance] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [receivedDate, setReceivedDate] = useState(today());
  const [deliveryDate, setDeliveryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.createRepair({
        customerId: customerId || undefined, customerName, customerPhone,
        handsetId: handsetId || undefined, imei, device, problem, technician,
        estimatedCostPaisa: rupeesToPaisa(estimated), advancePaisa: rupeesToPaisa(advance),
        method, receivedDate, deliveryDate, notes,
      });
      await onSaved(`Repair job ${saved.jobNo} created for ${saved.customerName}.`);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="New Repair Job" subtitle="Advance payment is recorded as a customer advance until delivery." onClose={onClose} wide>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label><span className={labelClass}>Existing Customer</span>
          <select className={inputClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">Walk-in customer</option>
            {overview.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
          </select>
        </label>
        <label><span className={labelClass}>Customer Name</span>
          <input className={inputClass} value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Required for walk-in" />
        </label>
        <label><span className={labelClass}>Customer Phone</span>
          <input className={inputClass} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
        </label>
        <label><span className={labelClass}>Handset in Stock</span>
          <select className={inputClass} value={handsetId} onChange={(e) => setHandsetId(e.target.value)}>
            <option value="">Customer device / none</option>
            {overview.handsets.filter((handset) => handset.status !== 'sold').map((handset) => (
              <option key={handset.id} value={handset.id}>{handset.brandName} {handset.productName} — IMEI {handset.imei1}</option>
            ))}
          </select>
        </label>
        <label><span className={labelClass}>Device</span>
          <input className={inputClass} value={device} onChange={(e) => setDevice(e.target.value)} placeholder="e.g. Samsung Galaxy A55" />
        </label>
        <label><span className={labelClass}>IMEI</span>
          <input className={`${inputClass} tnum`} value={imei} onChange={(e) => setImei(e.target.value)} />
        </label>
        <label className="sm:col-span-2"><span className={labelClass}>Problem *</span>
          <textarea rows={3} className={inputClass} value={problem} onChange={(e) => setProblem(e.target.value)} placeholder="e.g. Screen broken, charging port not working" autoFocus />
        </label>
        <label><span className={labelClass}>Technician</span>
          <input className={inputClass} value={technician} onChange={(e) => setTechnician(e.target.value)} />
        </label>
        <label><span className={labelClass}>Estimated Cost (PKR)</span>
          <input inputMode="decimal" className={`${inputClass} tnum`} value={estimated} onChange={(e) => setEstimated(e.target.value)} />
        </label>
        <label><span className={labelClass}>Advance Paid (PKR)</span>
          <input inputMode="decimal" className={`${inputClass} tnum`} value={advance} onChange={(e) => setAdvance(e.target.value)} placeholder="0" />
        </label>
        <label><span className={labelClass}>Advance Method</span><MethodSelect value={method} onChange={setMethod} /></label>
        <label><span className={labelClass}>Received Date</span>
          <input type="date" className={inputClass} value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
        </label>
        <label><span className={labelClass}>Expected Delivery</span>
          <input type="date" className={inputClass} value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
        </label>
        <label className="sm:col-span-2"><span className={labelClass}>Notes</span>
          <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Accessories received, condition, password hint…" />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            <Plus size={16} />{busy ? 'Saving…' : 'Create Job'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RepairUpdateModal({ repair, onClose, onSaved }: {
  repair: Repair;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [status, setStatus] = useState<RepairStatus>(repair.status);
  const [technician, setTechnician] = useState(repair.technician);
  const [finalCost, setFinalCost] = useState(String(Math.max(repair.costPaisa, repair.estimatedCostPaisa) / 100));
  const [additionalPaid, setAdditionalPaid] = useState('');
  const [method, setMethod] = useState<PaymentMethod>(repair.method);
  const [deliveryDate, setDeliveryDate] = useState(repair.deliveryDate || today());
  const [notes, setNotes] = useState(repair.notes);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const balanceAfter = rupeesToPaisa(finalCost) - repair.paidPaisa - rupeesToPaisa(additionalPaid);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.updateRepair(repair.id, {
        status, technician, finalCostPaisa: rupeesToPaisa(finalCost),
        additionalPaidPaisa: rupeesToPaisa(additionalPaid), method, deliveryDate, notes,
      });
      await onSaved(`Repair ${saved.jobNo} marked ${REPAIR_LABELS[saved.status]}. Balance ${formatPkr(saved.balancePaisa)}.`);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title={`Update ${repair.jobNo}`} subtitle={`${repair.customerName} · ${repair.device} · ${repair.problem}`} onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label><span className={labelClass}>Status</span>
          <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as RepairStatus)}>
            {(Object.keys(REPAIR_LABELS) as RepairStatus[]).map((value) => (
              <option key={value} value={value}>{REPAIR_LABELS[value]}</option>
            ))}
          </select>
        </label>
        <label><span className={labelClass}>Technician</span>
          <input className={inputClass} value={technician} onChange={(e) => setTechnician(e.target.value)} />
        </label>
        <label><span className={labelClass}>Final Cost (PKR)</span>
          <input inputMode="decimal" className={`${inputClass} tnum`} value={finalCost} onChange={(e) => setFinalCost(e.target.value)} />
        </label>
        <label><span className={labelClass}>Payment Received Now (PKR)</span>
          <input inputMode="decimal" className={`${inputClass} tnum`} value={additionalPaid} onChange={(e) => setAdditionalPaid(e.target.value)} placeholder="0" />
        </label>
        <label><span className={labelClass}>Payment Method</span><MethodSelect value={method} onChange={setMethod} /></label>
        <label><span className={labelClass}>Delivery Date</span>
          <input type="date" className={inputClass} value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
        </label>
        <label className="sm:col-span-2"><span className={labelClass}>Notes</span>
          <textarea rows={3} className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <p className="tnum rounded-lg bg-slate-50 px-4 py-3 text-sm dark:bg-slate-800/60 sm:col-span-2">
          Already paid {formatPkr(repair.paidPaisa)} · Balance after this payment <strong>{formatPkr(balanceAfter)}</strong>
          {status === 'delivered' ? ' · Repair income will be recorded on delivery.' : ''}
        </p>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Update Job'}</button>
        </div>
      </form>
    </Modal>
  );
}
