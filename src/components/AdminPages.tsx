import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  DatabaseBackup, Download, History, KeyRound, Moon, Plus, RotateCcw,
  Save, ShieldCheck, Sun, UserRound, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import type {
  AdminOverview, AppState, AppUser, BackupOverview, ShopProfile, UserRole,
} from '../lib/types';

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-blue-950';
const labelClass = 'mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-slate-200';
const PERMISSIONS = [
  'dashboard', 'inventory', 'products', 'imei', 'sales', 'purchases', 'customers',
  'suppliers', 'accounting', 'expenses', 'returns', 'warranty', 'reports', 'users', 'backup', 'settings',
];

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

function Modal({ title, subtitle, onClose, children }: {
  title: string; subtitle?: string; onClose: () => void; children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/50 p-4" onClick={onClose}>
      <div onClick={(event) => event.stopPropagation()} className="mx-auto my-6 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UsersPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<AppUser | null>(null);
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState<AppUser | null>(null);

  const reload = useCallback(async () => {
    try {
      setOverview(await api.getAdminOverview());
      setError('');
    } catch (err) { setError(errorMessage(err)); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const refresh = useCallback(async (text: string) => {
    await reload(); setMessage(text);
  }, [reload]);

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading users…'}</p>;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">Users &amp; Permissions</h2>
            <Badge tone="green">Stage 10 · Working</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">Admin, manager and cashier accounts with module permissions and an audit log.</p>
        </div>
        <button onClick={() => setCreating(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
          <Plus size={17} />Add User
        </button>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
              <th className="px-5 py-3 font-semibold">User</th><th className="px-4 py-3 font-semibold">Role</th>
              <th className="px-4 py-3 font-semibold">Permissions</th><th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Last Login</th><th className="px-4 py-3 text-right font-semibold">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.users.map((user) => (
                <tr key={user.id}>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950"><UserRound size={17} /></span>
                      <div><p className="font-semibold">{user.displayName}</p><p className="text-xs text-slate-500">@{user.username}</p></div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5"><Badge tone={user.role === 'admin' ? 'blue' : user.role === 'manager' ? 'amber' : 'slate'}>{user.role}</Badge></td>
                  <td className="max-w-sm px-4 py-3.5 text-[13px] text-slate-600 dark:text-slate-300">
                    {user.permissions.includes('all') ? 'All modules' : user.permissions.join(', ')}
                  </td>
                  <td className="px-4 py-3.5"><Badge tone={user.isActive ? 'green' : 'red'}>{user.isActive ? 'Active' : 'Inactive'}</Badge></td>
                  <td className="px-4 py-3.5">{user.lastLoginAt ? formatDate(user.lastLoginAt.slice(0, 10)) : 'Never'}</td>
                  <td className="px-4 py-3.5 text-right">
                    <button onClick={() => setEditing(user)} className="mr-2 rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Edit</button>
                    <button onClick={() => setResetting(user)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Reset Password</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 p-4 dark:border-slate-800">
          <History size={18} className="text-blue-600" /><h3 className="font-bold">Audit Log</h3>
        </div>
        <div className="max-h-96 overflow-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="sticky top-0"><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800">
              <th className="px-5 py-3 font-semibold">Time</th><th className="px-4 py-3 font-semibold">User</th>
              <th className="px-4 py-3 font-semibold">Action</th><th className="px-4 py-3 font-semibold">Details</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.audit.length === 0 ? (
                <tr><td colSpan={4} className="px-5 py-8 text-center text-slate-500">No audit entries in browser preview.</td></tr>
              ) : overview.audit.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-5 py-3">{formatDate(entry.createdAt.slice(0, 10))}</td>
                  <td className="px-4 py-3 font-semibold">{entry.userName}</td>
                  <td className="px-4 py-3"><Badge tone="slate">{entry.action.replaceAll('_', ' ')}</Badge></td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{entry.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {(creating || editing) && (
        <UserModal
          user={editing}
          onClose={() => { setCreating(false); setEditing(null); }}
          onSaved={refresh}
        />
      )}
      {resetting && <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} onSaved={refresh} />}
    </div>
  );
}

function UserModal({ user, onClose, onSaved }: {
  user: AppUser | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [username, setUsername] = useState(user?.username ?? '');
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [role, setRole] = useState<UserRole>(user?.role ?? 'cashier');
  const [password, setPassword] = useState('');
  const [permissions, setPermissions] = useState<string[]>(user?.permissions ?? []);
  const [isActive, setIsActive] = useState(user?.isActive ?? true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const saved = await api.saveUser({
        id: user?.id, username, displayName, role, password, permissions, isActive,
      });
      await onSaved(`User ${saved.displayName} (@${saved.username}) saved as ${saved.role}.`);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title={user ? `Edit ${user.displayName}` : 'Add User'} subtitle="Leave permissions empty to use the role defaults." onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label><span className={labelClass}>Display Name *</span>
          <input className={inputClass} value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoFocus />
        </label>
        <label><span className={labelClass}>Username *</span>
          <input className={inputClass} value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} />
        </label>
        <label><span className={labelClass}>Role</span>
          <select className={inputClass} value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            <option value="admin">Admin — full access</option>
            <option value="manager">Manager — shop operations</option>
            <option value="cashier">Cashier — sales counter</option>
          </select>
        </label>
        <label><span className={labelClass}>{user ? 'New Password (optional)' : 'Password *'}</span>
          <input type="password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 8 characters" />
        </label>
        <div className="sm:col-span-2">
          <span className={labelClass}>Module Permissions</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PERMISSIONS.map((permission) => (
              <label key={permission} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-[13px] font-medium capitalize dark:border-slate-800">
                <input type="checkbox" className="h-4 w-4 accent-blue-600"
                  checked={permissions.includes(permission) || permissions.includes('all')}
                  onChange={(event) => setPermissions((current) => event.target.checked
                    ? [...current.filter((item) => item !== 'all'), permission]
                    : current.filter((item) => item !== permission && item !== 'all'))} />
                {permission}
              </label>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-blue-600" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Active user
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Save User'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose, onSaved }: {
  user: AppUser;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await api.resetUserPassword(user.id, password);
      await onSaved(`Password reset for @${user.username}.`);
      onClose();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return (
    <Modal title={`Reset Password — @${user.username}`} onClose={onClose}>
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <label><span className={labelClass}>New Password *</span>
          <input type="password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 8 characters" autoFocus />
        </label>
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
          <button disabled={busy} className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            <KeyRound size={16} />{busy ? 'Saving…' : 'Reset Password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function BackupPage({ onRestored }: { onRestored: (state: AppState) => void }) {
  const [overview, setOverview] = useState<BackupOverview | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [confirmRestore, setConfirmRestore] = useState(false);

  const reload = useCallback(async () => {
    try {
      setOverview(await api.getBackupOverview());
      setError('');
    } catch (err) { setError(errorMessage(err)); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  async function createBackup() {
    setBusy('backup'); setError(''); setMessage('');
    try {
      const record = await api.createBackup();
      if (record) {
        await reload();
        setMessage(`Validated backup saved: ${record.fileName} (${formatBytes(record.sizeBytes)}).`);
      }
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(''); }
  }

  async function restoreBackup() {
    setBusy('restore'); setError(''); setMessage('');
    try {
      const state = await api.restoreBackup();
      setConfirmRestore(false);
      if (state) onRestored(state);
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(''); }
  }

  async function toggleAuto(enabled: boolean) {
    setError('');
    try {
      setOverview(await api.setAutoBackup(enabled));
      setMessage(enabled ? 'Daily automatic backup is on. It runs after admin login.' : 'Automatic backup is off.');
    } catch (err) { setError(errorMessage(err)); }
  }

  if (!overview) return <p className="text-sm text-slate-500">{error || 'Loading backups…'}</p>;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">Backup &amp; Restore</h2>
            <Badge tone="green">Stage 10 · Working</Badge>
          </div>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">Validated local backups. Restore checks the file first and saves a safety backup of the current database before replacing it.</p>
        </div>
        <div className="flex gap-2">
          <button disabled={busy !== ''} onClick={() => setConfirmRestore(true)} className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <RotateCcw size={17} />Restore Backup
          </button>
          <button disabled={busy !== ''} onClick={() => void createBackup()} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50">
            <Download size={17} />{busy === 'backup' ? 'Backing Up…' : 'Backup Now'}
          </button>
        </div>
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <DatabaseBackup size={22} className="text-blue-600" />
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Database Size</p>
          <p className="tnum mt-1 text-xl font-bold">{formatBytes(overview.databaseSizeBytes)}</p>
          <p className="mt-2 break-all text-xs text-slate-500">{overview.databasePath}</p>
        </Card>
        <Card className="p-5">
          <ShieldCheck size={22} className="text-emerald-600" />
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Last Backup</p>
          <p className="mt-1 text-xl font-bold">{overview.lastBackupAt ? formatDate(overview.lastBackupAt.slice(0, 10)) : 'Never'}</p>
          <p className="mt-2 text-xs text-slate-500">Every backup is integrity-checked after creation.</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Automatic Backup</p>
          <label className="mt-3 flex cursor-pointer items-center justify-between gap-3">
            <span className="text-sm font-semibold">Daily after admin login</span>
            <input type="checkbox" className="h-5 w-5 accent-blue-600" checked={overview.autoBackup}
              onChange={(event) => void toggleAuto(event.target.checked)} />
          </label>
          <p className="mt-2 text-xs text-slate-500">Saved beside the database in the backups folder. Copy backups to USB regularly.</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800"><h3 className="font-bold">Backup History</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
              <th className="px-5 py-3 font-semibold">Backup File</th><th className="px-4 py-3 font-semibold">Type</th>
              <th className="px-4 py-3 text-right font-semibold">Size</th><th className="px-4 py-3 font-semibold">Validated</th>
              <th className="px-4 py-3 font-semibold">Created</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.backups.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-slate-500">No backups yet. Create your first backup now.</td></tr>
              ) : overview.backups.map((backup) => (
                <tr key={backup.id}>
                  <td className="px-5 py-3.5"><p className="font-semibold">{backup.fileName}</p><p className="max-w-md truncate text-xs text-slate-500">{backup.path}</p></td>
                  <td className="px-4 py-3.5"><Badge tone="blue">{backup.kind}</Badge></td>
                  <td className="tnum px-4 py-3.5 text-right">{formatBytes(backup.sizeBytes)}</td>
                  <td className="px-4 py-3.5"><Badge tone={backup.validated ? 'green' : 'red'}>{backup.validated ? 'Validated' : 'Not validated'}</Badge></td>
                  <td className="px-4 py-3.5">{formatDate(backup.createdAt.slice(0, 10))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {confirmRestore && (
        <Modal title="Restore a Backup?" subtitle="The selected file is validated first. A safety backup of the current database is saved, then you will be signed out." onClose={() => setConfirmRestore(false)}>
          <div className="mt-6 flex justify-end gap-3">
            <button onClick={() => setConfirmRestore(false)} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700">Cancel</button>
            <button disabled={busy !== ''} onClick={() => void restoreBackup()} className="rounded-lg bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50">
              {busy === 'restore' ? 'Restoring…' : 'Choose Backup File'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function SettingsPage({ state, onState, onTheme }: {
  state: AppState;
  onState: (state: AppState) => void;
  onTheme: (theme: 'light' | 'dark') => void;
}) {
  const [profile, setProfile] = useState<ShopProfile>(state.shop ?? {
    shopName: '', ownerName: '', phone: '', address: '', currency: 'PKR',
    timezone: 'Asia/Karachi', financialYearStart: '2026-07-01',
  });
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  async function saveProfile(event: FormEvent) {
    event.preventDefault(); setBusy('profile'); setError(''); setMessage('');
    try {
      onState(await api.updateShopProfile(profile));
      setMessage('Shop settings saved.');
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(''); }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault(); setBusy('password'); setError(''); setMessage('');
    try {
      onState(await api.changeOwnPassword(currentPassword, newPassword));
      setCurrentPassword(''); setNewPassword('');
      setMessage('Your password has been changed.');
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(''); }
  }

  return (
    <div className="grid gap-5">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-bold tracking-tight">Settings</h2>
          <Badge tone="green">Stage 10 · Working</Badge>
        </div>
        <p className="mt-1 text-sm text-slate-500">Shop profile, appearance and account security.</p>
      </div>
      {message && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-bold">Shop Profile</h3>
          <form onSubmit={saveProfile} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label><span className={labelClass}>Shop Name *</span>
              <input className={inputClass} value={profile.shopName} onChange={(e) => setProfile({ ...profile, shopName: e.target.value })} />
            </label>
            <label><span className={labelClass}>Owner Name</span>
              <input className={inputClass} value={profile.ownerName} onChange={(e) => setProfile({ ...profile, ownerName: e.target.value })} />
            </label>
            <label><span className={labelClass}>Phone</span>
              <input className={inputClass} value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
            </label>
            <label><span className={labelClass}>Financial Year Start</span>
              <input type="date" className={inputClass} value={profile.financialYearStart} onChange={(e) => setProfile({ ...profile, financialYearStart: e.target.value })} />
            </label>
            <label className="sm:col-span-2"><span className={labelClass}>Address</span>
              <textarea rows={3} className={inputClass} value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
            </label>
            <p className="text-sm text-slate-500 sm:col-span-2">Currency PKR · Time zone Asia/Karachi · Storage {state.storage === 'sqlite' ? 'Local SQLite in Windows AppData' : 'Browser preview'}</p>
            <div className="flex justify-end sm:col-span-2">
              <button disabled={busy !== ''} className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                <Save size={16} />{busy === 'profile' ? 'Saving…' : 'Save Settings'}
              </button>
            </div>
          </form>
        </Card>

        <div className="grid content-start gap-5">
          <Card className="p-5">
            <h3 className="font-bold">Appearance</h3>
            <p className="mt-1 text-sm text-slate-500">Theme is saved in your local database.</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button onClick={() => onTheme('light')} className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-semibold ${state.theme === 'light' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950' : 'border-slate-200 dark:border-slate-800'}`}><Sun size={17} />Light</button>
              <button onClick={() => onTheme('dark')} className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-semibold ${state.theme === 'dark' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950' : 'border-slate-200 dark:border-slate-800'}`}><Moon size={17} />Dark</button>
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="font-bold">Change My Password</h3>
            <p className="mt-1 text-sm text-slate-500">Signed in as {state.user?.displayName} (@{state.user?.username}).</p>
            <form onSubmit={changePassword} className="mt-5 grid gap-4">
              <label><span className={labelClass}>Current Password</span>
                <input type="password" className={inputClass} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              </label>
              <label><span className={labelClass}>New Password</span>
                <input type="password" className={inputClass} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Minimum 8 characters" />
              </label>
              <div className="flex justify-end">
                <button disabled={busy !== ''} className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  <KeyRound size={16} />{busy === 'password' ? 'Saving…' : 'Change Password'}
                </button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
