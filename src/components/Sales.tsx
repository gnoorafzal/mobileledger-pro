import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  BookOpenText, CircleDollarSign, Eye, HandCoins, Pencil, Plus, Power, Printer,
  ReceiptText, Search, ShoppingCart, Trash2, Users, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatPkr, rupeesToPaisa } from '../lib/format';
import type {
  Customer, CustomerDetail, CustomerInput, Handset, PaymentMethod, Product,
  Sale, SaleDetail, SaleInput, SaleOverview,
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

function useSaleOverview() {
  const [overview, setOverview] = useState<SaleOverview | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try {
      setOverview(await api.getSaleOverview());
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { overview, error, setError, reload };
}

interface CustomerFormState {
  id?: string; name: string; phone: string; cnic: string; address: string;
  openingRupees: string; notes: string;
}

function CustomerModal({ initial, onClose, onSaved }: {
  initial: CustomerFormState;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof CustomerFormState>(key: K, value: CustomerFormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    const input: CustomerInput = {
      id: form.id, name: form.name, phone: form.phone, cnic: form.cnic,
      address: form.address, openingBalancePaisa: rupeesToPaisa(form.openingRupees), notes: form.notes,
    };
    try {
      const saved = await api.saveCustomer(input);
      await onSaved(`Customer ${saved.name} ${form.id ? 'updated' : 'added'}.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={form.id ? 'Edit Customer' : 'Add Customer'} subtitle="Opening balance means this customer already owes your shop money." onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label><span className={labelClass}>Customer Name *</span>
          <input className={inputClass} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Ali Raza" autoFocus />
        </label>
        <label><span className={labelClass}>Phone</span>
          <input className={inputClass} value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="03xx-xxxxxxx" />
        </label>
        <label><span className={labelClass}>CNIC</span>
          <input className={inputClass} value={form.cnic} onChange={(e) => set('cnic', e.target.value)} placeholder="Optional" />
        </label>
        <label><span className={labelClass}>Opening Balance Receivable (PKR)</span>
          <input inputMode="decimal" className={`${inputClass} tnum`} value={form.openingRupees} onChange={(e) => set('openingRupees', e.target.value)} placeholder="0" />
        </label>
        <label className="sm:col-span-2"><span className={labelClass}>Address</span>
          <input className={inputClass} value={form.address} onChange={(e) => set('address', e.target.value)} />
        </label>
        <label className="sm:col-span-2"><span className={labelClass}>Notes</span>
          <textarea rows={2} className={inputClass} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : form.id ? 'Save Changes' : 'Add Customer'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ReceiptModal({ customer, sale, onClose, onSaved }: {
  customer: Customer;
  sale?: Sale;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const maxBalance = sale ? sale.balancePaisa : customer.balancePaisa;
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
      const saved = await api.receiveCustomerPayment({
        customerId: customer.id, saleId: sale?.id,
        amountPaisa: rupeesToPaisa(amount), method, date, reference, notes,
      });
      await onSaved(`Receipt recorded from ${saved.name}. Remaining balance ${formatPkr(saved.balancePaisa)}.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Receive from ${customer.name}`}
      subtitle={sale ? `${sale.invoiceNo} balance ${formatPkr(sale.balancePaisa)}` : `Customer balance ${formatPkr(customer.balancePaisa)} · allocated to oldest unpaid invoices first`}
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
          <input className={inputClass} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Transaction no." />
        </label>
        <label className="sm:col-span-2"><span className={labelClass}>Notes</span>
          <textarea rows={2} className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy || maxBalance <= 0} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Record Receipt'}</button>
        </div>
      </form>
    </Modal>
  );
}

function CustomerLedgerModal({ detail, onClose, onReceive }: {
  detail: CustomerDetail;
  onClose: () => void;
  onReceive: () => void;
}) {
  const { customer, ledger } = detail;
  return (
    <Modal title={`${customer.name} — Customer Ledger`} subtitle={`${customer.phone || 'Customer account'} · Balance receivable ${formatPkr(customer.balancePaisa)}`} onClose={onClose} wide>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800/60"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Opening</p><p className="tnum mt-1 font-bold">{formatPkr(customer.openingBalancePaisa)}</p></div>
        <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800/60"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Sales</p><p className="tnum mt-1 font-bold">{formatPkr(customer.totalSalesPaisa)}</p></div>
        <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800/60"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Received</p><p className="tnum mt-1 font-bold">{formatPkr(customer.totalPaidPaisa)}</p></div>
      </div>
      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
            <th className="px-4 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Reference</th>
            <th className="px-4 py-3 font-semibold">Description</th><th className="px-4 py-3 text-right font-semibold">Debit (Sale)</th>
            <th className="px-4 py-3 text-right font-semibold">Credit (Received)</th><th className="px-4 py-3 text-right font-semibold">Balance</th>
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
        <button disabled={customer.balancePaisa <= 0} onClick={onReceive} className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"><HandCoins size={16} />Receive Payment</button>
      </div>
    </Modal>
  );
}

export function CustomersPage({ onChanged }: { onChanged: () => void }) {
  const { overview, error, setError, reload } = useSaleOverview();
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<CustomerFormState | null>(null);
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [receiving, setReceiving] = useState<Customer | null>(null);

  const refresh = useCallback(async (text: string) => {
    await reload(); onChanged(); setMessage(text);
  }, [reload, onChanged]);

  const customers = useMemo(() => {
    if (!overview) return [];
    const needle = search.trim().toLowerCase();
    return overview.customers.filter((customer) =>
      !needle || `${customer.name} ${customer.phone} ${customer.cnic}`.toLowerCase().includes(needle));
  }, [overview, search]);

  async function openLedger(customer: Customer) {
    setError('');
    try { setDetail(await api.getCustomerDetail(customer.id)); }
    catch (err) { setError(errorMessage(err)); }
  }

  async function toggleActive(customer: Customer) {
    setError('');
    try {
      await api.setCustomerActive(customer.id, !customer.isActive);
      await refresh(`Customer ${customer.name} ${customer.isActive ? 'deactivated' : 'reactivated'}.`);
    } catch (err) { setError(errorMessage(err)); }
  }

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading customers…'}</p>;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">Customers</h2>
            <Badge tone="green">Stage 5 · Working</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">Customer records, credit balances, ledgers and receipts.</p>
        </div>
        <button onClick={() => setForm({ name: '', phone: '', cnic: '', address: '', openingRupees: '', notes: '' })}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
          <Plus size={17} />Add Customer
        </button>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Active Customers" value={String(overview.totals.customerCount)} icon={<Users size={18} />} />
        <Kpi label="Total Sales" value={formatPkr(overview.totals.totalSalesPaisa)} icon={<ReceiptText size={18} />} />
        <Kpi label="Gross Profit" value={formatPkr(overview.totals.totalProfitPaisa)} icon={<CircleDollarSign size={18} />} />
        <Kpi label="Total Receivable" value={formatPkr(overview.totals.totalReceivablePaisa)} icon={<HandCoins size={18} />} />
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="relative max-w-xl">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer, phone or CNIC…" className={`${inputClass} pl-10`} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
              <th className="px-5 py-3 font-semibold">Customer</th><th className="px-4 py-3 font-semibold">Phone</th>
              <th className="px-4 py-3 font-semibold">Sales</th><th className="px-4 py-3 font-semibold">Received</th>
              <th className="px-4 py-3 font-semibold">Balance Receivable</th><th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {customers.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-500">No customers yet. Walk-in sales work without a customer; add customers for credit sales.</td></tr>
              ) : customers.map((customer) => (
                <tr key={customer.id}>
                  <td className="px-5 py-3.5"><p className="font-semibold">{customer.name}</p><p className="text-xs text-slate-500">{customer.address || customer.cnic || '—'}</p></td>
                  <td className="tnum px-4 py-3.5">{customer.phone || '—'}</td>
                  <td className="tnum px-4 py-3.5">{formatPkr(customer.totalSalesPaisa)}</td>
                  <td className="tnum px-4 py-3.5">{formatPkr(customer.totalPaidPaisa)}</td>
                  <td className={`tnum px-4 py-3.5 font-bold ${customer.balancePaisa > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{formatPkr(customer.balancePaisa)}</td>
                  <td className="px-4 py-3.5"><Badge tone={customer.isActive ? 'green' : 'red'}>{customer.isActive ? 'Active' : 'Inactive'}</Badge></td>
                  <td className="px-4 py-3.5">
                    <div className="flex justify-end gap-1.5">
                      <button title="Customer ledger" onClick={() => void openLedger(customer)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><BookOpenText size={16} /></button>
                      <button title="Edit customer" onClick={() => setForm({
                        id: customer.id, name: customer.name, phone: customer.phone, cnic: customer.cnic,
                        address: customer.address, openingRupees: customer.openingBalancePaisa ? String(customer.openingBalancePaisa / 100) : '',
                        notes: customer.notes,
                      })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil size={15} /></button>
                      <button title={customer.isActive ? 'Deactivate' : 'Reactivate'} onClick={() => void toggleActive(customer)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Power size={15} /></button>
                      <button disabled={customer.balancePaisa <= 0} onClick={() => setReceiving(customer)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">Receive</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {form && <CustomerModal initial={form} onClose={() => setForm(null)} onSaved={refresh} />}
      {detail && <CustomerLedgerModal detail={detail} onClose={() => setDetail(null)} onReceive={() => { setReceiving(detail.customer); setDetail(null); }} />}
      {receiving && <ReceiptModal customer={receiving} onClose={() => setReceiving(null)} onSaved={refresh} />}
    </div>
  );
}

interface CartLine {
  key: string;
  productId: string;
  handsetId?: string;
  title: string;
  subtitle: string;
  quantity: number;
  unitRupees: string;
  unitCostPaisa: number;
  maxQuantity: number;
}

function PosModal({ overview, onClose, onSaved, onOpenCustomers }: {
  overview: SaleOverview;
  onClose: () => void;
  onSaved: (detail: SaleDetail) => Promise<void>;
  onOpenCustomers: () => void;
}) {
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [date, setDate] = useState(today());
  const [discount, setDiscount] = useState('');
  const [tax, setTax] = useState('');
  const [paid, setPaid] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const needle = search.trim().toLowerCase();
  const handsetResults = overview.handsets
    .filter((handset) => !cart.some((line) => line.handsetId === handset.id))
    .filter((handset) => !needle || `${handset.imei1} ${handset.imei2} ${handset.serialNumber} ${handset.brandName} ${handset.productName}`.toLowerCase().includes(needle))
    .slice(0, 8);
  const productResults = overview.products
    .filter((product) => product.quantityOnHand > 0)
    .filter((product) => !needle || `${product.brandName} ${product.name} ${product.model} ${product.barcode}`.toLowerCase().includes(needle))
    .slice(0, 8);

  const subtotal = cart.reduce((sum, line) => sum + line.quantity * rupeesToPaisa(line.unitRupees), 0);
  const cost = cart.reduce((sum, line) => sum + line.quantity * line.unitCostPaisa, 0);
  const total = subtotal - rupeesToPaisa(discount) + rupeesToPaisa(tax);
  const profit = subtotal - rupeesToPaisa(discount) - cost;
  const balance = total - rupeesToPaisa(paid);

  function addHandset(handset: Handset) {
    setCart((current) => [...current, {
      key: crypto.randomUUID(), productId: handset.productId, handsetId: handset.id,
      title: handset.productName, subtitle: `IMEI ${handset.imei1}${handset.imei2 ? ` / ${handset.imei2}` : ''}`,
      quantity: 1, unitRupees: handset.sellingPricePaisa ? String(handset.sellingPricePaisa / 100) : '',
      unitCostPaisa: handset.totalCostPaisa, maxQuantity: 1,
    }]);
    setSearch('');
  }

  function addProduct(product: Product) {
    setCart((current) => {
      const existing = current.find((line) => !line.handsetId && line.productId === product.id);
      if (existing) {
        return current.map((line) => line.key === existing.key
          ? { ...line, quantity: Math.min(line.maxQuantity, line.quantity + 1) }
          : line);
      }
      return [...current, {
        key: crypto.randomUUID(), productId: product.id,
        title: `${product.name} ${product.model}`.trim(), subtitle: `${product.brandName} · ${product.quantityOnHand} in stock`,
        quantity: 1, unitRupees: product.defaultSellingPaisa ? String(product.defaultSellingPaisa / 100) : '',
        unitCostPaisa: product.avgCostPaisa > 0 ? product.avgCostPaisa : product.defaultPurchasePaisa,
        maxQuantity: product.quantityOnHand,
      }];
    });
    setSearch('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    const input: SaleInput = {
      customerId: customerId || null, date,
      discountPaisa: rupeesToPaisa(discount), taxPaisa: rupeesToPaisa(tax),
      paidPaisa: rupeesToPaisa(paid), paymentMethod: method, notes,
      lines: cart.map((line) => ({
        productId: line.productId, handsetId: line.handsetId,
        quantity: line.quantity, unitPricePaisa: rupeesToPaisa(line.unitRupees),
      })),
    };
    try {
      const saved = await api.createSale(input);
      await onSaved(saved);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="New Sale — POS" subtitle="Search IMEI, serial, model or accessory, add to cart, then complete the sale." onClose={onClose} wide>
      <form onSubmit={submit} className="mt-6 grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="grid content-start gap-4">
          <div className="relative">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search IMEI, serial, brand, model or accessory…" className={`${inputClass} pl-10`} autoFocus />
          </div>

          {(handsetResults.length > 0 || productResults.length > 0) && (
            <div className="grid max-h-64 gap-1 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-800">
              {handsetResults.map((handset) => (
                <button type="button" key={handset.id} onClick={() => addHandset(handset)}
                  className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-blue-50 dark:hover:bg-blue-950">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{handset.brandName} · {handset.productName}</span>
                    <span className="tnum block truncate text-xs text-slate-500">IMEI {handset.imei1} · {handset.status.replaceAll('_', ' ')}</span>
                  </span>
                  <span className="tnum shrink-0 text-sm font-bold">{formatPkr(handset.sellingPricePaisa)}</span>
                </button>
              ))}
              {productResults.map((product) => (
                <button type="button" key={product.id} onClick={() => addProduct(product)}
                  className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-blue-50 dark:hover:bg-blue-950">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{product.name} {product.model}</span>
                    <span className="block truncate text-xs text-slate-500">{product.brandName} · {product.quantityOnHand} in stock</span>
                  </span>
                  <span className="tnum shrink-0 text-sm font-bold">{formatPkr(product.defaultSellingPaisa)}</span>
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-2">
            {cart.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700">
                Cart is empty. Search above and tap an item to add it.
              </p>
            ) : cart.map((line) => (
              <div key={line.key} className="grid items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800 sm:grid-cols-[1fr_90px_140px_36px]">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{line.title}</p>
                  <p className="tnum truncate text-xs text-slate-500">{line.subtitle}</p>
                </div>
                {line.handsetId ? (
                  <span className="tnum text-center text-sm font-semibold">Qty 1</span>
                ) : (
                  <input inputMode="numeric" className={`${inputClass} tnum text-center`} value={line.quantity}
                    onChange={(e) => setCart((current) => current.map((item) => item.key === line.key
                      ? { ...item, quantity: Math.max(1, Math.min(line.maxQuantity, Math.floor(Number(e.target.value) || 1))) }
                      : item))} />
                )}
                <input inputMode="decimal" className={`${inputClass} tnum`} value={line.unitRupees} placeholder="Selling price"
                  onChange={(e) => setCart((current) => current.map((item) => item.key === line.key ? { ...item, unitRupees: e.target.value } : item))} />
                <button type="button" onClick={() => setCart((current) => current.filter((item) => item.key !== line.key))}
                  className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 size={16} /></button>
              </div>
            ))}
          </div>
        </div>

        <div className="grid content-start gap-4">
          <label><span className={labelClass}>Customer</span>
            <select className={inputClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Walk-in Customer (full payment)</option>
              {overview.customers.filter((customer) => customer.isActive).map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.name}{customer.phone ? ` · ${customer.phone}` : ''}</option>
              ))}
            </select>
            <button type="button" onClick={onOpenCustomers} className="mt-1.5 text-[13px] font-semibold text-blue-600 hover:underline">Add a new customer</button>
          </label>
          <label><span className={labelClass}>Sale Date</span>
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label><span className={labelClass}>Discount (PKR)</span>
              <input inputMode="decimal" className={`${inputClass} tnum`} value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
            </label>
            <label><span className={labelClass}>Tax (PKR)</span>
              <input inputMode="decimal" className={`${inputClass} tnum`} value={tax} onChange={(e) => setTax(e.target.value)} placeholder="0" />
            </label>
            <label><span className={labelClass}>Paid Now (PKR)</span>
              <input inputMode="decimal" className={`${inputClass} tnum`} value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="0" />
            </label>
            <label><span className={labelClass}>Method</span>
              <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                <option value="cash">Cash</option><option value="bank">Bank</option>
                <option value="easypaisa">Easypaisa</option><option value="jazzcash">JazzCash</option>
              </select>
            </label>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/60">
            <div className="flex justify-between py-1"><span className="text-slate-500">Subtotal</span><strong className="tnum">{formatPkr(subtotal)}</strong></div>
            <div className="flex justify-between py-1"><span className="text-slate-500">Discount</span><strong className="tnum">− {formatPkr(rupeesToPaisa(discount))}</strong></div>
            <div className="flex justify-between py-1"><span className="text-slate-500">Tax</span><strong className="tnum">+ {formatPkr(rupeesToPaisa(tax))}</strong></div>
            <div className="mt-2 flex justify-between border-t border-slate-200 py-2 dark:border-slate-700"><span className="font-semibold">Total</span><strong className="tnum">{formatPkr(total)}</strong></div>
            <div className="flex justify-between py-1"><span className="text-slate-500">Paid</span><strong className="tnum">{formatPkr(rupeesToPaisa(paid))}</strong></div>
            <div className="flex justify-between py-1"><span className="font-semibold">Balance</span><strong className={`tnum ${balance > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{formatPkr(balance)}</strong></div>
            <div className="mt-2 flex justify-between border-t border-slate-200 py-2 dark:border-slate-700"><span className="text-slate-500">Actual Gross Profit</span><strong className={`tnum ${profit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatPkr(profit)}</strong></div>
          </div>
          <label><span className={labelClass}>Notes</span>
            <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
          </label>
          {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="flex-1 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
            <button disabled={busy || cart.length === 0} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              <ShoppingCart size={16} />{busy ? 'Completing…' : 'Complete Sale'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function InvoiceModal({ detail, onClose, onReceive }: {
  detail: SaleDetail;
  onClose: () => void;
  onReceive: () => void;
}) {
  const { sale, items, shop } = detail;
  return (
    <Modal title={`${sale.invoiceNo} — Sale Invoice`} subtitle={`${sale.customerName} · ${formatDate(sale.date)}`} onClose={onClose} wide>
      <div id="invoice-print" className="mt-5 rounded-xl border border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h4 className="text-xl font-bold">{shop?.shopName ?? 'MobileLedger Pro'}</h4>
            {shop?.address && <p className="mt-1 text-sm text-slate-600">{shop.address}</p>}
            {shop?.phone && <p className="text-sm text-slate-600">{shop.phone}</p>}
          </div>
          <div className="text-right text-sm">
            <p className="font-bold">Invoice {sale.invoiceNo}</p>
            <p className="text-slate-600">{formatDate(sale.date)}</p>
          </div>
        </div>
        <div className="py-4 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Customer</p>
          <p className="mt-1 font-bold">{sale.customerName}</p>
          {sale.customerPhone && <p className="text-slate-600">{sale.customerPhone}</p>}
        </div>
        <table className="w-full text-left text-sm">
          <thead><tr className="border-y border-slate-200 text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2.5 pr-3 font-semibold">Item</th>
            <th className="py-2.5 pr-3 font-semibold">IMEI / Serial</th>
            <th className="py-2.5 pr-3 text-right font-semibold">Qty</th>
            <th className="py-2.5 pr-3 text-right font-semibold">Price</th>
            <th className="py-2.5 text-right font-semibold">Amount</th>
          </tr></thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-slate-100">
                <td className="py-3 pr-3 font-semibold">{item.productName}</td>
                <td className="tnum py-3 pr-3 text-slate-600">
                  {item.imei1 ? `${item.imei1}${item.imei2 ? ` / ${item.imei2}` : ''}` : '—'}
                  {item.serialNumber ? <span className="block text-xs">S/N {item.serialNumber}</span> : null}
                </td>
                <td className="tnum py-3 pr-3 text-right">{item.quantity}</td>
                <td className="tnum py-3 pr-3 text-right">{formatPkr(item.unitPricePaisa)}</td>
                <td className="tnum py-3 text-right font-semibold">{formatPkr(item.lineTotalPaisa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="ml-auto mt-4 w-full max-w-xs text-sm">
          <div className="flex justify-between py-1"><span className="text-slate-600">Subtotal</span><strong className="tnum">{formatPkr(sale.subtotalPaisa)}</strong></div>
          <div className="flex justify-between py-1"><span className="text-slate-600">Discount</span><strong className="tnum">− {formatPkr(sale.discountPaisa)}</strong></div>
          <div className="flex justify-between py-1"><span className="text-slate-600">Tax</span><strong className="tnum">+ {formatPkr(sale.taxPaisa)}</strong></div>
          <div className="mt-1 flex justify-between border-t border-slate-200 py-2"><span className="font-bold">Total</span><strong className="tnum">{formatPkr(sale.totalPaisa)}</strong></div>
          <div className="flex justify-between py-1"><span className="text-slate-600">Paid</span><strong className="tnum">{formatPkr(sale.paidPaisa)}</strong></div>
          <div className="flex justify-between py-1"><span className="font-bold">Balance</span><strong className="tnum">{formatPkr(sale.balancePaisa)}</strong></div>
        </div>
        <p className="mt-6 border-t border-slate-200 pt-4 text-center text-sm text-slate-600">Thank you for your purchase.</p>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Close</button>
        <button disabled={sale.balancePaisa <= 0 || !sale.customerId} onClick={onReceive}
          className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">
          <HandCoins size={16} />Receive Balance
        </button>
        <button onClick={() => window.print()} className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
          <Printer size={16} />Print Invoice
        </button>
      </div>
    </Modal>
  );
}

export function SalesPage({ onChanged, onOpenCustomers }: { onChanged: () => void; onOpenCustomers: () => void }) {
  const { overview, error, setError, reload } = useSaleOverview();
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<SaleDetail | null>(null);
  const [receiving, setReceiving] = useState<{ customer: Customer; sale: Sale } | null>(null);

  const refresh = useCallback(async (text: string) => {
    await reload(); onChanged(); setMessage(text);
  }, [reload, onChanged]);

  const sales = useMemo(() => {
    if (!overview) return [];
    const needle = search.trim().toLowerCase();
    return overview.sales.filter((sale) =>
      !needle || `${sale.invoiceNo} ${sale.customerName} ${sale.customerPhone}`.toLowerCase().includes(needle));
  }, [overview, search]);

  async function openDetail(sale: Sale) {
    setError('');
    try { setDetail(await api.getSaleDetail(sale.id)); }
    catch (err) { setError(errorMessage(err)); }
  }

  function receiveSale(sale: Sale) {
    const customer = overview?.customers.find((item) => item.id === sale.customerId);
    if (customer) setReceiving({ customer, sale });
  }

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading sales…'}</p>;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">Sales &amp; POS</h2>
            <Badge tone="green">Stage 5 · Working</Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">Sell exact IMEI handsets and accessories, collect full or partial payment, and print the invoice.</p>
        </div>
        <button onClick={() => setCreating(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
          <ShoppingCart size={17} />New Sale
        </button>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Sale Invoices" value={String(overview.totals.saleCount)} icon={<ReceiptText size={18} />} />
        <Kpi label="Total Sales" value={formatPkr(overview.totals.totalSalesPaisa)} icon={<CircleDollarSign size={18} />} />
        <Kpi label="Gross Profit" value={formatPkr(overview.totals.totalProfitPaisa)} icon={<HandCoins size={18} />} />
        <Kpi label="Customer Receivable" value={formatPkr(overview.totals.totalReceivablePaisa)} icon={<Users size={18} />} />
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="relative max-w-xl">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice or customer…" className={`${inputClass} pl-10`} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-sm">
            <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
              <th className="px-5 py-3 font-semibold">Invoice</th><th className="px-4 py-3 font-semibold">Customer</th>
              <th className="px-4 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Items</th>
              <th className="px-4 py-3 font-semibold">Total</th><th className="px-4 py-3 font-semibold">Profit</th>
              <th className="px-4 py-3 font-semibold">Paid</th><th className="px-4 py-3 font-semibold">Balance</th>
              <th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sales.length === 0 ? (
                <tr><td colSpan={10} className="px-5 py-10 text-center text-slate-500">No sales yet. Start a new sale from the POS.</td></tr>
              ) : sales.map((sale) => (
                <tr key={sale.id}>
                  <td className="px-5 py-3.5 font-semibold">{sale.invoiceNo}</td>
                  <td className="px-4 py-3.5"><p className="font-semibold">{sale.customerName}</p><p className="tnum text-xs text-slate-500">{sale.customerPhone}</p></td>
                  <td className="px-4 py-3.5">{formatDate(sale.date)}</td>
                  <td className="tnum px-4 py-3.5">{sale.itemCount} lines · {sale.handsetCount} IMEI</td>
                  <td className="tnum px-4 py-3.5 font-semibold">{formatPkr(sale.totalPaisa)}</td>
                  <td className={`tnum px-4 py-3.5 font-semibold ${sale.grossProfitPaisa >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatPkr(sale.grossProfitPaisa)}</td>
                  <td className="tnum px-4 py-3.5">{formatPkr(sale.paidPaisa)}</td>
                  <td className={`tnum px-4 py-3.5 font-bold ${sale.balancePaisa > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{formatPkr(sale.balancePaisa)}</td>
                  <td className="px-4 py-3.5">
                    <Badge tone={sale.balancePaisa === 0 ? 'green' : sale.paidPaisa > 0 ? 'amber' : 'red'}>
                      {sale.balancePaisa === 0 ? 'Paid' : sale.paidPaisa > 0 ? 'Partially Paid' : 'Credit'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex justify-end gap-1.5">
                      <button title="View / print invoice" onClick={() => void openDetail(sale)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Eye size={16} /></button>
                      <button disabled={sale.balancePaisa <= 0 || !sale.customerId} onClick={() => receiveSale(sale)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">Receive</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {creating && (
        <PosModal
          overview={overview}
          onClose={() => setCreating(false)}
          onOpenCustomers={onOpenCustomers}
          onSaved={async (saved) => {
            await refresh(`Sale ${saved.sale.invoiceNo} completed — total ${formatPkr(saved.sale.totalPaisa)}, profit ${formatPkr(saved.sale.grossProfitPaisa)}.`);
            setDetail(saved);
          }}
        />
      )}
      {detail && <InvoiceModal detail={detail} onClose={() => setDetail(null)} onReceive={() => { receiveSale(detail.sale); setDetail(null); }} />}
      {receiving && <ReceiptModal customer={receiving.customer} sale={receiving.sale} onClose={() => setReceiving(null)} onSaved={refresh} />}
    </div>
  );
}
