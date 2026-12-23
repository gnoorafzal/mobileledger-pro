import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  BookOpenText, Eye, Landmark, Plus, RotateCcw, Scale, Search, Trash2, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatPkr, rupeesToPaisa } from '../lib/format';
import type {
  AccountType, AccountingOverview, JournalEntryDetail, JournalEntrySummary, StatementLine,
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

function AddAccountModal({ onClose, onSaved }: {
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('expense');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.saveAccount({ code, name, type });
      await onSaved(`Account ${saved.code} — ${saved.name} added to the chart of accounts.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Add Account" subtitle="Use a unique code, for example 6200 for a new expense account." onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label><span className={labelClass}>Account Code *</span>
          <input className={inputClass} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="6200" autoFocus />
        </label>
        <label><span className={labelClass}>Account Type</span>
          <select className={inputClass} value={type} onChange={(e) => setType(e.target.value as AccountType)}>
            <option value="asset">Asset</option><option value="liability">Liability</option>
            <option value="equity">Equity</option><option value="income">Income</option>
            <option value="expense">Expense</option>
          </select>
        </label>
        <label className="sm:col-span-2"><span className={labelClass}>Account Name *</span>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Marketing Expense" />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Add Account'}</button>
        </div>
      </form>
    </Modal>
  );
}

interface JournalLineForm {
  key: string;
  accountCode: string;
  debitRupees: string;
  creditRupees: string;
  memo: string;
}

function ManualJournalModal({ overview, onClose, onSaved }: {
  overview: AccountingOverview;
  onClose: () => void;
  onSaved: (detail: JournalEntryDetail) => Promise<void>;
}) {
  const firstAccount = overview.accounts.find((account) => account.isActive)?.code ?? '';
  const [date, setDate] = useState(today());
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<JournalLineForm[]>([
    { key: crypto.randomUUID(), accountCode: firstAccount, debitRupees: '', creditRupees: '', memo: '' },
    { key: crypto.randomUUID(), accountCode: firstAccount, debitRupees: '', creditRupees: '', memo: '' },
  ]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const totalDebit = lines.reduce((sum, line) => sum + rupeesToPaisa(line.debitRupees), 0);
  const totalCredit = lines.reduce((sum, line) => sum + rupeesToPaisa(line.creditRupees), 0);
  const difference = totalDebit - totalCredit;

  function updateLine(key: string, patch: Partial<JournalLineForm>) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line));
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.createManualJournal({
        date, description,
        lines: lines.map((line) => ({
          accountCode: line.accountCode,
          debitPaisa: rupeesToPaisa(line.debitRupees),
          creditPaisa: rupeesToPaisa(line.creditRupees),
          memo: line.memo,
        })),
      });
      await onSaved(saved);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="New Journal Voucher" subtitle="Total debit must equal total credit. Posted journals cannot be edited or deleted — corrections use a reversal." onClose={onClose} wide>
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
          <label><span className={labelClass}>Date</span>
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label><span className={labelClass}>Description *</span>
            <input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Reason for this journal entry" autoFocus />
          </label>
        </div>
        <div className="grid gap-2">
          {lines.map((line) => (
            <div key={line.key} className="grid items-end gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800 lg:grid-cols-[1fr_150px_150px_1fr_36px]">
              <label><span className={labelClass}>Account</span>
                <select className={inputClass} value={line.accountCode} onChange={(e) => updateLine(line.key, { accountCode: e.target.value })}>
                  {overview.accounts.filter((account) => account.isActive).map((account) => (
                    <option key={account.id} value={account.code}>{account.code} — {account.name}</option>
                  ))}
                </select>
              </label>
              <label><span className={labelClass}>Debit (PKR)</span>
                <input inputMode="decimal" className={`${inputClass} tnum`} value={line.debitRupees} placeholder="0"
                  onChange={(e) => updateLine(line.key, { debitRupees: e.target.value, creditRupees: e.target.value ? '' : line.creditRupees })} />
              </label>
              <label><span className={labelClass}>Credit (PKR)</span>
                <input inputMode="decimal" className={`${inputClass} tnum`} value={line.creditRupees} placeholder="0"
                  onChange={(e) => updateLine(line.key, { creditRupees: e.target.value, debitRupees: e.target.value ? '' : line.debitRupees })} />
              </label>
              <label><span className={labelClass}>Memo</span>
                <input className={inputClass} value={line.memo} onChange={(e) => updateLine(line.key, { memo: e.target.value })} placeholder="Optional" />
              </label>
              <button type="button" disabled={lines.length <= 2}
                onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}
                className="rounded-lg p-2.5 text-red-500 hover:bg-red-50 disabled:opacity-30 dark:hover:bg-red-950"><Trash2 size={16} /></button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => setLines((current) => [...current, {
            key: crypto.randomUUID(), accountCode: firstAccount, debitRupees: '', creditRupees: '', memo: '',
          }])} className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <Plus size={16} />Add Line
          </button>
          <div className="tnum text-sm">
            <span className="mr-4">Debit <strong>{formatPkr(totalDebit)}</strong></span>
            <span className="mr-4">Credit <strong>{formatPkr(totalCredit)}</strong></span>
            <Badge tone={difference === 0 && totalDebit > 0 ? 'green' : 'red'}>
              {difference === 0 && totalDebit > 0 ? 'Balanced' : `Difference ${formatPkr(difference)}`}
            </Badge>
          </div>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy || difference !== 0 || totalDebit <= 0} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {busy ? 'Posting…' : 'Post Journal'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function JournalDetailModal({ detail, onClose, onReverse }: {
  detail: JournalEntryDetail;
  onClose: () => void;
  onReverse: () => void;
}) {
  const { entry, lines } = detail;
  const canReverse = entry.sourceType === 'manual_journal' && !entry.reversedById;
  return (
    <Modal title={`${entry.voucherNo} — Journal Voucher`} subtitle={`${formatDate(entry.date)} · ${entry.description}`} onClose={onClose} wide>
      <div className="mt-5 flex flex-wrap gap-2">
        <Badge tone="blue">{entry.sourceType.replaceAll('_', ' ')}</Badge>
        <Badge tone={entry.totalDebitPaisa === entry.totalCreditPaisa ? 'green' : 'red'}>
          {entry.totalDebitPaisa === entry.totalCreditPaisa ? 'Balanced' : 'Out of Balance'}
        </Badge>
        {entry.reversedById && <Badge tone="amber">Reversed</Badge>}
        {entry.reversalOfId && <Badge tone="amber">Reversal Entry</Badge>}
      </div>
      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
            <th className="px-4 py-3 font-semibold">Code</th><th className="px-4 py-3 font-semibold">Account</th>
            <th className="px-4 py-3 font-semibold">Memo</th><th className="px-4 py-3 text-right font-semibold">Debit</th>
            <th className="px-4 py-3 text-right font-semibold">Credit</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {lines.map((line) => (
              <tr key={line.id}>
                <td className="tnum px-4 py-3 font-semibold">{line.accountCode}</td>
                <td className="px-4 py-3">{line.accountName}</td>
                <td className="px-4 py-3 text-slate-500">{line.memo || '—'}</td>
                <td className="tnum px-4 py-3 text-right">{line.debitPaisa ? formatPkr(line.debitPaisa) : '—'}</td>
                <td className="tnum px-4 py-3 text-right">{line.creditPaisa ? formatPkr(line.creditPaisa) : '—'}</td>
              </tr>
            ))}
            <tr className="bg-slate-50 font-bold dark:bg-slate-800/60">
              <td colSpan={3} className="px-4 py-3">Total</td>
              <td className="tnum px-4 py-3 text-right">{formatPkr(entry.totalDebitPaisa)}</td>
              <td className="tnum px-4 py-3 text-right">{formatPkr(entry.totalCreditPaisa)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {!canReverse && entry.sourceType !== 'manual_journal' && (
        <p className="mt-4 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          Operational journals are corrected through their own module so stock and party balances stay reconciled.
        </p>
      )}
      <div className="mt-5 flex justify-end gap-3">
        <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Close</button>
        <button disabled={!canReverse} onClick={onReverse} className="flex items-center gap-2 rounded-lg bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-40">
          <RotateCcw size={16} />Reverse Entry
        </button>
      </div>
    </Modal>
  );
}

function ReverseModal({ entry, onClose, onSaved }: {
  entry: JournalEntrySummary;
  onClose: () => void;
  onSaved: (detail: JournalEntryDetail) => Promise<void>;
}) {
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.reverseJournal(entry.id, date, reason);
      await onSaved(saved);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Reverse ${entry.voucherNo}`} subtitle="The original entry stays in the books. A new opposite entry cancels its effect." onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <label><span className={labelClass}>Reversal Date</span>
          <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label><span className={labelClass}>Reason *</span>
          <textarea rows={3} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this entry being reversed?" autoFocus />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50">{busy ? 'Reversing…' : 'Post Reversal'}</button>
        </div>
      </form>
    </Modal>
  );
}

function StatementTable({ title, lines, totalLabel, total }: {
  title: string;
  lines: StatementLine[];
  totalLabel: string;
  total: number;
}) {
  return (
    <div>
      <h4 className="font-bold">{title}</h4>
      <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {lines.length === 0 ? (
          <p className="px-4 py-5 text-center text-sm text-slate-500">No balances.</p>
        ) : lines.map((line) => (
          <div key={line.code} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span><span className="tnum mr-2 font-semibold text-slate-500">{line.code}</span>{line.name}</span>
            <strong className="tnum">{formatPkr(line.amountPaisa)}</strong>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 bg-slate-50 px-4 py-3 text-sm font-bold dark:bg-slate-800/60">
          <span>{totalLabel}</span><span className="tnum">{formatPkr(total)}</span>
        </div>
      </div>
    </div>
  );
}

export function AccountingReports({ onChanged }: { onChanged: () => void }) {
  const [overview, setOverview] = useState<AccountingOverview | null>(null);
  const [fromDate, setFromDate] = useState('2000-01-01');
  const [toDate, setToDate] = useState(today());
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | AccountType>('all');
  const [journalSearch, setJournalSearch] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [addingAccount, setAddingAccount] = useState(false);
  const [creatingJournal, setCreatingJournal] = useState(false);
  const [detail, setDetail] = useState<JournalEntryDetail | null>(null);
  const [reversing, setReversing] = useState<JournalEntrySummary | null>(null);

  const reload = useCallback(async () => {
    try {
      setOverview(await api.getAccountingOverview(fromDate, toDate));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [fromDate, toDate]);

  useEffect(() => { void reload(); }, [reload]);

  const refresh = useCallback(async (text: string) => {
    await reload(); onChanged(); setMessage(text);
  }, [reload, onChanged]);

  const accounts = useMemo(() => {
    if (!overview) return [];
    const needle = search.trim().toLowerCase();
    return overview.accounts.filter((account) =>
      (typeFilter === 'all' || account.type === typeFilter)
      && (!needle || `${account.code} ${account.name}`.toLowerCase().includes(needle)));
  }, [overview, search, typeFilter]);

  const journals = useMemo(() => {
    if (!overview) return [];
    const needle = journalSearch.trim().toLowerCase();
    return overview.journals.filter((journal) =>
      !needle || `${journal.voucherNo} ${journal.description} ${journal.sourceType}`.toLowerCase().includes(needle));
  }, [overview, journalSearch]);

  async function openJournal(journal: JournalEntrySummary) {
    setError('');
    try { setDetail(await api.getJournalDetail(journal.id)); }
    catch (err) { setError(errorMessage(err)); }
  }

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading accounting…'}</p>;

  const trial = overview.trialBalance;
  const pnl = overview.profitAndLoss;
  const sheet = overview.balanceSheet;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold">Double-Entry Accounting</h3>
            <Badge tone="green">Stage 7 · Working</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">Chart of accounts, journal vouchers, trial balance, profit &amp; loss and balance sheet.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label><span className={labelClass}>From</span>
            <input type="date" className={inputClass} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>
          <label><span className={labelClass}>To</span>
            <input type="date" className={inputClass} value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
          <button onClick={() => setCreatingJournal(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
            <BookOpenText size={17} />New Journal
          </button>
        </div>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Trial Balance</p>
          <p className="tnum mt-2 text-xl font-bold">{formatPkr(trial.totalDebitPaisa)}</p>
          <p className="mt-1"><Badge tone={trial.differencePaisa === 0 ? 'green' : 'red'}>{trial.differencePaisa === 0 ? 'Debit = Credit' : `Difference ${formatPkr(trial.differencePaisa)}`}</Badge></p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Net Profit (Period)</p>
          <p className={`tnum mt-2 text-xl font-bold ${pnl.netProfitPaisa >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatPkr(pnl.netProfitPaisa)}</p>
          <p className="tnum mt-1 text-xs text-slate-500">Income {formatPkr(pnl.totalIncomePaisa)} · Expenses {formatPkr(pnl.totalExpensesPaisa)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Assets</p>
          <p className="tnum mt-2 text-xl font-bold">{formatPkr(sheet.totalAssetsPaisa)}</p>
          <p className="mt-1"><Badge tone={sheet.differencePaisa === 0 ? 'green' : 'red'}>{sheet.differencePaisa === 0 ? 'Balance Sheet Balanced' : `Difference ${formatPkr(sheet.differencePaisa)}`}</Badge></p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Journal Vouchers</p>
          <p className="tnum mt-2 text-xl font-bold">{overview.journals.length}</p>
          <p className="mt-1 text-xs text-slate-500">In selected period</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="flex items-center gap-2"><Landmark size={18} className="text-blue-600" /><h3 className="font-bold">Chart of Accounts</h3></div>
          <button onClick={() => setAddingAccount(true)} className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <Plus size={16} />Add Account
          </button>
        </div>
        <div className="grid gap-3 border-b border-slate-100 p-4 dark:border-slate-800 lg:grid-cols-[1fr_200px]">
          <div className="relative">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search account code or name…" className={`${inputClass} pl-10`} />
          </div>
          <select className={inputClass} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as 'all' | AccountType)}>
            <option value="all">All Types</option><option value="asset">Assets</option>
            <option value="liability">Liabilities</option><option value="equity">Equity</option>
            <option value="income">Income</option><option value="expense">Expenses</option>
          </select>
        </div>
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="sticky top-0"><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800">
              <th className="px-5 py-3 font-semibold">Code</th><th className="px-4 py-3 font-semibold">Account</th>
              <th className="px-4 py-3 font-semibold">Type</th><th className="px-4 py-3 text-right font-semibold">Debit</th>
              <th className="px-4 py-3 text-right font-semibold">Credit</th><th className="px-4 py-3 text-right font-semibold">Balance</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {accounts.map((account) => (
                <tr key={account.id}>
                  <td className="tnum px-5 py-3 font-semibold">{account.code}</td>
                  <td className="px-4 py-3 font-semibold">{account.name}{account.isSystem && <span className="ml-2 text-xs font-medium text-slate-400">System</span>}</td>
                  <td className="px-4 py-3"><Badge tone="slate">{account.type}</Badge></td>
                  <td className="tnum px-4 py-3 text-right">{account.debitPaisa ? formatPkr(account.debitPaisa) : '—'}</td>
                  <td className="tnum px-4 py-3 text-right">{account.creditPaisa ? formatPkr(account.creditPaisa) : '—'}</td>
                  <td className="tnum px-4 py-3 text-right font-bold">
                    {formatPkr(Math.abs(account.balancePaisa))} {account.balancePaisa > 0 ? 'Dr' : account.balancePaisa < 0 ? 'Cr' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="flex items-center gap-2"><BookOpenText size={18} className="text-blue-600" /><h3 className="font-bold">Journal Vouchers</h3></div>
          <div className="relative mt-3 max-w-xl">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={journalSearch} onChange={(e) => setJournalSearch(e.target.value)} placeholder="Search voucher, description or source…" className={`${inputClass} pl-10`} />
          </div>
        </div>
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="sticky top-0"><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800">
              <th className="px-5 py-3 font-semibold">Voucher</th><th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Description</th><th className="px-4 py-3 font-semibold">Source</th>
              <th className="px-4 py-3 text-right font-semibold">Debit</th><th className="px-4 py-3 text-right font-semibold">Credit</th>
              <th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 text-right font-semibold">Action</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {journals.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-500">No journal vouchers in this period.</td></tr>
              ) : journals.map((journal) => (
                <tr key={journal.id}>
                  <td className="px-5 py-3 font-semibold">{journal.voucherNo}</td>
                  <td className="px-4 py-3">{formatDate(journal.date)}</td>
                  <td className="max-w-md truncate px-4 py-3 text-slate-600 dark:text-slate-300">{journal.description}</td>
                  <td className="px-4 py-3"><Badge tone="blue">{journal.sourceType.replaceAll('_', ' ')}</Badge></td>
                  <td className="tnum px-4 py-3 text-right">{formatPkr(journal.totalDebitPaisa)}</td>
                  <td className="tnum px-4 py-3 text-right">{formatPkr(journal.totalCreditPaisa)}</td>
                  <td className="px-4 py-3">
                    {journal.reversedById ? <Badge tone="amber">Reversed</Badge>
                      : journal.reversalOfId ? <Badge tone="amber">Reversal</Badge>
                        : <Badge tone="green">Posted</Badge>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button title="View journal" onClick={() => void openJournal(journal)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><Eye size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2"><Scale size={18} className="text-blue-600" /><h3 className="font-bold">Trial Balance</h3></div>
            <Badge tone={trial.differencePaisa === 0 ? 'green' : 'red'}>{trial.differencePaisa === 0 ? 'Balanced' : 'Out of Balance'}</Badge>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead><tr className="text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3 font-semibold">Account</th>
                <th className="py-2 pr-3 text-right font-semibold">Debit</th>
                <th className="py-2 text-right font-semibold">Credit</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {trial.lines.map((line) => (
                  <tr key={line.code}>
                    <td className="py-2.5 pr-3"><span className="tnum mr-2 font-semibold text-slate-500">{line.code}</span>{line.name}</td>
                    <td className="tnum py-2.5 pr-3 text-right">{line.debitPaisa ? formatPkr(line.debitPaisa) : '—'}</td>
                    <td className="tnum py-2.5 text-right">{line.creditPaisa ? formatPkr(line.creditPaisa) : '—'}</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td className="py-3 pr-3">Total</td>
                  <td className="tnum py-3 pr-3 text-right">{formatPkr(trial.totalDebitPaisa)}</td>
                  <td className="tnum py-3 text-right">{formatPkr(trial.totalCreditPaisa)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="grid content-start gap-5 p-5">
          <h3 className="font-bold">Profit &amp; Loss</h3>
          <StatementTable title="Income" lines={pnl.income} totalLabel="Total Income" total={pnl.totalIncomePaisa} />
          <StatementTable title="Expenses" lines={pnl.expenses} totalLabel="Total Expenses" total={pnl.totalExpensesPaisa} />
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 font-bold dark:bg-slate-800/60">
            <span>Net Profit</span>
            <span className={`tnum ${pnl.netProfitPaisa >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatPkr(pnl.netProfitPaisa)}</span>
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-bold">Balance Sheet</h3>
          <Badge tone={sheet.differencePaisa === 0 ? 'green' : 'red'}>{sheet.differencePaisa === 0 ? 'Assets = Liabilities + Equity' : `Difference ${formatPkr(sheet.differencePaisa)}`}</Badge>
        </div>
        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <StatementTable title="Assets" lines={sheet.assets} totalLabel="Total Assets" total={sheet.totalAssetsPaisa} />
          <div className="grid content-start gap-5">
            <StatementTable title="Liabilities" lines={sheet.liabilities} totalLabel="Total Liabilities" total={sheet.totalLiabilitiesPaisa} />
            <StatementTable
              title="Equity"
              lines={[
                ...sheet.equity,
                { code: 'RE', name: 'Retained Earnings (Profit)', amountPaisa: sheet.retainedEarningsPaisa },
              ]}
              totalLabel="Total Equity + Retained Earnings"
              total={sheet.totalEquityPaisa + sheet.retainedEarningsPaisa}
            />
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 font-bold dark:bg-slate-800/60">
              <span>Total Liabilities + Equity</span>
              <span className="tnum">{formatPkr(sheet.totalLiabilitiesAndEquityPaisa)}</span>
            </div>
          </div>
        </div>
      </Card>

      {addingAccount && <AddAccountModal onClose={() => setAddingAccount(false)} onSaved={refresh} />}
      {creatingJournal && (
        <ManualJournalModal
          overview={overview}
          onClose={() => setCreatingJournal(false)}
          onSaved={async (saved) => {
            await refresh(`Journal ${saved.entry.voucherNo} posted — ${formatPkr(saved.entry.totalDebitPaisa)} balanced.`);
            setDetail(saved);
          }}
        />
      )}
      {detail && (
        <JournalDetailModal
          detail={detail}
          onClose={() => setDetail(null)}
          onReverse={() => { setReversing(detail.entry); setDetail(null); }}
        />
      )}
      {reversing && (
        <ReverseModal
          entry={reversing}
          onClose={() => setReversing(null)}
          onSaved={async (saved) => {
            await refresh(`Reversal ${saved.entry.voucherNo} posted.`);
            setDetail(saved);
          }}
        />
      )}
    </div>
  );
}
