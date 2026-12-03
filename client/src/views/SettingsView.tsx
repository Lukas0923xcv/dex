import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronRight, Download, KeyRound, Monitor, Moon, RefreshCw, RotateCcw, Server, Smartphone, Sun, Upload
} from 'lucide-react';
import { PRESET_LABELS, useApp } from '../context/AppContext';
import { storage } from '../services/storage';
import { PRESET_MODES } from '../utils/viewPools';
import { ThemePreference } from '../types';
import { AccountRow, AddAccountRow, useAccountStats } from '../components/AccountSheet';
import { Avatar, Segmented, Sheet, downloadJson, slug, today } from '../components/ui';

type TestState = { state: 'idle' | 'testing' | 'ok' | 'fail'; message?: string };

/** Reach a server's health check, then make sure the API key is accepted (an empty batch changes nothing) */
export async function testConnection(rawUrl: string, key: string): Promise<TestState> {
  const base = (rawUrl.trim() || window.location.origin).replace(/\/+$/, '');
  const headers: Record<string, string> = key.trim() ? { Authorization: `Bearer ${key.trim()}` } : {};
  const timed = async (url: string, init: RequestInit = {}) => {
    const ctrl = new AbortController();
    const t = window.setTimeout(() => ctrl.abort(), 6000);
    try { return await fetch(url, { ...init, signal: ctrl.signal }); } finally { window.clearTimeout(t); }
  };
  try {
    const health = await timed(`${base}/api/health`);
    const data = health.ok ? await health.json().catch(() => null) : null;
    if (!data || data.status !== 'ok') return { state: 'fail', message: 'This address is not a GO Dex Tracker server.' };
    const auth = await timed(`${base}/api/progress/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ pokemonIds: [] }),
    });
    if (auth.status === 401 || auth.status === 403) return { state: 'fail', message: 'Server reached, but the API key was not accepted.' };
    return { state: 'ok', message: `Connected · ${data.pokemonCount ?? '?'} Pokémon on the server` };
  } catch {
    return { state: 'fail', message: 'Could not reach the server.' };
  }
}

export const TestResult: React.FC<{ test: TestState }> = ({ test }) => {
  if (test.state === 'idle') return null;
  if (test.state === 'testing') return <p className="text-[13px] text-ink-2">Testing…</p>;
  return (
    <p className={`flex items-center gap-2 text-[13px] font-medium ${test.state === 'ok' ? 'text-accent-ink' : 'text-danger'}`} role="status">
      <span className={`dot ${test.state === 'ok' ? 'bg-accent' : 'bg-danger'}`} />{test.message}
    </p>
  );
};

/* ------------------------------------------------------------------ Connection */

const Connection: React.FC<{ desktop: boolean }> = ({ desktop }) => {
  const { storageStatus } = useApp();
  const connected = storageStatus.isBackendConnected;
  const savedUrl = storage.getCustomBackendUrl() || (connected ? storageStatus.backendUrl : '');
  const savedKey = storage.getApiKey();
  const savedMode: 'device' | 'server' = storage.isForceLocal() ? 'device' : (connected || storage.getCustomBackendUrl() ? 'server' : 'device');

  const [connMode, setConnMode] = useState(savedMode);
  const [url, setUrl] = useState(savedUrl);
  const [key, setKey] = useState(savedKey);
  const [showKey, setShowKey] = useState(false);
  const [test, setTest] = useState<TestState>({ state: 'idle' });

  const dirty = connMode !== savedMode || (connMode === 'server' && (url.trim() !== savedUrl || key.trim() !== savedKey));

  const apply = () => {
    if (connMode === 'device') {
      storage.setForceLocal(true);
    } else {
      storage.setForceLocal(false);
      storage.setCustomBackendUrl(url.trim().replace(/\/+$/, ''));
      storage.setApiKey(key);
    }
    window.location.reload();
  };
  const runTest = async () => {
    setTest({ state: 'testing' });
    setTest(await testConnection(url, key));
  };

  const status = connected
    ? <><span className="dot bg-accent" /><b className="font-semibold">Online · server</b></>
    : savedMode === 'server'
      ? <><span className="dot bg-danger" /><b className="font-semibold">Server unreachable · using this device</b></>
      : <><span className="dot bg-ink-3" /><b className="font-semibold">This device only</b></>;

  return (
    <div className="space-y-3">
      <Segmented
        className={desktop ? 'w-[360px]' : 'w-full'}
        options={[
          { value: 'device', label: <span className="flex items-center gap-1.5"><Smartphone className="w-4 h-4" />This device</span> },
          { value: 'server', label: <span className="flex items-center gap-1.5"><Server className="w-4 h-4" />Server</span> },
        ]}
        value={connMode}
        onChange={v => { setConnMode(v); setTest({ state: 'idle' }); }}
        ariaLabel="Where to keep data"
      />
      <p className="flex items-center gap-2 text-[14px]">{status}</p>
      {connMode === 'device' ? (
        <p className="text-[13px] text-ink-2">Progress and lists stay in this browser. Export a backup now and then.</p>
      ) : (
        <>
          <div>
            <label className="lbl" htmlFor="srv-url">Server URL</label>
            <label className="field">
              <Server className="w-5 h-5" />
              <input id="srv-url" type="url" inputMode="url" value={url} onChange={e => setUrl(e.target.value)} placeholder={window.location.origin} autoComplete="off" />
            </label>
          </div>
          <div>
            <label className="lbl" htmlFor="srv-key">API key <span className="font-normal text-ink-2">if your server needs one</span></label>
            <label className="field">
              <KeyRound className="w-5 h-5" />
              <input id="srv-key" type={showKey ? 'text' : 'password'} value={key} onChange={e => setKey(e.target.value)} autoComplete="off" spellCheck={false} />
              <button type="button" className="text-[13px] font-medium text-ink-2 px-1" onClick={() => setShowKey(s => !s)}>{showKey ? 'Hide' : 'Show'}</button>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`btn btn-secondary ${desktop ? '' : 'flex-1'}`} onClick={runTest} disabled={test.state === 'testing'}>
              <RefreshCw className={`w-4 h-4 ${test.state === 'testing' ? 'animate-spin' : ''}`} />Test connection
            </button>
          </div>
          <TestResult test={test} />
        </>
      )}
      {dirty && (
        <div className="flex items-center gap-3 rounded-[12px] bg-surface-2 p-3">
          <span className="flex-1 text-[13px] text-ink-2">The app reloads to use the new connection.</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={apply}>Save &amp; reload</button>
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ Data sheets */

const ExportSheet: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { collections, exportBackup, showToast } = useApp();
  const [scope, setScope] = useState<'full' | 'one'>('full');
  const [target, setTarget] = useState<string>('preset:standard');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    try {
      setBusy(true);
      if (scope === 'full') {
        downloadJson(await exportBackup(), `pogo-dex-backup-${today()}.json`);
      } else {
        const data = await exportBackup(target);
        const name = target.startsWith('preset:')
          ? `pogo-preset-${target.slice(7)}-${today()}.json`
          : `pogo-collection-${slug(collections.find(c => c.id === target)?.name || 'list')}-${today()}.json`;
        downloadJson(data, name);
      }
      showToast({ message: 'Backup downloaded' });
      onClose();
    } catch (err: any) {
      showToast({ message: `Export failed: ${err?.message || err}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Export backup"
      size="sm"
      footer={<>
        <button type="button" className="btn btn-secondary flex-1 lg:flex-none" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary flex-1 lg:flex-none" onClick={run} disabled={busy}>{busy ? <span className="spin" /> : <Download className="w-4 h-4" />}Download</button>
      </>}
    >
      <div className="space-y-2">
        <button type="button" className="radio w-full text-left" aria-pressed={scope === 'full'} onClick={() => setScope('full')}>
          <span className="block font-semibold">Everything</span>
          <span className="block text-[13px] text-ink-2">Every account, list and all progress.</span>
        </button>
        <button type="button" className="radio w-full text-left" aria-pressed={scope === 'one'} onClick={() => setScope('one')}>
          <span className="block font-semibold">One view or list</span>
          <span className="block text-[13px] text-ink-2">Share a single list or a dex view with its progress.</span>
        </button>
        {scope === 'one' && (
          <select className="inp" value={target} onChange={e => setTarget(e.target.value)} aria-label="View or list to export">
            <optgroup label="Dex views">
              {PRESET_MODES.map(m => <option key={m} value={`preset:${m}`}>{PRESET_LABELS[m]}</option>)}
            </optgroup>
            {collections.length > 0 && (
              <optgroup label="Lists">
                {collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </optgroup>
            )}
          </select>
        )}
      </div>
    </Sheet>
  );
};

interface PendingImport {
  backup: any;
  isSingle: boolean;
  lists: Array<{ id: string; name: string }>;
  mode: 'all' | 'one';
  listId: string;
}

const ImportConfirmSheet: React.FC<{ pending: PendingImport | null; onClose: () => void; onChange: (p: PendingImport) => void }> = ({ pending, onClose, onChange }) => {
  const { importBackup, showToast, bumpStats } = useApp();
  const [busy, setBusy] = useState(false);
  if (!pending) return null;
  const date = pending.backup.exportedAt ? new Date(pending.backup.exportedAt).toLocaleString() : null;

  const run = async () => {
    try {
      setBusy(true);
      const res = await importBackup(pending.backup, pending.mode === 'one' && !pending.isSingle ? pending.listId : undefined);
      bumpStats();
      showToast({ message: res?.mode === 'collection' || pending.isSingle || pending.mode === 'one' ? `Imported ${res?.collectionName || 'list'}` : 'Backup restored' });
      onClose();
    } catch (err: any) {
      showToast({ message: `Import failed: ${err?.message || err}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={pending.isSingle ? 'Import list' : 'Restore backup'}
      size="sm"
      footer={<>
        <button type="button" className="btn btn-secondary flex-1 lg:flex-none" onClick={onClose}>Cancel</button>
        <button type="button" className={`btn flex-1 lg:flex-none ${pending.isSingle || pending.mode === 'one' ? 'btn-primary' : 'btn-danger'}`} onClick={run} disabled={busy}>
          {busy && <span className="spin" />}{pending.isSingle || pending.mode === 'one' ? 'Import' : 'Restore'}
        </button>
      </>}
    >
      {date && <p className="text-[13px] text-ink-2 mb-3">Exported {date}</p>}
      {pending.isSingle ? (
        <p className="text-[14px]">Adds <b>{pending.lists[0]?.name || 'this list'}</b> with its progress. Your other lists stay as they are.</p>
      ) : (
        <div className="space-y-2">
          <button type="button" className="radio w-full text-left" aria-pressed={pending.mode === 'all'} onClick={() => onChange({ ...pending, mode: 'all' })}>
            <span className="block font-semibold">Restore everything</span>
            <span className="block text-[13px] text-ink-2">Replaces progress and lists with the backup.</span>
          </button>
          {pending.lists.length > 0 && (
            <button type="button" className="radio w-full text-left" aria-pressed={pending.mode === 'one'} onClick={() => onChange({ ...pending, mode: 'one' })}>
              <span className="block font-semibold">Only one list</span>
              <span className="block text-[13px] text-ink-2">Take a single list out of the backup.</span>
            </button>
          )}
          {pending.mode === 'one' && (
            <select className="inp" value={pending.listId} onChange={e => onChange({ ...pending, listId: e.target.value })} aria-label="List to import">
              {pending.lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          )}
        </div>
      )}
    </Sheet>
  );
};

const ResetSheet: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { currentTitle, accounts, activeAccountId, collections, resetScopeProgress, resetAllProgress, deleteAllCollections, showToast, bumpStats } = useApp();
  const account = accounts.find(a => a.id === activeAccountId)?.name || 'this account';
  const act = async (question: string, fn: () => Promise<unknown>, done: string) => {
    if (!window.confirm(`${question} This cannot be undone.`)) return;
    await fn();
    bumpStats();
    showToast({ message: done });
    onClose();
  };
  const row = (title: string, body: string, onClick: () => void, disabled = false) => (
    <button type="button" disabled={disabled} className="w-full flex items-center gap-3 min-h-[60px] text-left border-b border-line last:border-0 disabled:opacity-50" onClick={onClick}>
      <span className="flex-1">
        <span className="block font-semibold text-danger">{title}</span>
        <span className="block text-[13px] text-ink-2">{body}</span>
      </span>
      <ChevronRight className="w-5 h-5 text-ink-3" />
    </button>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Reset progress" size="sm">
      {row(`Reset ${currentTitle}`, `Unmark everything in this view for ${account}.`, () => act(`Reset all progress in ${currentTitle}?`, resetScopeProgress, `${currentTitle} reset`))}
      {row('Reset all progress', `Every view and list of ${account}. Lists themselves stay.`, () => act(`Reset every view and list for ${account}?`, resetAllProgress, 'All progress reset'))}
      {row('Delete all lists', `${collections.length} list${collections.length === 1 ? '' : 's'}. Dex views stay.`, () => act(`Delete all ${collections.length} lists?`, deleteAllCollections, 'All lists deleted'), collections.length === 0)}
    </Sheet>
  );
};

/* ------------------------------------------------------------------ Page */

export const SettingsView: React.FC = () => {
  const {
    isDesktop, accounts, activeAccountId, collections, switchAccount, openAccounts, openInstall, themePreference,
    setThemePreference, cardSize, setCardSize, showToast
  } = useApp();
  const [exportOpen, setExportOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [pending, setPending] = useState<PendingImport | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stats = useAccountStats(accounts, isDesktop);
  const activeAccount = useMemo(() => accounts.find(a => a.id === activeAccountId), [accounts, activeAccountId]);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      if (!json?.app || !json?.data) throw new Error('This is not a GO Dex Tracker backup. Dex lists are imported in the Studio.');
      const isSingle = json.type === 'collection' || Boolean(json.data.collection);
      const lists: Array<{ id: string; name: string }> = [];
      if (json.data.collection) lists.push({ id: json.data.collection.id, name: json.data.collection.name });
      if (Array.isArray(json.data.collections)) {
        for (const c of json.data.collections) if (!lists.some(l => l.id === c.id)) lists.push({ id: c.id, name: c.name });
      }
      setPending({ backup: json, isSingle, lists, mode: 'all', listId: lists[0]?.id || '' });
    } catch (err: any) {
      showToast({ message: err instanceof SyntaxError ? 'That file is not valid JSON.' : (err?.message || String(err)) });
    }
  };

  const themeOptions: Array<{ value: ThemePreference; label: React.ReactNode }> = [
    { value: 'light', label: <span className="flex items-center gap-1.5"><Sun className="w-4 h-4" />Light</span> },
    { value: 'dark', label: <span className="flex items-center gap-1.5"><Moon className="w-4 h-4" />Dark</span> },
    { value: 'auto', label: <span className="flex items-center gap-1.5"><Monitor className="w-4 h-4" />Auto</span> },
  ];
  const sizeOptions = [{ value: 'compact' as const, label: 'Compact' }, { value: 'large' as const, label: 'Large' }];

  const overlays = (
    <>
      <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={onFile} />
      <ExportSheet open={exportOpen} onClose={() => setExportOpen(false)} />
      <ImportConfirmSheet pending={pending} onClose={() => setPending(null)} onChange={setPending} />
      <ResetSheet open={resetOpen} onClose={() => setResetOpen(false)} />
    </>
  );

  if (isDesktop) {
    const section = (title: string, body: string, content: React.ReactNode) => (
      <section className="grid grid-cols-[220px_1fr] gap-8 py-6 border-t border-line">
        <div>
          <h2 className="font-semibold text-[16px]">{title}</h2>
          <p className="text-[13px] text-ink-2 mt-1">{body}</p>
        </div>
        <div className="min-w-0">{content}</div>
      </section>
    );
    return (
      <div className="px-10 pt-8 pb-12 max-w-[980px]">
        <h1 className="dsp text-[32px] leading-[40px] font-bold mb-6">Settings</h1>
        {section('Trainer accounts', 'Each account has its own progress and lists.', (
          <div className="panel p-2 space-y-1">
            {accounts.map(a => (
              <AccountRow
                key={a.id}
                account={a}
                active={a.id === activeAccountId}
                stats={stats[a.id]}
                extra={a.id === activeAccountId ? `${collections.length} list${collections.length === 1 ? '' : 's'}` : undefined}
                onSwitch={() => switchAccount(a.id)}
                showSwitchButton
                canDelete={accounts.length > 1}
              />
            ))}
            <AddAccountRow />
          </div>
        ))}
        {section('Connection', 'Keep data in this browser, or sync with your own server.', <Connection desktop />)}
        {section('Appearance', 'Theme and card size.', (
          <div className="flex flex-wrap gap-3">
            <Segmented<ThemePreference> options={themeOptions} value={themePreference} onChange={setThemePreference} ariaLabel="Theme" />
            <Segmented options={sizeOptions} value={cardSize} onChange={setCardSize} ariaLabel="Card size" />
          </div>
        ))}
        {section('Data', 'Backups include every account and list.', (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline" onClick={() => setExportOpen(true)}><Download className="w-4 h-4" />Export backup</button>
            <button type="button" className="btn btn-outline" onClick={() => fileRef.current?.click()}><Upload className="w-4 h-4" />Import backup</button>
            <button type="button" className="btn btn-outline" onClick={openInstall}><Smartphone className="w-4 h-4" />Install as app</button>
            <button type="button" className="btn btn-danger ml-auto" onClick={() => setResetOpen(true)}><RotateCcw className="w-4 h-4" />Reset progress…</button>
          </div>
        ))}
        {overlays}
      </div>
    );
  }

  const dataRow = (icon: React.ReactNode, label: string, onClick: () => void, danger = false) => (
    <button type="button" className={`w-full flex items-center gap-3 h-[52px] px-4 text-left border-b border-line last:border-0 ${danger ? 'text-danger font-semibold' : ''}`} onClick={onClick}>
      {icon}<span className="flex-1 text-[15px]">{label}</span>{!danger && <ChevronRight className="w-5 h-5 text-ink-3" />}
    </button>
  );

  return (
    <div className="px-4 pt-[max(16px,env(safe-area-inset-top))] pb-6 space-y-5">
      <h1 className="dsp text-[28px] leading-[36px] font-bold">Settings</h1>

      <button type="button" className="panel w-full flex items-center gap-3 p-4 text-left" onClick={openAccounts}>
        <Avatar name={activeAccount?.name || '?'} seed={activeAccountId} size={48} />
        <span className="flex-1 min-w-0">
          <span className="block font-semibold text-[16px] truncate">{activeAccount?.name || 'Trainer'}</span>
          <span className="block text-[13px] text-ink-2">{accounts.length} trainer account{accounts.length === 1 ? '' : 's'}</span>
        </span>
        <span className="text-[14px] font-semibold">Switch</span>
        <ChevronRight className="w-5 h-5 text-ink-2" />
      </button>

      <section>
        <h2 className="cap mb-2 px-1">Connection</h2>
        <div className="panel p-4"><Connection desktop={false} /></div>
      </section>

      <section>
        <h2 className="cap mb-2 px-1">Appearance</h2>
        <div className="panel p-3 space-y-2">
          <Segmented<ThemePreference> className="w-full" options={themeOptions} value={themePreference} onChange={setThemePreference} ariaLabel="Theme" />
          <Segmented className="w-full" options={sizeOptions} value={cardSize} onChange={setCardSize} ariaLabel="Card size" />
        </div>
      </section>

      <section>
        <h2 className="cap mb-2 px-1">Data</h2>
        <div className="panel overflow-hidden">
          {dataRow(<Download className="w-5 h-5" />, 'Export backup', () => setExportOpen(true))}
          {dataRow(<Upload className="w-5 h-5" />, 'Import backup', () => fileRef.current?.click())}
          {dataRow(<Smartphone className="w-5 h-5" />, 'Install as app', openInstall)}
          {dataRow(<RotateCcw className="w-5 h-5" />, 'Reset progress…', () => setResetOpen(true), true)}
        </div>
      </section>
      {overlays}
    </div>
  );
};
