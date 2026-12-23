import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Boxes, CircleDollarSign, Package, Pencil, Plus, Power, Search, TriangleAlert, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatPkr, rupeesToPaisa } from '../lib/format';
import type { Brand, InventoryOverview, Product, ProductCategory, ProductInput } from '../lib/types';

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-blue-950';
const labelClass = 'mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-slate-200';

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  new_mobile: 'New Mobile',
  used_mobile: 'Used Mobile',
  refurbished_mobile: 'Refurbished Mobile',
  accessory: 'Accessory',
  tablet: 'Tablet',
  feature_phone: 'Feature Phone',
};

function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/^Error invoking remote method '[^']+': Error: /, '');
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900 ${className}`}>{children}</section>;
}

function Badge({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'green' | 'amber' | 'red' | 'blue' }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    red: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
    blue: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

function useOverview() {
  const [overview, setOverview] = useState<InventoryOverview | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try {
      setOverview(await api.getInventoryOverview());
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { overview, error, setError, reload };
}

function PageHeader({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-bold tracking-tight">{title}</h2>
          <Badge tone="green">Stage 2 · Working</Badge>
        </div>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p>
      </div>
      {action}
    </div>
  );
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

interface ProductFormState {
  id?: string;
  brandId: string;
  name: string;
  model: string;
  category: ProductCategory;
  ram: string;
  storage: string;
  color: string;
  condition: Product['condition'];
  description: string;
  barcode: string;
  warrantyInfo: string;
  trackImei: boolean;
  openingQuantity: string;
  reorderLevel: string;
  purchaseRupees: string;
  sellingRupees: string;
}

function emptyProductForm(brands: Brand[]): ProductFormState {
  return {
    brandId: brands.find((brand) => brand.isActive)?.id ?? '',
    name: '', model: '', category: 'new_mobile', ram: '', storage: '', color: '',
    condition: 'new', description: '', barcode: '', warrantyInfo: '', trackImei: true,
    openingQuantity: '0', reorderLevel: '0', purchaseRupees: '', sellingRupees: '',
  };
}

function productToForm(product: Product): ProductFormState {
  return {
    id: product.id, brandId: product.brandId ?? '', name: product.name, model: product.model,
    category: product.category, ram: product.ram, storage: product.storage, color: product.color,
    condition: product.condition, description: product.description, barcode: product.barcode,
    warrantyInfo: product.warrantyInfo, trackImei: product.trackImei, openingQuantity: '0',
    reorderLevel: String(product.reorderLevel),
    purchaseRupees: product.defaultPurchasePaisa ? String(product.defaultPurchasePaisa / 100) : '',
    sellingRupees: product.defaultSellingPaisa ? String(product.defaultSellingPaisa / 100) : '',
  };
}

function ProductModal({ brands, initial, onClose, onSaved }: {
  brands: Brand[];
  initial: ProductFormState;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  function changeCategory(category: ProductCategory) {
    setForm((current) => ({
      ...current,
      category,
      trackImei: category === 'accessory' ? false : true,
      condition: category === 'used_mobile' ? 'used' : category === 'refurbished_mobile' ? 'refurbished' : 'new',
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (form.name.trim().length < 2) { setError('Product name must be at least 2 characters.'); return; }
    const openingQuantity = Number.parseInt(form.openingQuantity || '0', 10);
    const reorderLevel = Number.parseInt(form.reorderLevel || '0', 10);
    if (!Number.isInteger(openingQuantity) || openingQuantity < 0 || !Number.isInteger(reorderLevel) || reorderLevel < 0) {
      setError('Quantities must be whole numbers of zero or more.'); return;
    }
    const input: ProductInput = {
      id: form.id,
      brandId: form.brandId || null,
      name: form.name.trim(), model: form.model.trim(), category: form.category,
      ram: form.ram.trim(), storage: form.storage.trim(), color: form.color.trim(),
      condition: form.condition, description: form.description.trim(), barcode: form.barcode.trim(),
      warrantyInfo: form.warrantyInfo.trim(), trackImei: form.trackImei,
      openingQuantity: form.id ? 0 : openingQuantity, reorderLevel,
      defaultPurchasePaisa: rupeesToPaisa(form.purchaseRupees),
      defaultSellingPaisa: rupeesToPaisa(form.sellingRupees),
    };
    setBusy(true);
    try {
      const saved = await api.saveProduct(input);
      await onSaved(`${saved.name} ${saved.model}`.trim() + (form.id ? ' updated.' : ' added.'));
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const selectableBrands = brands.filter((brand) => brand.isActive || brand.id === form.brandId);
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/50 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(event) => event.stopPropagation()} className="mx-auto my-6 w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold">{form.id ? 'Edit Product' : 'Add Product'}</h3>
            <p className="mt-1 text-sm text-slate-500">
              {form.trackImei
                ? 'This is the model catalogue entry. Individual handsets and IMEIs are added in IMEI Management / Purchases.'
                : 'Quantity-based stock. Opening quantity posts opening inventory value to accounts.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label><span className={labelClass}>Brand</span>
            <select className={inputClass} value={form.brandId} onChange={(e) => set('brandId', e.target.value)}>
              <option value="">No Brand</option>
              {selectableBrands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}{brand.isActive ? '' : ' (inactive)'}</option>)}
            </select>
          </label>
          <label><span className={labelClass}>Product Name *</span><input className={inputClass} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Galaxy A55" autoFocus /></label>
          <label><span className={labelClass}>Model</span><input className={inputClass} value={form.model} onChange={(e) => set('model', e.target.value)} placeholder="e.g. SM-A556E" /></label>
          <label><span className={labelClass}>Category</span>
            <select className={inputClass} value={form.category} onChange={(e) => changeCategory(e.target.value as ProductCategory)}>
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label><span className={labelClass}>RAM</span><input className={inputClass} value={form.ram} onChange={(e) => set('ram', e.target.value)} placeholder="8 GB" /></label>
          <label><span className={labelClass}>Storage</span><input className={inputClass} value={form.storage} onChange={(e) => set('storage', e.target.value)} placeholder="256 GB" /></label>
          <label><span className={labelClass}>Colour</span><input className={inputClass} value={form.color} onChange={(e) => set('color', e.target.value)} placeholder="Awesome Navy" /></label>
          <label><span className={labelClass}>Condition</span>
            <select className={inputClass} value={form.condition} onChange={(e) => set('condition', e.target.value as Product['condition'])}>
              <option value="new">New</option><option value="used">Used</option><option value="refurbished">Refurbished</option>
            </select>
          </label>
          <label><span className={labelClass}>Barcode</span><input className={inputClass} value={form.barcode} onChange={(e) => set('barcode', e.target.value)} placeholder="Optional, must be unique" /></label>
          <label><span className={labelClass}>Default Purchase Price (PKR)</span><input inputMode="decimal" className={`${inputClass} tnum`} value={form.purchaseRupees} onChange={(e) => set('purchaseRupees', e.target.value)} placeholder="0" /></label>
          <label><span className={labelClass}>Default Selling Price (PKR)</span><input inputMode="decimal" className={`${inputClass} tnum`} value={form.sellingRupees} onChange={(e) => set('sellingRupees', e.target.value)} placeholder="0" /></label>
          <label><span className={labelClass}>Reorder Level</span><input inputMode="numeric" className={`${inputClass} tnum`} value={form.reorderLevel} onChange={(e) => set('reorderLevel', e.target.value)} /></label>
          {!form.id && !form.trackImei && (
            <label><span className={labelClass}>Opening Quantity</span><input inputMode="numeric" className={`${inputClass} tnum`} value={form.openingQuantity} onChange={(e) => set('openingQuantity', e.target.value)} /></label>
          )}
          <label className="sm:col-span-2"><span className={labelClass}>Warranty Information</span><input className={inputClass} value={form.warrantyInfo} onChange={(e) => set('warrantyInfo', e.target.value)} placeholder="e.g. 1 year brand warranty" /></label>
          <label className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 dark:border-slate-700">
            <input type="checkbox" checked={form.trackImei} disabled={form.category === 'accessory'} onChange={(e) => set('trackImei', e.target.checked)} className="h-4 w-4 accent-blue-600" />
            <span className="text-sm font-semibold">Track each unit by IMEI</span>
          </label>
          <label className="sm:col-span-2 lg:col-span-3"><span className={labelClass}>Description</span><textarea rows={3} className={inputClass} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Optional notes about this product" /></label>
        </div>

        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : form.id ? 'Save Changes' : 'Add Product'}</button>
        </div>
      </form>
    </div>
  );
}

export function ProductsPage({ onChanged }: { onChanged: () => void }) {
  const { overview, error, setError, reload } = useOverview();
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [productForm, setProductForm] = useState<ProductFormState | null>(null);
  const [brandName, setBrandName] = useState('');
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [brandBusy, setBrandBusy] = useState(false);

  const refresh = useCallback(async (text: string) => {
    await reload();
    onChanged();
    setMessage(text);
  }, [reload, onChanged]);

  const products = useMemo(() => {
    if (!overview) return [];
    const needle = search.trim().toLowerCase();
    return overview.products.filter((product) => {
      if (brandFilter !== 'all' && product.brandId !== brandFilter) return false;
      if (categoryFilter !== 'all' && product.category !== categoryFilter) return false;
      if (statusFilter === 'active' && !product.isActive) return false;
      if (statusFilter === 'inactive' && product.isActive) return false;
      if (!needle) return true;
      return `${product.brandName} ${product.name} ${product.model} ${product.ram} ${product.storage} ${product.color} ${product.barcode}`.toLowerCase().includes(needle);
    });
  }, [overview, search, brandFilter, categoryFilter, statusFilter]);

  async function saveBrand(event: FormEvent) {
    event.preventDefault();
    setBrandBusy(true); setError(''); setMessage('');
    try {
      const saved = await api.saveBrand({ id: editingBrand?.id, name: brandName });
      setBrandName(''); setEditingBrand(null);
      await refresh(`Brand "${saved.name}" ${editingBrand ? 'updated' : 'added'}.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBrandBusy(false);
    }
  }

  async function toggleBrand(brand: Brand) {
    setError(''); setMessage('');
    try {
      await api.setBrandActive(brand.id, !brand.isActive);
      await refresh(`Brand "${brand.name}" ${brand.isActive ? 'deactivated' : 'reactivated'}.`);
    } catch (err) { setError(errorMessage(err)); }
  }

  async function toggleProduct(product: Product) {
    setError(''); setMessage('');
    try {
      await api.setProductActive(product.id, !product.isActive);
      await refresh(`${product.name} ${product.model}`.trim() + ` ${product.isActive ? 'deactivated' : 'reactivated'}.`);
    } catch (err) { setError(errorMessage(err)); }
  }

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading products…'}</p>;

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Products & Models"
        description="Brands, mobile models, variants and accessories. Everything here saves to your local database."
        action={<button onClick={() => setProductForm(emptyProductForm(overview.brands))} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"><Plus size={17} />Add Product</button>}
      />
      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Active Brands" value={String(overview.totals.activeBrands)} icon={<Package size={18} />} />
        <Kpi label="Active Products" value={String(overview.totals.productCount)} icon={<Boxes size={18} />} />
        <Kpi label="Accessory Units" value={String(overview.totals.accessoryUnits)} icon={<Package size={18} />} />
        <Kpi label="Stock Value" value={formatPkr(overview.totals.stockValuePaisa)} icon={<CircleDollarSign size={18} />} />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
        <Card className="p-5">
          <h3 className="font-bold">Brand Management</h3>
          <p className="mt-1 text-sm text-slate-500">Add, rename, deactivate or reactivate brands.</p>
          <form onSubmit={saveBrand} className="mt-4 flex gap-2">
            <input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder={editingBrand ? 'New brand name' : 'New brand name'} className={inputClass} />
            <button disabled={brandBusy || brandName.trim().length < 2} className="shrink-0 rounded-lg bg-[#172554] px-3.5 text-sm font-semibold text-white disabled:opacity-50">{editingBrand ? 'Save' : 'Add'}</button>
            {editingBrand && <button type="button" onClick={() => { setEditingBrand(null); setBrandName(''); }} className="shrink-0 rounded-lg border border-slate-300 px-3 text-sm font-semibold dark:border-slate-700">Cancel</button>}
          </form>
          <div className="mt-4 max-h-[520px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {overview.brands.map((brand) => (
              <div key={brand.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className={`truncate text-sm font-semibold ${brand.isActive ? '' : 'text-slate-400 line-through'}`}>{brand.name}</p>
                  <p className="text-xs text-slate-500">{brand.productCount} product{brand.productCount === 1 ? '' : 's'} · {brand.isActive ? 'Active' : 'Inactive'}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button title={`Rename ${brand.name}`} onClick={() => { setEditingBrand(brand); setBrandName(brand.name); }} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil size={15} /></button>
                  <button title={`${brand.isActive ? 'Deactivate' : 'Reactivate'} ${brand.name}`} onClick={() => void toggleBrand(brand)} className={`rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800 ${brand.isActive ? 'text-red-500' : 'text-emerald-600'}`}><Power size={15} /></button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="grid gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:grid-cols-[1fr_170px_180px_140px]">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product, model, variant, barcode…" className={`${inputClass} pl-9`} />
            </div>
            <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className={inputClass}>
              <option value="all">All Brands</option>
              {overview.brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
            </select>
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={inputClass}>
              <option value="all">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputClass}>
              <option value="all">All Status</option><option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
                <th className="px-5 py-3 font-semibold">Product</th><th className="px-4 py-3 font-semibold">Variant</th>
                <th className="px-4 py-3 font-semibold">Category</th><th className="px-4 py-3 font-semibold">Stock</th>
                <th className="px-4 py-3 font-semibold">Purchase</th><th className="px-4 py-3 font-semibold">Selling</th>
                <th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {products.length === 0 ? (
                  <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-500">No products match. Add your first mobile model or accessory with “Add Product”.</td></tr>
                ) : products.map((product) => (
                  <tr key={product.id} className={product.isActive ? '' : 'opacity-55'}>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold">{product.name} {product.model}</p>
                      <p className="text-xs text-slate-500">{product.brandName}{product.barcode ? ` · ${product.barcode}` : ''}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{[product.ram, product.storage, product.color].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="px-4 py-3.5"><Badge tone={product.trackImei ? 'blue' : 'slate'}>{CATEGORY_LABELS[product.category]}</Badge></td>
                    <td className="tnum px-4 py-3.5 font-semibold">{product.trackImei ? `${product.availableHandsets} handsets` : `${product.quantityOnHand} units`}</td>
                    <td className="tnum px-4 py-3.5">{formatPkr(product.defaultPurchasePaisa)}</td>
                    <td className="tnum px-4 py-3.5">{formatPkr(product.defaultSellingPaisa)}</td>
                    <td className="px-4 py-3.5"><Badge tone={product.isActive ? 'green' : 'red'}>{product.isActive ? 'Active' : 'Inactive'}</Badge></td>
                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-1">
                        <button title="Edit product" onClick={() => setProductForm(productToForm(product))} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil size={15} /></button>
                        <button title={product.isActive ? 'Deactivate product' : 'Reactivate product'} onClick={() => void toggleProduct(product)} className={`rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800 ${product.isActive ? 'text-red-500' : 'text-emerald-600'}`}><Power size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">Showing {products.length} of {overview.products.length} products.</p>
        </Card>
      </div>

      {productForm && (
        <ProductModal brands={overview.brands} initial={productForm} onClose={() => setProductForm(null)} onSaved={refresh} />
      )}
    </div>
  );
}

function AdjustStockModal({ product, onClose, onSaved }: {
  product: Product;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [reason, setReason] = useState<'opening' | 'correction_in' | 'correction_out' | 'damaged'>('correction_in');
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const positive = reason === 'opening' || reason === 'correction_in';

  async function submit(event: FormEvent) {
    event.preventDefault();
    const amount = Number.parseInt(quantity || '0', 10);
    if (!Number.isInteger(amount) || amount <= 0) { setError('Enter a quantity greater than zero.'); return; }
    setBusy(true); setError('');
    try {
      const saved = await api.adjustStock({
        productId: product.id,
        quantityDelta: positive ? amount : -amount,
        reason, note: note.trim(),
      });
      await onSaved(`Stock adjusted. ${saved.name} ${saved.model}`.trim() + ` now has ${saved.quantityOnHand} units.`);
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
          <div><h3 className="text-lg font-bold">Adjust Stock</h3><p className="mt-1 text-sm text-slate-500">{product.name} {product.model} · currently {product.quantityOnHand} units</p></div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
        </div>
        <div className="mt-5 grid gap-4">
          <label><span className={labelClass}>Reason</span>
            <select className={inputClass} value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
              <option value="opening">Opening stock (add)</option>
              <option value="correction_in">Correction — found stock (add)</option>
              <option value="correction_out">Correction — missing stock (remove)</option>
              <option value="damaged">Damaged stock (remove)</option>
            </select>
          </label>
          <label><span className={labelClass}>Quantity to {positive ? 'add' : 'remove'}</span>
            <input inputMode="numeric" className={`${inputClass} tnum`} value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="0" autoFocus />
          </label>
          <label><span className={labelClass}>Note</span><input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional reason detail" /></label>
          <p className="rounded-lg bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-900 dark:bg-blue-950 dark:text-blue-100">
            This creates a stock movement and a balanced inventory journal at the product purchase price ({formatPkr(product.defaultPurchasePaisa)} each).
          </p>
        </div>
        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Save Adjustment'}</button>
        </div>
      </form>
    </div>
  );
}

export function InventoryPage({ onChanged, onOpenImei }: { onChanged: () => void; onOpenImei?: () => void }) {
  const { overview, error, reload } = useOverview();
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [sort, setSort] = useState('name');
  const [adjusting, setAdjusting] = useState<Product | null>(null);

  const refresh = useCallback(async (text: string) => {
    await reload();
    onChanged();
    setMessage(text);
  }, [reload, onChanged]);

  const products = useMemo(() => {
    if (!overview) return [];
    const needle = search.trim().toLowerCase();
    const filtered = overview.products.filter((product) => {
      if (stockFilter === 'accessories' && product.trackImei) return false;
      if (stockFilter === 'imei' && !product.trackImei) return false;
      if (stockFilter === 'low' && (product.trackImei || product.quantityOnHand > product.reorderLevel || !product.isActive)) return false;
      if (stockFilter === 'out' && (product.trackImei ? product.availableHandsets > 0 : product.quantityOnHand > 0)) return false;
      if (!needle) return true;
      return `${product.brandName} ${product.name} ${product.model} ${product.barcode}`.toLowerCase().includes(needle);
    });
    return [...filtered].sort((a, b) => {
      if (sort === 'value') return b.stockValuePaisa - a.stockValuePaisa;
      if (sort === 'quantity') return (b.trackImei ? b.availableHandsets : b.quantityOnHand) - (a.trackImei ? a.availableHandsets : a.quantityOnHand);
      return `${a.brandName} ${a.name}`.localeCompare(`${b.brandName} ${b.name}`);
    });
  }, [overview, search, stockFilter, sort]);

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading inventory…'}</p>;

  return (
    <div className="grid gap-5">
      <PageHeader title="Inventory" description="Accessory quantities, handset counts, stock value and every stock movement." />
      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Stock Purchase Value" value={formatPkr(overview.totals.stockValuePaisa)} icon={<CircleDollarSign size={18} />} />
        <Kpi label="Est. Selling Value" value={formatPkr(overview.totals.estimatedSellingValuePaisa)} icon={<CircleDollarSign size={18} />} />
        <Kpi label="Accessory Units" value={String(overview.totals.accessoryUnits)} icon={<Package size={18} />} />
        <Kpi label="Low Stock Items" value={String(overview.totals.lowStockCount)} icon={<TriangleAlert size={18} />} />
      </div>

      <Card className="overflow-hidden">
        <div className="grid gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:grid-cols-[1fr_190px_190px]">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search inventory…" className={`${inputClass} pl-9`} />
          </div>
          <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} className={inputClass}>
            <option value="all">All Stock</option>
            <option value="accessories">Accessories / Quantity</option>
            <option value="imei">IMEI Handsets</option>
            <option value="low">Low Stock</option>
            <option value="out">Out of Stock</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className={inputClass}>
            <option value="name">Sort by Name</option>
            <option value="quantity">Sort by Quantity</option>
            <option value="value">Sort by Stock Value</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
              <th className="px-5 py-3 font-semibold">Product</th><th className="px-4 py-3 font-semibold">Type</th>
              <th className="px-4 py-3 font-semibold">Available</th><th className="px-4 py-3 font-semibold">Reorder</th>
              <th className="px-4 py-3 font-semibold">Stock Value</th><th className="px-4 py-3 font-semibold">Selling Value</th>
              <th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 text-right font-semibold">Action</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {products.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-500">No inventory matches. Add products first, then opening accessory stock or handsets.</td></tr>
              ) : products.map((product) => {
                const low = product.isActive && !product.trackImei && product.quantityOnHand <= product.reorderLevel;
                return (
                  <tr key={product.id} className={product.isActive ? '' : 'opacity-55'}>
                    <td className="px-5 py-3.5"><p className="font-semibold">{product.name} {product.model}</p><p className="text-xs text-slate-500">{product.brandName} · {[product.ram, product.storage, product.color].filter(Boolean).join(' · ') || CATEGORY_LABELS[product.category]}</p></td>
                    <td className="px-4 py-3.5"><Badge tone={product.trackImei ? 'blue' : 'slate'}>{product.trackImei ? 'IMEI' : 'Quantity'}</Badge></td>
                    <td className="tnum px-4 py-3.5 font-bold">{product.trackImei ? product.availableHandsets : product.quantityOnHand}</td>
                    <td className="tnum px-4 py-3.5">{product.trackImei ? '—' : product.reorderLevel}</td>
                    <td className="tnum px-4 py-3.5">{formatPkr(product.stockValuePaisa)}</td>
                    <td className="tnum px-4 py-3.5">{formatPkr(product.estimatedSellingValuePaisa)}</td>
                    <td className="px-4 py-3.5">
                      {!product.isActive ? <Badge tone="red">Inactive</Badge>
                        : (product.trackImei ? product.availableHandsets === 0 : product.quantityOnHand === 0)
                          ? <Badge tone="red">Out of Stock</Badge>
                          : low ? <Badge tone="amber">Low Stock</Badge>
                          : <Badge tone="green">In Stock</Badge>}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {product.trackImei
                        ? <button onClick={onOpenImei} className="rounded-lg border border-slate-300 px-3 py-2 text-[13px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">View Handsets</button>
                        : <button disabled={!product.isActive} onClick={() => setAdjusting(product)} className="rounded-lg border border-slate-300 px-3 py-2 text-[13px] font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">Adjust Stock</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <h3 className="font-bold">Recent Stock Movements</h3>
          <p className="text-sm text-slate-500">Opening stock and adjustments, newest first.</p>
        </div>
        {overview.movements.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">No stock movements yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {overview.movements.map((movement) => (
              <div key={movement.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm">
                <div>
                  <p className="font-semibold">{movement.productName}</p>
                  <p className="text-xs capitalize text-slate-500">{movement.kind.replaceAll('_', ' ')} · {new Date(movement.createdAt).toLocaleString('en-GB')}</p>
                </div>
                <strong className={`tnum ${movement.quantityDelta > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                  {movement.quantityDelta > 0 ? '+' : ''}{movement.quantityDelta} units
                </strong>
              </div>
            ))}
          </div>
        )}
      </Card>

      {adjusting && <AdjustStockModal product={adjusting} onClose={() => setAdjusting(null)} onSaved={refresh} />}
    </div>
  );
}
