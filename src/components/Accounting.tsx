import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowLeftRight, ArrowDownLeft, ArrowUpRight, BookOpenText, Building2, CircleDollarSign,
  HandCoins, Landmark, PiggyBank, Search, Smartphone, Wallet, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatPkr, rupeesToPaisa } from '../lib/format';
import type {
  AccountLedgerEntry, CustomerLedgerEntry, PaymentMethod, PaymentOverview, SupplierLedgerEntry,
} from '../lib/types';
import { AccountingReports } from './AccountingReports';

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-blue-950';
const labelClass = 'mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-slate-200';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash', bank: 'Bank', easypaisa: 'Easypaisa', jazzcash: 'JazzCash',
};

function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/^Error invoking remote method '[^']+': Error: /, '');
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900 ${className}`}>{children}</section>;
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

function TransferModal({ overview, onClose, onSaved }: {
  overview: PaymentOverview;
  onClose: () => void;
  onSaved: (overview: PaymentOverview, message: string) => void;
}) {
  const [fromMethod, setFromMethod] = useState<PaymentMethod>('cash');
  const [toMethod, setToMethod] = useState<PaymentMethod>('bank');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fromBalance = overview.accounts.find((account) => account.method === fromMethod)?.balancePaisa ?? 0;

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.transferMoney({
        fromMethod, toMethod, amountPaisa: rupeesToPaisa(amount), date, reference, notes,
      });
      onSaved(saved, `${formatPkr(rupeesToPaisa(amount))} transferred from ${METHOD_LABELS[fromMethod]} to ${METHOD_LABELS[toMethod]}.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Transfer Money" subtitle={`Available in ${METHOD_LABELS[fromMethod]}: ${formatPkr(fromBalance)}`} onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label><span className={labelClass}>From Account</span><MethodSelect value={fromMethod} onChange={setFromMethod} /></label>
        <label><span className={labelClass}>To Account</span><MethodSelect value={toMethod} onChange={setToMethod} /></label>
        <label><span className={labelClass}>Amount (PKR) *</span>
          <input inputMode="decimal" className={`${inputClass} tnum`} value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </label>
        <label><span className={labelClass}>Date</span>
          <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label><span className={labelClass}>Reference</span>
          <input className={inputClass} value={reference} onChange={(e) => setReference(e.target.value)} />
        </label>
        <label><span className={labelClass}>Notes</span>
          <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Cash deposited in bank" />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Transferring…' : 'Transfer'}</button>
        </div>
      </form>
    </Modal>
  );
}

