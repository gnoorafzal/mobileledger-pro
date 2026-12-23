import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Boxes, CircleDollarSign, Eye, History, Pencil, Plus, ScanBarcode, Search, Smartphone, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatPkr, rupeesToPaisa } from '../lib/format';
import type { Handset, HandsetDetail, HandsetInput, HandsetOverview, HandsetStatus, Product } from '../lib/types';

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-blue-950';
const labelClass = 'mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-slate-200';

export const STATUS_LABELS: Record<HandsetStatus, string> = {
  in_stock: 'In Stock',
  reserved: 'Reserved',
  sold: 'Sold',
  returned: 'Returned',
  defective: 'Defective',
  under_repair: 'Under Repair',
};

const ALLOWED_TRANSITIONS: Record<HandsetStatus, HandsetStatus[]> = {
  in_stock: ['reserved', 'defective', 'under_repair'],
  reserved: ['in_stock', 'defective', 'under_repair'],
  sold: [],
  returned: ['in_stock', 'defective', 'under_repair'],
  defective: ['in_stock', 'under_repair'],
  under_repair: ['in_stock', 'defective'],
};

function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/^Error invoking remote method '[^']+': Error: /, '');
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900 ${className}`}>{children}</section>;
}

function StatusBadge({ status }: { status: HandsetStatus }) {
  const tones: Record<HandsetStatus, string> = {
    in_stock: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    reserved: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
    sold: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    returned: 'bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
    defective: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
    under_repair: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tones[status]}`}>{STATUS_LABELS[status]}</span>;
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

interface HandsetFormState {
  id?: string;
  productId: string;
  imei1: string;
  imei2: string;
  serialNumber: string;
  status: HandsetStatus;
  purchaseRupees: string;
  additionalRupees: string;
  sellingRupees: string;
  purchaseDate: string;
  warrantyExpiry: string;
  notes: string;
}

function emptyForm(products: Product[]): HandsetFormState {
  const product = products[0];
  return {
    productId: product?.id ?? '', imei1: '', imei2: '', serialNumber: '', status: 'in_stock',
    purchaseRupees: product?.defaultPurchasePaisa ? String(product.defaultPurchasePaisa / 100) : '',
    additionalRupees: '',
    sellingRupees: product?.defaultSellingPaisa ? String(product.defaultSellingPaisa / 100) : '',
    purchaseDate: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }),
    warrantyExpiry: '', notes: '',
  };
}

function handsetToForm(handset: Handset): HandsetFormState {
  return {
    id: handset.id, productId: handset.productId, imei1: handset.imei1, imei2: handset.imei2,
    serialNumber: handset.serialNumber, status: handset.status,
    purchaseRupees: handset.purchasePricePaisa ? String(handset.purchasePricePaisa / 100) : '',
    additionalRupees: handset.additionalCostPaisa ? String(handset.additionalCostPaisa / 100) : '',
    sellingRupees: handset.sellingPricePaisa ? String(handset.sellingPricePaisa / 100) : '',
    purchaseDate: handset.purchaseDate, warrantyExpiry: handset.warrantyExpiry, notes: handset.notes,
  };
}

