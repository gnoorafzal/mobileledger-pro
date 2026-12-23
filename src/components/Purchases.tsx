import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  BookOpenText, CircleDollarSign, Eye, HandCoins, Pencil, Plus, Power, ReceiptText, Search, Trash2, Truck, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatPkr, rupeesToPaisa } from '../lib/format';
import type {
  PaymentMethod, Product, Purchase, PurchaseDetail, PurchaseInput, PurchaseOverview,
  Supplier, SupplierDetail, SupplierInput,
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

function Badge({ children, tone }: { children: ReactNode; tone: 'green' | 'amber' | 'red' | 'slate' }) {
  const tones = {
    green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    red: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
    slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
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

function usePurchaseOverview() {
  const [overview, setOverview] = useState<PurchaseOverview | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try {
      setOverview(await api.getPurchaseOverview());
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { overview, error, setError, reload };
}

interface SupplierFormState {
  id?: string; name: string; company: string; phone: string; address: string;
  openingRupees: string; notes: string;
}

function SupplierModal({ initial, onClose, onSaved }: {
  initial: SupplierFormState;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof SupplierFormState>(key: K, value: SupplierFormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    const input: SupplierInput = {
      id: form.id, name: form.name, company: form.company, phone: form.phone,
      address: form.address, openingBalancePaisa: rupeesToPaisa(form.openingRupees), notes: form.notes,
    };
    try {
      const saved = await api.saveSupplier(input);
      await onSaved(`Supplier ${saved.name} ${form.id ? 'updated' : 'added'}.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={form.id ? 'Edit Supplier' : 'Add Supplier'} subtitle="Opening balance means money your shop already owes this supplier." onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label><span className={labelClass}>Supplier Name *</span>
          <input className={inputClass} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Ahmed Mobiles" autoFocus />
        </label>
        <label><span className={labelClass}>Company</span>
          <input className={inputClass} value={form.company} onChange={(e) => set('company', e.target.value)} placeholder="Optional" />
        </label>
        <label><span className={labelClass}>Phone</span>
          <input className={inputClass} value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="03xx-xxxxxxx" />
        </label>
        <label><span className={labelClass}>Opening Balance Payable (PKR)</span>
          <input inputMode="decimal" className={`${inputClass} tnum`} value={form.openingRupees} onChange={(e) => set('openingRupees', e.target.value)} placeholder="0" />
        </label>
        <label className="sm:col-span-2"><span className={labelClass}>Address</span>
          <input className={inputClass} value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="Market, city…" />
        </label>
        <label className="sm:col-span-2"><span className={labelClass}>Notes</span>
          <textarea rows={2} className={inputClass} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : form.id ? 'Save Changes' : 'Add Supplier'}</button>
        </div>
      </form>
    </Modal>
  );
}

function PaymentModal({ supplier, purchase, onClose, onSaved }: {
  supplier: Supplier;
  purchase?: Purchase;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const maxBalance = purchase ? purchase.balancePaisa : supplier.balancePaisa;
  const [amount, setAmount] = useState(maxBalance > 0 ? String(maxBalance / 100) : '');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.paySupplier({
        supplierId: supplier.id, purchaseId: purchase?.id,
        amountPaisa: rupeesToPaisa(amount), method, date, reference, notes,
      });
      await onSaved(`Payment recorded for ${saved.name}. Remaining balance ${formatPkr(saved.balancePaisa)}.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Pay ${supplier.name}`}
      subtitle={purchase ? `${purchase.invoiceNo} balance ${formatPkr(purchase.balancePaisa)}` : `Supplier balance ${formatPkr(supplier.balancePaisa)} · allocated to oldest unpaid invoices first`}
      onClose={onClose}
    >
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label><span className={labelClass}>Amount (PKR) *</span>
          <input inputMode="decimal" className={`${inputClass} tnum`} value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </label>
        <label><span className={labelClass}>Payment Method</span>
          <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            <option value="cash">Cash</option><option value="bank">Bank</option>
            <option value="easypaisa">Easypaisa</option><option value="jazzcash">JazzCash</option>
          </select>
        </label>
        <label><span className={labelClass}>Date</span>
          <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label><span className={labelClass}>Reference</span>
          <input className={inputClass} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Transaction / cheque no." />
        </label>
        <label className="sm:col-span-2"><span className={labelClass}>Notes</span>
          <textarea rows={2} className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy || maxBalance <= 0} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Record Payment'}</button>
        </div>
      </form>
    </Modal>
  );
}

function LedgerModal({ detail, onClose, onPay }: {
  detail: SupplierDetail;
  onClose: () => void;
  onPay: () => void;
}) {
  const { supplier, ledger } = detail;
  return (
    <Modal title={`${supplier.name} — Supplier Ledger`} subtitle={`${supplier.company || supplier.phone || 'Supplier account'} · Balance payable ${formatPkr(supplier.balancePaisa)}`} onClose={onClose} wide>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800/60"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Opening</p><p className="tnum mt-1 font-bold">{formatPkr(supplier.openingBalancePaisa)}</p></div>
        <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800/60"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Purchases</p><p className="tnum mt-1 font-bold">{formatPkr(supplier.totalPurchasesPaisa)}</p></div>
        <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800/60"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Paid</p><p className="tnum mt-1 font-bold">{formatPkr(supplier.totalPaidPaisa)}</p></div>
      </div>
      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
            <th className="px-4 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Reference</th>
            <th className="px-4 py-3 font-semibold">Description</th><th className="px-4 py-3 text-right font-semibold">Debit (Paid)</th>
            <th className="px-4 py-3 text-right font-semibold">Credit (Purchase)</th><th className="px-4 py-3 text-right font-semibold">Balance</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {ledger.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No ledger entries yet.</td></tr>
            ) : ledger.map((entry) => (
              <tr key={entry.id}>
                <td className="px-4 py-3">{formatDate(entry.date)}</td>
                <td className="px-4 py-3 font-semibold">{entry.reference}</td>
                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{entry.description}</td>
                <td className="tnum px-4 py-3 text-right">{entry.debitPaisa ? formatPkr(entry.debitPaisa) : '—'}</td>
                <td className="tnum px-4 py-3 text-right">{entry.creditPaisa ? formatPkr(entry.creditPaisa) : '—'}</td>
                <td className="tnum px-4 py-3 text-right font-bold">{formatPkr(entry.balancePaisa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-5 flex justify-end gap-3">
        <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Close</button>
        <button disabled={supplier.balancePaisa <= 0} onClick={onPay} className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"><HandCoins size={16} />Pay Supplier</button>
      </div>
    </Modal>
  );
}

export function SuppliersPage({ onChanged }: { onChanged: () => void }) {
  const { overview, error, setError, reload } = usePurchaseOverview();
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<SupplierFormState | null>(null);
  const [detail, setDetail] = useState<SupplierDetail | null>(null);
  const [paying, setPaying] = useState<Supplier | null>(null);

  const refresh = useCallback(async (text: string) => {
    await reload(); onChanged(); setMessage(text);
  }, [reload, onChanged]);

  const suppliers = useMemo(() => {
    if (!overview) return [];
    const needle = search.trim().toLowerCase();
    return overview.suppliers.filter((supplier) =>
      !needle || `${supplier.name} ${supplier.company} ${supplier.phone}`.toLowerCase().includes(needle));
  }, [overview, search]);

  async function openLedger(supplier: Supplier) {
    setError('');
    try { setDetail(await api.getSupplierDetail(supplier.id)); }
    catch (err) { setError(errorMessage(err)); }
  }

  async function toggleActive(supplier: Supplier) {
    setError('');
    try {
      await api.setSupplierActive(supplier.id, !supplier.isActive);
      await refresh(`Supplier ${supplier.name} ${supplier.isActive ? 'deactivated' : 'reactivated'}.`);
    } catch (err) { setError(errorMessage(err)); }
  }

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading suppliers…'}</p>;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">Suppliers</h2>
            <Badge tone="green">Stage 4 · Working</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">Supplier records, payable balances, ledgers and payments.</p>
        </div>
        <button onClick={() => setForm({ name: '', company: '', phone: '', address: '', openingRupees: '', notes: '' })}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
          <Plus size={17} />Add Supplier
        </button>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Active Suppliers" value={String(overview.totals.supplierCount)} icon={<Truck size={18} />} />
        <Kpi label="Total Purchases" value={formatPkr(overview.totals.totalPurchasesPaisa)} icon={<ReceiptText size={18} />} />
        <Kpi label="Paid on Invoices" value={formatPkr(overview.totals.totalPaidPaisa)} icon={<HandCoins size={18} />} />
        <Kpi label="Total Payable" value={formatPkr(overview.totals.totalPayablePaisa)} icon={<CircleDollarSign size={18} />} />
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="relative max-w-xl">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search supplier, company or phone…" className={`${inputClass} pl-10`} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
              <th className="px-5 py-3 font-semibold">Supplier</th><th className="px-4 py-3 font-semibold">Phone</th>
              <th className="px-4 py-3 font-semibold">Purchases</th><th className="px-4 py-3 font-semibold">Paid</th>
              <th className="px-4 py-3 font-semibold">Balance Payable</th><th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {suppliers.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-500">No suppliers yet. Add your first supplier to start purchasing.</td></tr>
              ) : suppliers.map((supplier) => (
                <tr key={supplier.id}>
                  <td className="px-5 py-3.5"><p className="font-semibold">{supplier.name}</p><p className="text-xs text-slate-500">{supplier.company || supplier.address || '—'}</p></td>
                  <td className="tnum px-4 py-3.5">{supplier.phone || '—'}</td>
                  <td className="tnum px-4 py-3.5">{formatPkr(supplier.totalPurchasesPaisa)}</td>
                  <td className="tnum px-4 py-3.5">{formatPkr(supplier.totalPaidPaisa)}</td>
                  <td className={`tnum px-4 py-3.5 font-bold ${supplier.balancePaisa > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{formatPkr(supplier.balancePaisa)}</td>
                  <td className="px-4 py-3.5"><Badge tone={supplier.isActive ? 'green' : 'red'}>{supplier.isActive ? 'Active' : 'Inactive'}</Badge></td>
                  <td className="px-4 py-3.5">
                    <div className="flex justify-end gap-1.5">
                      <button title="Supplier ledger" onClick={() => void openLedger(supplier)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><BookOpenText size={16} /></button>
                      <button title="Edit supplier" onClick={() => setForm({
                        id: supplier.id, name: supplier.name, company: supplier.company, phone: supplier.phone,
                        address: supplier.address, openingRupees: supplier.openingBalancePaisa ? String(supplier.openingBalancePaisa / 100) : '',
                        notes: supplier.notes,
                      })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil size={15} /></button>
                      <button title={supplier.isActive ? 'Deactivate' : 'Reactivate'} onClick={() => void toggleActive(supplier)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Power size={15} /></button>
                      <button disabled={supplier.balancePaisa <= 0} onClick={() => setPaying(supplier)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">Pay</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {form && <SupplierModal initial={form} onClose={() => setForm(null)} onSaved={refresh} />}
      {detail && <LedgerModal detail={detail} onClose={() => setDetail(null)} onPay={() => { setPaying(detail.supplier); setDetail(null); }} />}
      {paying && <PaymentModal supplier={paying} onClose={() => setPaying(null)} onSaved={refresh} />}
    </div>
  );
}

interface PurchaseLineState {
  key: string; productId: string; quantity: string; unitRupees: string;
  imei1: string; imei2: string; serialNumber: string; sellingRupees: string;
}

function newLine(products: Product[]): PurchaseLineState {
  const product = products[0];
  return {
    key: crypto.randomUUID(), productId: product?.id ?? '', quantity: '1',
    unitRupees: product?.defaultPurchasePaisa ? String(product.defaultPurchasePaisa / 100) : '',
    imei1: '', imei2: '', serialNumber: '',
    sellingRupees: product?.defaultSellingPaisa ? String(product.defaultSellingPaisa / 100) : '',
  };
}

function PurchaseModal({ overview, onClose, onSaved, onOpenSuppliers }: {
  overview: PurchaseOverview;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
  onOpenSuppliers: () => void;
}) {
  const activeSuppliers = overview.suppliers.filter((supplier) => supplier.isActive);
  const [supplierId, setSupplierId] = useState(activeSuppliers[0]?.id ?? '');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [date, setDate] = useState(today());
  const [lines, setLines] = useState<PurchaseLineState[]>([newLine(overview.products)]);
  const [discount, setDiscount] = useState('');
  const [additional, setAdditional] = useState('');
  const [tax, setTax] = useState('');
  const [paid, setPaid] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const productById = useMemo(() => new Map(overview.products.map((product) => [product.id, product])), [overview.products]);
  const subtotal = lines.reduce((sum, line) => {
    const product = productById.get(line.productId);
    const quantity = product?.trackImei ? 1 : Math.max(0, Number(line.quantity) || 0);
    return sum + quantity * rupeesToPaisa(line.unitRupees);
  }, 0);
  const total = subtotal - rupeesToPaisa(discount) + rupeesToPaisa(additional) + rupeesToPaisa(tax);
  const balance = total - rupeesToPaisa(paid);

  function updateLine(key: string, patch: Partial<PurchaseLineState>) {
    setLines((current) => current.map((line) => {
      if (line.key !== key) return line;
      const next = { ...line, ...patch };
      if (patch.productId) {
        const product = productById.get(patch.productId);
        next.quantity = '1';
        next.unitRupees = product?.defaultPurchasePaisa ? String(product.defaultPurchasePaisa / 100) : '';
        next.sellingRupees = product?.defaultSellingPaisa ? String(product.defaultSellingPaisa / 100) : '';
      }
      return next;
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    const input: PurchaseInput = {
      supplierId, supplierInvoiceNo, date,
      discountPaisa: rupeesToPaisa(discount), additionalCostPaisa: rupeesToPaisa(additional),
      taxPaisa: rupeesToPaisa(tax), paidPaisa: rupeesToPaisa(paid), paymentMethod: method, notes,
      lines: lines.map((line) => ({
        productId: line.productId,
        quantity: productById.get(line.productId)?.trackImei ? 1 : Math.max(0, Math.floor(Number(line.quantity) || 0)),
        unitPricePaisa: rupeesToPaisa(line.unitRupees),
        imei1: line.imei1, imei2: line.imei2, serialNumber: line.serialNumber,
        additionalCostPaisa: 0, sellingPricePaisa: rupeesToPaisa(line.sellingRupees),
      })),
    };
    try {
      const saved = await api.createPurchase(input);
      await onSaved(`Purchase ${saved.purchase.invoiceNo} posted — ${saved.purchase.handsetCount} handset(s), total ${formatPkr(saved.purchase.totalPaisa)}, balance ${formatPkr(saved.purchase.balancePaisa)}.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="New Purchase Invoice" subtitle="Mobiles enter stock by IMEI; accessories enter by quantity. Discount, transport and tax are allocated into actual landed cost." onClose={onClose} wide>
      {activeSuppliers.length === 0 || overview.products.length === 0 ? (
        <div className="mt-6 rounded-lg bg-amber-50 px-4 py-4 text-sm font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          {activeSuppliers.length === 0 ? 'Add an active supplier first. ' : 'Add a product first. '}
          <button onClick={onOpenSuppliers} className="font-bold underline">Open Suppliers</button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 grid gap-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label><span className={labelClass}>Supplier *</span>
              <select className={inputClass} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                {activeSuppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
              </select>
            </label>
            <label><span className={labelClass}>Supplier Invoice No.</span>
              <input className={inputClass} value={supplierInvoiceNo} onChange={(e) => setSupplierInvoiceNo(e.target.value)} placeholder="Their bill number" />
            </label>
            <label><span className={labelClass}>Purchase Date</span>
              <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label><span className={labelClass}>Notes</span>
              <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
            </label>
          </div>

          <div className="grid gap-3">
            {lines.map((line, index) => {
              const product = productById.get(line.productId);
              return (
                <div key={line.key} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm font-bold">Item {index + 1} {product ? <Badge tone={product.trackImei ? 'amber' : 'slate'}>{product.trackImei ? 'IMEI Handset' : 'Quantity'}</Badge> : null}</p>
                    <button type="button" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}
                      className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 disabled:opacity-30 dark:hover:bg-red-950"><Trash2 size={16} /></button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="lg:col-span-2"><span className={labelClass}>Product *</span>
                      <select className={inputClass} value={line.productId} onChange={(e) => updateLine(line.key, { productId: e.target.value })}>
                        {overview.products.map((item) => (
                          <option key={item.id} value={item.id}>{item.brandName} · {item.name} {item.model} {[item.ram, item.storage, item.color].filter(Boolean).join(' · ')}</option>
                        ))}
                      </select>
                    </label>
                    {!product?.trackImei && (
                      <label><span className={labelClass}>Quantity *</span>
                        <input inputMode="numeric" className={`${inputClass} tnum`} value={line.quantity} onChange={(e) => updateLine(line.key, { quantity: e.target.value })} />
                      </label>
                    )}
                    <label><span className={labelClass}>Unit Purchase Price (PKR) *</span>
                      <input inputMode="decimal" className={`${inputClass} tnum`} value={line.unitRupees} onChange={(e) => updateLine(line.key, { unitRupees: e.target.value })} />
                    </label>
                    {product?.trackImei && (
                      <>
                        <label><span className={labelClass}>IMEI 1 *</span>
                          <input inputMode="numeric" className={`${inputClass} tnum`} value={line.imei1} onChange={(e) => updateLine(line.key, { imei1: e.target.value })} placeholder="15-digit IMEI" />
                        </label>
                        <label><span className={labelClass}>IMEI 2</span>
                          <input inputMode="numeric" className={`${inputClass} tnum`} value={line.imei2} onChange={(e) => updateLine(line.key, { imei2: e.target.value })} placeholder="Optional" />
                        </label>
                        <label><span className={labelClass}>Serial Number</span>
                          <input className={inputClass} value={line.serialNumber} onChange={(e) => updateLine(line.key, { serialNumber: e.target.value })} placeholder="Optional" />
                        </label>
                        <label><span className={labelClass}>Selling Price (PKR)</span>
                          <input inputMode="decimal" className={`${inputClass} tnum`} value={line.sellingRupees} onChange={(e) => updateLine(line.key, { sellingRupees: e.target.value })} />
                        </label>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            <button type="button" onClick={() => setLines((current) => [...current, newLine(overview.products)])}
              className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
              <Plus size={16} />Add Another Item / Handset
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className={labelClass}>Discount (PKR)</span>
                <input inputMode="decimal" className={`${inputClass} tnum`} value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
              </label>
              <label><span className={labelClass}>Additional Cost / Transport (PKR)</span>
                <input inputMode="decimal" className={`${inputClass} tnum`} value={additional} onChange={(e) => setAdditional(e.target.value)} placeholder="0" />
              </label>
              <label><span className={labelClass}>Tax (PKR)</span>
                <input inputMode="decimal" className={`${inputClass} tnum`} value={tax} onChange={(e) => setTax(e.target.value)} placeholder="0" />
              </label>
              <label><span className={labelClass}>Paid Now (PKR)</span>
                <input inputMode="decimal" className={`${inputClass} tnum`} value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="0" />
              </label>
              <label><span className={labelClass}>Payment Method</span>
                <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                  <option value="cash">Cash</option><option value="bank">Bank</option>
                  <option value="easypaisa">Easypaisa</option><option value="jazzcash">JazzCash</option>
                </select>
              </label>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/60">
              <div className="flex justify-between py-1"><span className="text-slate-500">Subtotal</span><strong className="tnum">{formatPkr(subtotal)}</strong></div>
              <div className="flex justify-between py-1"><span className="text-slate-500">Discount</span><strong className="tnum">− {formatPkr(rupeesToPaisa(discount))}</strong></div>
              <div className="flex justify-between py-1"><span className="text-slate-500">Additional + Tax</span><strong className="tnum">+ {formatPkr(rupeesToPaisa(additional) + rupeesToPaisa(tax))}</strong></div>
              <div className="mt-2 flex justify-between border-t border-slate-200 py-2 dark:border-slate-700"><span className="font-semibold">Invoice Total</span><strong className="tnum">{formatPkr(total)}</strong></div>
              <div className="flex justify-between py-1"><span className="text-slate-500">Paid Now</span><strong className="tnum">{formatPkr(rupeesToPaisa(paid))}</strong></div>
              <div className="flex justify-between py-1"><span className="font-semibold">Balance Payable</span><strong className={`tnum ${balance > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{formatPkr(balance)}</strong></div>
            </div>
          </div>

          {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
            <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Posting…' : 'Post Purchase Invoice'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function PurchaseDetailModal({ detail, onClose, onPay }: {
  detail: PurchaseDetail;
  onClose: () => void;
  onPay: () => void;
}) {
  const { purchase, items } = detail;
  return (
    <Modal title={`${purchase.invoiceNo} — ${purchase.supplierName}`} subtitle={`${formatDate(purchase.date)}${purchase.supplierInvoiceNo ? ` · Supplier invoice ${purchase.supplierInvoiceNo}` : ''}`} onClose={onClose} wide>
      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
            <th className="px-4 py-3 font-semibold">Item</th><th className="px-4 py-3 font-semibold">IMEI / Serial</th>
            <th className="px-4 py-3 text-right font-semibold">Qty</th><th className="px-4 py-3 text-right font-semibold">Unit Price</th>
            <th className="px-4 py-3 text-right font-semibold">Line Total</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3 font-semibold">{item.productName}</td>
                <td className="tnum px-4 py-3 text-slate-600 dark:text-slate-300">
                  {item.imei1 ? `${item.imei1}${item.imei2 ? ` / ${item.imei2}` : ''}` : 'Quantity item'}
                  {item.serialNumber ? <span className="block text-xs">S/N {item.serialNumber}</span> : null}
                </td>
                <td className="tnum px-4 py-3 text-right">{item.quantity}</td>
                <td className="tnum px-4 py-3 text-right">{formatPkr(item.unitPricePaisa)}</td>
                <td className="tnum px-4 py-3 text-right font-semibold">{formatPkr(item.lineTotalPaisa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ml-auto mt-5 w-full max-w-sm rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/60">
        <div className="flex justify-between py-1"><span className="text-slate-500">Subtotal</span><strong className="tnum">{formatPkr(purchase.subtotalPaisa)}</strong></div>
        <div className="flex justify-between py-1"><span className="text-slate-500">Discount</span><strong className="tnum">− {formatPkr(purchase.discountPaisa)}</strong></div>
        <div className="flex justify-between py-1"><span className="text-slate-500">Additional Cost</span><strong className="tnum">+ {formatPkr(purchase.additionalCostPaisa)}</strong></div>
        <div className="flex justify-between py-1"><span className="text-slate-500">Tax</span><strong className="tnum">+ {formatPkr(purchase.taxPaisa)}</strong></div>
        <div className="mt-2 flex justify-between border-t border-slate-200 py-2 dark:border-slate-700"><span className="font-semibold">Total</span><strong className="tnum">{formatPkr(purchase.totalPaisa)}</strong></div>
        <div className="flex justify-between py-1"><span className="text-slate-500">Paid</span><strong className="tnum">{formatPkr(purchase.paidPaisa)}</strong></div>
        <div className="flex justify-between py-1"><span className="font-semibold">Balance</span><strong className={`tnum ${purchase.balancePaisa > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{formatPkr(purchase.balancePaisa)}</strong></div>
      </div>
      <div className="mt-5 flex justify-end gap-3">
        <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Close</button>
        <button disabled={purchase.balancePaisa <= 0} onClick={onPay} className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"><HandCoins size={16} />Pay Balance</button>
      </div>
    </Modal>
  );
}

export function PurchasesPage({ onChanged, onOpenSuppliers }: { onChanged: () => void; onOpenSuppliers: () => void }) {
  const { overview, error, setError, reload } = usePurchaseOverview();
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<PurchaseDetail | null>(null);
  const [paying, setPaying] = useState<{ supplier: Supplier; purchase: Purchase } | null>(null);

  const refresh = useCallback(async (text: string) => {
    await reload(); onChanged(); setMessage(text);
  }, [reload, onChanged]);

  const purchases = useMemo(() => {
    if (!overview) return [];
    const needle = search.trim().toLowerCase();
    return overview.purchases.filter((purchase) =>
      !needle || `${purchase.invoiceNo} ${purchase.supplierInvoiceNo} ${purchase.supplierName}`.toLowerCase().includes(needle));
  }, [overview, search]);

  async function openDetail(purchase: Purchase) {
    setError('');
    try { setDetail(await api.getPurchaseDetail(purchase.id)); }
    catch (err) { setError(errorMessage(err)); }
  }

  function payPurchase(purchase: Purchase) {
    const supplier = overview?.suppliers.find((item) => item.id === purchase.supplierId);
    if (supplier) setPaying({ supplier, purchase });
  }

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading purchases…'}</p>;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">Purchases</h2>
            <Badge tone="green">Stage 4 · Working</Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">Purchase invoices that create IMEI handsets and accessory stock, post inventory/payable journals, and track partial payments.</p>
        </div>
        <button onClick={() => setCreating(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
          <Plus size={17} />New Purchase
        </button>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Purchase Invoices" value={String(overview.totals.purchaseCount)} icon={<ReceiptText size={18} />} />
        <Kpi label="Total Purchases" value={formatPkr(overview.totals.totalPurchasesPaisa)} icon={<CircleDollarSign size={18} />} />
        <Kpi label="Paid on Invoices" value={formatPkr(overview.totals.totalPaidPaisa)} icon={<HandCoins size={18} />} />
        <Kpi label="Supplier Payable" value={formatPkr(overview.totals.totalPayablePaisa)} icon={<Truck size={18} />} />
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="relative max-w-xl">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice number or supplier…" className={`${inputClass} pl-10`} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-sm">
            <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
              <th className="px-5 py-3 font-semibold">Invoice</th><th className="px-4 py-3 font-semibold">Supplier</th>
              <th className="px-4 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Items</th>
              <th className="px-4 py-3 font-semibold">Total</th><th className="px-4 py-3 font-semibold">Paid</th>
              <th className="px-4 py-3 font-semibold">Balance</th><th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {purchases.length === 0 ? (
                <tr><td colSpan={9} className="px-5 py-10 text-center text-slate-500">No purchase invoices yet. Create the first purchase from a supplier.</td></tr>
              ) : purchases.map((purchase) => (
                <tr key={purchase.id}>
                  <td className="px-5 py-3.5"><p className="font-semibold">{purchase.invoiceNo}</p><p className="text-xs text-slate-500">{purchase.supplierInvoiceNo || 'No supplier invoice no.'}</p></td>
                  <td className="px-4 py-3.5 font-semibold">{purchase.supplierName}</td>
                  <td className="px-4 py-3.5">{formatDate(purchase.date)}</td>
                  <td className="tnum px-4 py-3.5">{purchase.itemCount} lines · {purchase.handsetCount} IMEI</td>
                  <td className="tnum px-4 py-3.5 font-semibold">{formatPkr(purchase.totalPaisa)}</td>
                  <td className="tnum px-4 py-3.5">{formatPkr(purchase.paidPaisa)}</td>
                  <td className={`tnum px-4 py-3.5 font-bold ${purchase.balancePaisa > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{formatPkr(purchase.balancePaisa)}</td>
                  <td className="px-4 py-3.5">
                    <Badge tone={purchase.balancePaisa === 0 ? 'green' : purchase.paidPaisa > 0 ? 'amber' : 'red'}>
                      {purchase.balancePaisa === 0 ? 'Paid' : purchase.paidPaisa > 0 ? 'Partially Paid' : 'Unpaid'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex justify-end gap-1.5">
                      <button title="View invoice" onClick={() => void openDetail(purchase)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Eye size={16} /></button>
                      <button disabled={purchase.balancePaisa <= 0} onClick={() => payPurchase(purchase)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">Pay</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {creating && <PurchaseModal overview={overview} onClose={() => setCreating(false)} onSaved={refresh} onOpenSuppliers={onOpenSuppliers} />}
      {detail && <PurchaseDetailModal detail={detail} onClose={() => setDetail(null)} onPay={() => { payPurchase(detail.purchase); setDetail(null); }} />}
      {paying && <PaymentModal supplier={paying.supplier} purchase={paying.purchase} onClose={() => setPaying(null)} onSaved={refresh} />}
    </div>
  );
}