function CapitalModal({ overview, onClose, onSaved }: {
  overview: PaymentOverview;
  onClose: () => void;
  onSaved: (overview: PaymentOverview, message: string) => void;
}) {
  const [kind, setKind] = useState<'deposit' | 'withdrawal'>('deposit');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const balance = overview.accounts.find((account) => account.method === method)?.balancePaisa ?? 0;

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.recordOwnerCapital({
        kind, method, amountPaisa: rupeesToPaisa(amount), date, reference, notes,
      });
      onSaved(saved, kind === 'deposit'
        ? `${formatPkr(rupeesToPaisa(amount))} owner capital added to ${METHOD_LABELS[method]}.`
        : `${formatPkr(rupeesToPaisa(amount))} owner capital withdrawn from ${METHOD_LABELS[method]}.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Owner Capital" subtitle={`${METHOD_LABELS[method]} balance: ${formatPkr(balance)}`} onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label><span className={labelClass}>Type</span>
          <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as 'deposit' | 'withdrawal')}>
            <option value="deposit">Capital Deposit (money added)</option>
            <option value="withdrawal">Capital Withdrawal (money taken out)</option>
          </select>
        </label>
        <label><span className={labelClass}>Account</span><MethodSelect value={method} onChange={setMethod} /></label>
        <label><span className={labelClass}>Amount (PKR) *</span>
          <input inputMode="decimal" className={`${inputClass} tnum`} value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </label>
        <label><span className={labelClass}>Date</span>
          <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label><span className={labelClass}>Reference</span>
          <input className={inputClass} value={reference} onChange={(e) => setReference(e.target.value)} />
        </label>
        <label><span className={labelClass}>Notes</span>
          <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Record Capital'}</button>
        </div>
      </form>
    </Modal>
  );
}

type PartyLedger = {
  title: string;
  subtitle: string;
  entries: (CustomerLedgerEntry | SupplierLedgerEntry)[];
};

function PartyLedgerModal({ ledger, onClose }: { ledger: PartyLedger; onClose: () => void }) {
  return (
    <Modal title={ledger.title} subtitle={ledger.subtitle} onClose={onClose} wide>
      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
            <th className="px-4 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Reference</th>
            <th className="px-4 py-3 font-semibold">Description</th><th className="px-4 py-3 text-right font-semibold">Debit</th>
            <th className="px-4 py-3 text-right font-semibold">Credit</th><th className="px-4 py-3 text-right font-semibold">Balance</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {ledger.entries.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No ledger entries yet.</td></tr>
            ) : ledger.entries.map((entry) => (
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
      <div className="mt-5 flex justify-end">
        <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Close</button>
      </div>
    </Modal>
  );
}

export function AccountingPage({ onChanged }: { onChanged: () => void }) {
  const [overview, setOverview] = useState<PaymentOverview | null>(null);
  const [ledger, setLedger] = useState<AccountLedgerEntry[]>([]);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('cash');
  const [tab, setTab] = useState<'books' | 'history' | 'parties' | 'accounting'>('books');
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState<'all' | 'in' | 'out'>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [capital, setCapital] = useState(false);
  const [partyLedger, setPartyLedger] = useState<PartyLedger | null>(null);

  const loadLedger = useCallback(async (method: PaymentMethod) => {
    try {
      setLedger(await api.getAccountLedger(method));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  const reload = useCallback(async () => {
    try {
      const loaded = await api.getPaymentOverview();
      setOverview(loaded);
      setError('');
      await loadLedger(selectedMethod);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [loadLedger, selectedMethod]);

  useEffect(() => { void reload(); }, [reload]);

  async function selectAccount(method: PaymentMethod) {
    setSelectedMethod(method);
    setTab('books');
    await loadLedger(method);
  }

  function afterMoneyAction(saved: PaymentOverview, text: string) {
    setOverview(saved);
    setMessage(text);
    onChanged();
    void loadLedger(selectedMethod);
  }

  async function openCustomerLedger(id: string) {
    setError('');
    try {
      const detail = await api.getCustomerDetail(id);
      setPartyLedger({
        title: `${detail.customer.name} — Customer Ledger`,
        subtitle: `Balance receivable ${formatPkr(detail.customer.balancePaisa)}`,
        entries: detail.ledger,
      });
    } catch (err) { setError(errorMessage(err)); }
  }

  async function openSupplierLedger(id: string) {
    setError('');
    try {
      const detail = await api.getSupplierDetail(id);
      setPartyLedger({
        title: `${detail.supplier.name} — Supplier Ledger`,
        subtitle: `Balance payable ${formatPkr(detail.supplier.balancePaisa)}`,
        entries: detail.ledger,
      });
    } catch (err) { setError(errorMessage(err)); }
  }

  const payments = useMemo(() => {
    if (!overview) return [];
    const needle = search.trim().toLowerCase();
    return overview.payments.filter((payment) =>
      (direction === 'all' || payment.direction === direction)
      && (methodFilter === 'all' || payment.method === methodFilter)
      && (!needle || `${payment.partyName} ${payment.invoiceNo} ${payment.reference} ${payment.notes}`.toLowerCase().includes(needle)));
  }, [overview, search, direction, methodFilter]);

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading payments and ledgers…'}</p>;

  const selectedAccount = overview.accounts.find((account) => account.method === selectedMethod);
  const accountIcons: Record<PaymentMethod, ReactNode> = {
    cash: <Wallet size={20} />, bank: <Landmark size={20} />,
    easypaisa: <Smartphone size={20} />, jazzcash: <Smartphone size={20} />,
  };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">Payments &amp; Ledgers</h2>
            <Badge tone="green">Stages 6–7 · Working</Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">Cash, bank, Easypaisa and JazzCash books with every receipt, payment, transfer and party balance.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setCapital(true)} className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <PiggyBank size={17} />Owner Capital
          </button>
          <button onClick={() => setTransferring(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
            <ArrowLeftRight size={17} />Transfer Money
          </button>
        </div>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overview.accounts.map((account) => (
          <button key={account.method} onClick={() => void selectAccount(account.method)}
            className={`rounded-xl border bg-white p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-blue-300 dark:bg-slate-900 ${selectedMethod === account.method ? 'border-blue-500 ring-4 ring-blue-100 dark:ring-blue-950' : 'border-slate-200 dark:border-slate-800'}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{account.name}</p>
                <p className="tnum mt-2 text-xl font-bold tracking-tight">{formatPkr(account.balancePaisa)}</p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950">{accountIcons[account.method]}</span>
            </div>
            <p className="tnum mt-3 text-xs text-slate-500">In {formatPkr(account.totalInPaisa)} · Out {formatPkr(account.totalOutPaisa)}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Money</p><p className="tnum mt-2 text-xl font-bold">{formatPkr(overview.totals.totalMoneyPaisa)}</p></Card>
        <Card className="p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Received</p><p className="tnum mt-2 text-xl font-bold text-emerald-600">{formatPkr(overview.totals.totalInPaisa)}</p></Card>
        <Card className="p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Paid Out</p><p className="tnum mt-2 text-xl font-bold text-red-600">{formatPkr(overview.totals.totalOutPaisa)}</p></Card>
        <Card className="p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Receivable / Payable</p><p className="tnum mt-2 text-base font-bold">{formatPkr(overview.totals.receivablePaisa)} <span className="text-slate-400">/</span> {formatPkr(overview.totals.payablePaisa)}</p></Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ['books', 'Account Book'], ['history', 'Payment History'], ['parties', 'Customer & Supplier Ledgers'], ['accounting', 'Chart, Journals & Statements'],
        ] as const).map(([value, label]) => (
          <button key={value} onClick={() => setTab(value)}
            className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${tab === value ? 'bg-blue-600 text-white' : 'border border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'books' && (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-100 p-4 dark:border-slate-800">
            <h3 className="font-bold">{selectedAccount?.name} Book</h3>
            <p className="mt-1 text-sm text-slate-500">Every journal movement in this account with running balance.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
                <th className="px-5 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Voucher</th>
                <th className="px-4 py-3 font-semibold">Description</th><th className="px-4 py-3 text-right font-semibold">Money In</th>
                <th className="px-4 py-3 text-right font-semibold">Money Out</th><th className="px-4 py-3 text-right font-semibold">Balance</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ledger.length === 0 ? (
                  <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-500">No movements in this account yet.</td></tr>
                ) : ledger.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-5 py-3.5">{formatDate(entry.date)}</td>
                    <td className="px-4 py-3.5 font-semibold">{entry.voucherNo}</td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{entry.description}</td>
                    <td className="tnum px-4 py-3.5 text-right font-semibold text-emerald-600">{entry.debitPaisa ? formatPkr(entry.debitPaisa) : '—'}</td>
                    <td className="tnum px-4 py-3.5 text-right font-semibold text-red-600">{entry.creditPaisa ? formatPkr(entry.creditPaisa) : '—'}</td>
                    <td className="tnum px-4 py-3.5 text-right font-bold">{formatPkr(entry.balancePaisa)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'history' && (
        <Card className="overflow-hidden">
          <div className="grid gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:grid-cols-[1fr_180px_180px]">
            <div className="relative">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search party, invoice, reference or notes…" className={`${inputClass} pl-10`} />
            </div>
            <select className={inputClass} value={direction} onChange={(e) => setDirection(e.target.value as 'all' | 'in' | 'out')}>
              <option value="all">All Directions</option><option value="in">Money In</option><option value="out">Money Out</option>
            </select>
            <select className={inputClass} value={methodFilter} onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}>
              <option value="all">All Accounts</option><option value="cash">Cash</option><option value="bank">Bank</option>
              <option value="easypaisa">Easypaisa</option><option value="jazzcash">JazzCash</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-sm">
              <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
                <th className="px-5 py-3 font-semibold">Date</th><th className="px-4 py-3 font-semibold">Party</th>
                <th className="px-4 py-3 font-semibold">Invoice / Reference</th><th className="px-4 py-3 font-semibold">Account</th>
                <th className="px-4 py-3 font-semibold">Direction</th><th className="px-4 py-3 text-right font-semibold">Amount</th>
                <th className="px-4 py-3 font-semibold">Notes</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.length === 0 ? (
                  <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-500">No payments match these filters.</td></tr>
                ) : payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="px-5 py-3.5">{formatDate(payment.date)}</td>
                    <td className="px-4 py-3.5 font-semibold">{payment.partyName}</td>
                    <td className="px-4 py-3.5">{payment.invoiceNo || payment.reference || '—'}</td>
                    <td className="px-4 py-3.5"><Badge tone="blue">{METHOD_LABELS[payment.method]}</Badge></td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center gap-1 font-semibold ${payment.direction === 'in' ? 'text-emerald-600' : 'text-red-600'}`}>
                        {payment.direction === 'in' ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                        {payment.direction === 'in' ? 'In' : 'Out'}
                      </span>
                    </td>
                    <td className="tnum px-4 py-3.5 text-right font-bold">{formatPkr(payment.amountPaisa)}</td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{payment.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'parties' && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-100 p-4 dark:border-slate-800">
              <HandCoins size={18} className="text-blue-600" /><h3 className="font-bold">Customer Balances Receivable</h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.customers.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">No customers yet.</p>
              ) : overview.customers.map((customer) => (
                <div key={customer.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div><p className="font-semibold">{customer.name}</p><p className="tnum text-xs text-slate-500">{customer.phone || 'Customer'}</p></div>
                  <div className="flex items-center gap-3">
                    <strong className={`tnum ${customer.balancePaisa > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{formatPkr(customer.balancePaisa)}</strong>
                    <button onClick={() => void openCustomerLedger(customer.id)} className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><BookOpenText size={14} />Ledger</button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <Card className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-100 p-4 dark:border-slate-800">
              <Building2 size={18} className="text-blue-600" /><h3 className="font-bold">Supplier Balances Payable</h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.suppliers.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">No suppliers yet.</p>
              ) : overview.suppliers.map((supplier) => (
                <div key={supplier.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div><p className="font-semibold">{supplier.name}</p><p className="tnum text-xs text-slate-500">{supplier.phone || supplier.company || 'Supplier'}</p></div>
                  <div className="flex items-center gap-3">
                    <strong className={`tnum ${supplier.balancePaisa > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{formatPkr(supplier.balancePaisa)}</strong>
                    <button onClick={() => void openSupplierLedger(supplier.id)} className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><BookOpenText size={14} />Ledger</button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'accounting' && <AccountingReports onChanged={onChanged} />}

      <p className="flex items-center gap-2 text-[13px] text-slate-500">
        <CircleDollarSign size={15} />Customer receipts and supplier payments are recorded from Sales, Customers, Purchases and Suppliers. This page brings every money movement together.
      </p>

      {transferring && <TransferModal overview={overview} onClose={() => setTransferring(false)} onSaved={afterMoneyAction} />}
      {capital && <CapitalModal overview={overview} onClose={() => setCapital(false)} onSaved={afterMoneyAction} />}
      {partyLedger && <PartyLedgerModal ledger={partyLedger} onClose={() => setPartyLedger(null)} />}
    </div>
  );
}