function HandsetModal({ products, initial, onClose, onSaved }: {
  products: Product[];
  initial: HandsetFormState;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof HandsetFormState>(key: K, value: HandsetFormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  function changeProduct(productId: string) {
    const product = products.find((item) => item.id === productId);
    setForm((current) => ({
      ...current,
      productId,
      purchaseRupees: current.id ? current.purchaseRupees : product?.defaultPurchasePaisa ? String(product.defaultPurchasePaisa / 100) : '',
      sellingRupees: current.id ? current.sellingRupees : product?.defaultSellingPaisa ? String(product.defaultSellingPaisa / 100) : '',
    }));
  }

  const totalCost = rupeesToPaisa(form.purchaseRupees) + rupeesToPaisa(form.additionalRupees);
  const expectedProfit = rupeesToPaisa(form.sellingRupees) - totalCost;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!form.productId) { setError('Choose a mobile product first.'); return; }
    const input: HandsetInput = {
      id: form.id, productId: form.productId, imei1: form.imei1, imei2: form.imei2,
      serialNumber: form.serialNumber, status: form.status,
      purchasePricePaisa: rupeesToPaisa(form.purchaseRupees),
      additionalCostPaisa: rupeesToPaisa(form.additionalRupees),
      sellingPricePaisa: rupeesToPaisa(form.sellingRupees),
      purchaseDate: form.purchaseDate, warrantyExpiry: form.warrantyExpiry, notes: form.notes,
    };
    setBusy(true);
    try {
      const saved = await api.saveHandset(input);
      await onSaved(`Handset ${saved.imei1} ${form.id ? 'updated' : 'registered'} — ${saved.productName}.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/50 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(event) => event.stopPropagation()} className="mx-auto my-6 w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold">{form.id ? 'Edit Handset' : 'Register Handset'}</h3>
            <p className="mt-1 text-sm text-slate-500">One physical phone, one record. Duplicate IMEI is blocked across IMEI 1 and IMEI 2.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="sm:col-span-2"><span className={labelClass}>Mobile Product *</span>
            <select className={inputClass} value={form.productId} onChange={(e) => changeProduct(e.target.value)}>
              <option value="">Choose product…</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.brandName} · {product.name} {product.model} {[product.ram, product.storage, product.color].filter(Boolean).join(' · ')}
                </option>
              ))}
            </select>
          </label>
          <label><span className={labelClass}>Status</span>
            <select className={inputClass} value={form.status} onChange={(e) => set('status', e.target.value as HandsetStatus)} disabled={Boolean(form.id)}>
              <option value="in_stock">In Stock</option>
              <option value="reserved">Reserved</option>
              <option value="defective">Defective</option>
              <option value="under_repair">Under Repair</option>
              {form.id && <option value={form.status}>{STATUS_LABELS[form.status]}</option>}
            </select>
            {form.id && <span className="mt-1 block text-xs text-slate-500">Use Change Status for lifecycle changes.</span>}
          </label>
          <label><span className={labelClass}>IMEI 1 *</span>
            <input inputMode="numeric" className={`${inputClass} tnum`} value={form.imei1} onChange={(e) => set('imei1', e.target.value)} placeholder="15-digit IMEI" autoFocus />
          </label>
          <label><span className={labelClass}>IMEI 2</span>
            <input inputMode="numeric" className={`${inputClass} tnum`} value={form.imei2} onChange={(e) => set('imei2', e.target.value)} placeholder="Optional second IMEI" />
          </label>
          <label><span className={labelClass}>Serial Number</span>
            <input className={inputClass} value={form.serialNumber} onChange={(e) => set('serialNumber', e.target.value)} placeholder="Optional" />
          </label>
          <label><span className={labelClass}>Purchase Price (PKR)</span>
            <input inputMode="decimal" className={`${inputClass} tnum`} value={form.purchaseRupees} onChange={(e) => set('purchaseRupees', e.target.value)} placeholder="0" />
          </label>
          <label><span className={labelClass}>Additional Cost (PKR)</span>
            <input inputMode="decimal" className={`${inputClass} tnum`} value={form.additionalRupees} onChange={(e) => set('additionalRupees', e.target.value)} placeholder="Transport, repair, etc." />
          </label>
          <label><span className={labelClass}>Selling Price (PKR)</span>
            <input inputMode="decimal" className={`${inputClass} tnum`} value={form.sellingRupees} onChange={(e) => set('sellingRupees', e.target.value)} placeholder="0" />
          </label>
          <label><span className={labelClass}>Purchase Date</span>
            <input type="date" className={inputClass} value={form.purchaseDate} onChange={(e) => set('purchaseDate', e.target.value)} />
          </label>
          <label><span className={labelClass}>Warranty Expiry</span>
            <input type="date" className={inputClass} value={form.warrantyExpiry} onChange={(e) => set('warrantyExpiry', e.target.value)} />
          </label>
          <div className="rounded-lg bg-slate-50 p-3.5 dark:bg-slate-800/60">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Actual Cost / Expected Profit</p>
            <p className="tnum mt-1.5 text-sm font-bold">{formatPkr(totalCost)} <span className={expectedProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}>· {formatPkr(expectedProfit)}</span></p>
          </div>
          <label className="sm:col-span-2 lg:col-span-3"><span className={labelClass}>Notes</span>
            <textarea rows={2} className={inputClass} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Condition, box/accessories, inspection notes…" />
          </label>
        </div>

        {!form.id && (
          <p className="mt-4 rounded-lg bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-900 dark:bg-blue-950 dark:text-blue-100">
            Registering an opening handset posts its actual cost to Inventory against Owner Capital. Handsets bought through a supplier invoice will come through Purchases in Stage 4.
          </p>
        )}
        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : form.id ? 'Save Changes' : 'Register Handset'}</button>
        </div>
      </form>
    </div>
  );
}

function StatusModal({ handset, onClose, onSaved }: {
  handset: Handset;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const options = ALLOWED_TRANSITIONS[handset.status];
  const [status, setStatus] = useState<HandsetStatus>(options[0] ?? handset.status);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const saved = await api.setHandsetStatus({ id: handset.id, status, note });
      await onSaved(`IMEI ${saved.imei1} is now ${STATUS_LABELS[saved.status]}.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(event) => event.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold">Change Handset Status</h3>
            <p className="mt-1 text-sm text-slate-500">{handset.productName} · IMEI {handset.imei1}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
        </div>
        <div className="mt-5 flex items-center gap-3 text-sm">
          <StatusBadge status={handset.status} /><span className="text-slate-400">→</span>
          {options.length ? <StatusBadge status={status} /> : <span className="font-medium text-slate-500">No manual change allowed</span>}
        </div>
        {options.length === 0 ? (
          <p className="mt-4 rounded-lg bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            A sold handset can only come back through Returns &amp; Exchanges, so its sale history is never erased.
          </p>
        ) : (
          <div className="mt-5 grid gap-4">
            <label><span className={labelClass}>New Status</span>
              <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as HandsetStatus)}>
                {options.map((option) => <option key={option} value={option}>{STATUS_LABELS[option]}</option>)}
              </select>
            </label>
            <label><span className={labelClass}>Note {status === 'in_stock' && (handset.status === 'defective' || handset.status === 'returned') ? '(inspection note required)' : ''}</span>
              <textarea rows={3} className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why is the status changing?" />
            </label>
          </div>
        )}
        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Close</button>
          {options.length > 0 && <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Save Status'}</button>}
        </div>
      </form>
    </div>
  );
}

function DetailModal({ detail, onClose }: { detail: HandsetDetail; onClose: () => void }) {
  const { handset, history } = detail;
  const rows: [string, string][] = [
    ['Brand / Product', `${handset.brandName} · ${handset.productName}`],
    ['Variant', handset.variant || '—'],
    ['IMEI 1', handset.imei1],
    ['IMEI 2', handset.imei2 || '—'],
    ['Serial Number', handset.serialNumber || '—'],
    ['Purchase Price', formatPkr(handset.purchasePricePaisa)],
    ['Additional Cost', formatPkr(handset.additionalCostPaisa)],
    ['Actual Total Cost', formatPkr(handset.totalCostPaisa)],
    ['Selling Price', formatPkr(handset.sellingPricePaisa)],
    ['Expected Profit', formatPkr(handset.expectedProfitPaisa)],
    ['Supplier', handset.supplierName || 'Opening stock / not recorded'],
    ['Purchase Date', handset.purchaseDate ? formatDate(handset.purchaseDate) : '—'],
    ['Warranty Expiry', handset.warrantyExpiry ? formatDate(handset.warrantyExpiry) : '—'],
    ['Notes', handset.notes || '—'],
  ];
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/50 p-4" onClick={onClose}>
      <div onClick={(event) => event.stopPropagation()} className="mx-auto my-6 w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold">{handset.productName}</h3>
              <StatusBadge status={handset.status} />
            </div>
            <p className="tnum mt-1 text-sm text-slate-500">IMEI {handset.imei1}{handset.imei2 ? ` · IMEI 2 ${handset.imei2}` : ''}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div>
            <h4 className="font-bold">Handset Details</h4>
            <dl className="mt-3 grid gap-2.5 text-sm">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-6 border-b border-slate-50 pb-2 last:border-0 dark:border-slate-800">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="tnum text-right font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h4 className="flex items-center gap-2 font-bold"><History size={17} />Complete History</h4>
            <div className="mt-4 grid gap-0">
              {history.map((event, index) => (
                <div key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
                  {index < history.length - 1 && <span className="absolute left-[5px] top-3 h-full w-px bg-slate-200 dark:bg-slate-700" />}
                  <span className="relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-2 border-blue-600 bg-white dark:bg-slate-900" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{event.title}</p>
                    {event.description && <p className="mt-0.5 break-words text-sm text-slate-500">{event.description}</p>}
                    <p className="mt-0.5 text-xs text-slate-400">{event.date.includes('T') ? new Date(event.date).toLocaleString('en-GB') : formatDate(event.date)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ImeiPage({ onChanged, onOpenProducts }: { onChanged: () => void; onOpenProducts: () => void }) {
  const [overview, setOverview] = useState<HandsetOverview | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [productFilter, setProductFilter] = useState('all');
  const [form, setForm] = useState<HandsetFormState | null>(null);
  const [statusHandset, setStatusHandset] = useState<Handset | null>(null);
  const [detail, setDetail] = useState<HandsetDetail | null>(null);
  const [searching, setSearching] = useState(false);

  const reload = useCallback(async () => {
    try {
      setOverview(await api.getHandsetOverview());
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const refresh = useCallback(async (text: string) => {
    await reload();
    onChanged();
    setMessage(text);
  }, [reload, onChanged]);

  const handsets = useMemo(() => {
    if (!overview) return [];
    const needle = search.trim().toLowerCase().replace(/[\s-]/g, '');
    return overview.handsets.filter((handset) => {
      if (statusFilter !== 'all' && handset.status !== statusFilter) return false;
      if (productFilter !== 'all' && handset.productId !== productFilter) return false;
      if (!needle) return true;
      return `${handset.imei1} ${handset.imei2} ${handset.serialNumber} ${handset.brandName} ${handset.productName} ${handset.variant}`
        .toLowerCase().replace(/[\s-]/g, '').includes(needle);
    });
  }, [overview, search, statusFilter, productFilter]);

  async function searchImei(event: FormEvent) {
    event.preventDefault();
    if (search.trim().length < 3) { setError('Enter at least 3 characters of an IMEI or serial number.'); return; }
    setSearching(true); setError(''); setMessage('');
    try {
      const found = await api.getHandsetDetail(search);
      if (!found) setError(`No handset found for "${search.trim()}".`);
      else setDetail(found);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSearching(false);
    }
  }

  async function openDetail(handset: Handset) {
    setError('');
    try {
      const found = await api.getHandsetDetail(handset.id);
      if (found) setDetail(found);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading IMEI records…'}</p>;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">IMEI Management</h2>
            <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">Stage 3 · Working</span>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">Every physical handset by IMEI 1, IMEI 2 and serial — with actual cost, status and complete history.</p>
        </div>
        <button
          onClick={() => overview.products.length ? setForm(emptyForm(overview.products)) : onOpenProducts()}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <Plus size={17} />{overview.products.length ? 'Register Handset' : 'Add Mobile Product First'}
        </button>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
      {overview.products.length === 0 && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          No IMEI-tracked mobile product exists yet. Add a mobile model in Products &amp; Models, then register its handsets here.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Total Handsets" value={String(overview.totals.total)} icon={<Smartphone size={18} />} />
        <Kpi label="Available / Reserved" value={`${overview.totals.inStock} / ${overview.totals.reserved}`} icon={<Boxes size={18} />} />
        <Kpi label="Defective / Repair" value={`${overview.totals.defective} / ${overview.totals.underRepair}`} icon={<ScanBarcode size={18} />} />
        <Kpi label="Sellable Stock Value" value={formatPkr(overview.totals.stockValuePaisa)} icon={<CircleDollarSign size={18} />} />
      </div>

      <Card className="p-5">
        <h3 className="font-bold">Advanced IMEI Search</h3>
        <p className="mt-1 text-sm text-slate-500">Search full or partial IMEI, IMEI 2 or serial number to open the handset and its purchase, stock, sale, warranty and repair history.</p>
        <form onSubmit={searchImei} className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Enter IMEI, IMEI 2, serial, brand or model…" className={`${inputClass} tnum pl-10`} />
          </div>
          <button disabled={searching} className="rounded-lg bg-[#172554] px-4 text-sm font-semibold text-white disabled:opacity-50">{searching ? 'Searching…' : 'Search IMEI'}</button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="grid gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:grid-cols-[1fr_190px_240px]">
          <p className="flex items-center text-sm font-semibold">Handsets <span className="ml-2 font-normal text-slate-500">Showing {handsets.length} of {overview.handsets.length}</span></p>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputClass}>
            <option value="all">All Statuses</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select value={productFilter} onChange={(e) => setProductFilter(e.target.value)} className={inputClass}>
            <option value="all">All Mobile Products</option>
            {overview.products.map((product) => <option key={product.id} value={product.id}>{product.brandName} · {product.name} {product.model}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-left text-sm">
            <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
              <th className="px-5 py-3 font-semibold">Handset</th>
              <th className="px-4 py-3 font-semibold">IMEI 1 / IMEI 2</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Actual Cost</th>
              <th className="px-4 py-3 font-semibold">Selling</th>
              <th className="px-4 py-3 font-semibold">Expected Profit</th>
              <th className="px-4 py-3 font-semibold">Purchase Date</th>
              <th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {handsets.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                  {overview.handsets.length === 0
                    ? 'No handsets registered yet. Register your first opening handset with its IMEI.'
                    : 'No handsets match the current search and filters.'}
                </td></tr>
              ) : handsets.map((handset) => (
                <tr key={handset.id}>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold">{handset.productName}</p>
                    <p className="text-xs text-slate-500">{handset.brandName}{handset.variant ? ` · ${handset.variant}` : ''}{handset.serialNumber ? ` · S/N ${handset.serialNumber}` : ''}</p>
                  </td>
                  <td className="tnum px-4 py-3.5">
                    <p className="font-semibold">{handset.imei1}</p>
                    <p className="text-xs text-slate-500">{handset.imei2 || 'No IMEI 2'}</p>
                  </td>
                  <td className="px-4 py-3.5"><StatusBadge status={handset.status} /></td>
                  <td className="tnum px-4 py-3.5 font-semibold">{formatPkr(handset.totalCostPaisa)}</td>
                  <td className="tnum px-4 py-3.5">{formatPkr(handset.sellingPricePaisa)}</td>
                  <td className={`tnum px-4 py-3.5 font-semibold ${handset.expectedProfitPaisa >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatPkr(handset.expectedProfitPaisa)}</td>
                  <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{handset.purchaseDate ? formatDate(handset.purchaseDate) : '—'}</td>
                  <td className="px-4 py-3.5">
                    <div className="flex justify-end gap-1.5">
                      <button title="View history" onClick={() => void openDetail(handset)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Eye size={16} /></button>
                      <button title="Edit handset" onClick={() => setForm(handsetToForm(handset))} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil size={15} /></button>
                      <button onClick={() => setStatusHandset(handset)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Status</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {form && <HandsetModal products={overview.products} initial={form} onClose={() => setForm(null)} onSaved={refresh} />}
      {statusHandset && <StatusModal handset={statusHandset} onClose={() => setStatusHandset(null)} onSaved={refresh} />}
      {detail && <DetailModal detail={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}
