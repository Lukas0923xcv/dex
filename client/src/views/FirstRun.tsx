import React, { useRef, useState } from 'react';
import { Server, Smartphone, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { storage } from '../services/storage';
import { LogoMark } from '../components/Logo';
import { TestResult, testConnection } from './SettingsView';

const ONBOARDED_KEY = 'pogo_onboarded_v1';

/**
 * First visit on this browser? People who already used the app (any saved data) skip the welcome screen.
 * The answer is stored on the very first render ("pending"), before the app saves its own defaults,
 * so a reload halfway through still shows the welcome screen.
 */
export function needsFirstRun(): boolean {
  try {
    const state = localStorage.getItem(ONBOARDED_KEY);
    if (state === 'pending') return true;
    if (state) return false;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('pogo_')) {
        localStorage.setItem(ONBOARDED_KEY, '1');
        return false;
      }
    }
    localStorage.setItem(ONBOARDED_KEY, 'pending');
    return true;
  } catch {
    return false;
  }
}

const markDone = () => { try { localStorage.setItem(ONBOARDED_KEY, '1'); } catch { /* private mode */ } };

export const FirstRun: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { isDesktop, accounts, activeAccountId, renameAccount, importBackup, storageStatus, showToast } = useApp();
  const connected = storageStatus.isBackendConnected;
  const activeName = accounts.find(a => a.id === activeAccountId)?.name || '';
  const [name, setName] = useState(connected ? activeName : '');
  const [choice, setChoice] = useState<'device' | 'server'>(connected ? 'server' : 'device');
  const [url, setUrl] = useState(connected ? storageStatus.backendUrl : '');
  const [key, setKey] = useState(storage.getApiKey());
  const [test, setTest] = useState<{ state: 'idle' | 'testing' | 'ok' | 'fail'; message?: string }>({ state: 'idle' });
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const start = async () => {
    setBusy(true);
    try {
      if (choice === 'server') {
        const u = url.trim().replace(/\/+$/, '');
        const unchanged = connected && (u === '' || u === storageStatus.backendUrl) && key.trim() === storage.getApiKey();
        if (!unchanged) {
          setTest({ state: 'testing' });
          const res = await testConnection(u, key);
          setTest(res);
          if (res.state !== 'ok') return;
          storage.setForceLocal(false);
          storage.setCustomBackendUrl(u);
          storage.setApiKey(key);
          markDone();
          window.location.reload();
          return;
        }
      } else if (connected) {
        storage.setForceLocal(true);
        markDone();
        window.location.reload();
        return;
      }
      const n = name.trim();
      if (n && n !== activeName) await renameAccount(activeAccountId, n);
      markDone();
      onDone();
    } finally {
      setBusy(false);
    }
  };

  const restore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      if (!json?.app || !json?.data) throw new Error('This is not a GO Dex Tracker backup.');
      await importBackup(json);
      markDone();
      showToast({ message: 'Backup restored' });
      onDone();
    } catch (err: any) {
      showToast({ message: err instanceof SyntaxError ? 'That file is not valid JSON.' : (err?.message || String(err)) });
    }
  };

  const option = (value: 'device' | 'server', Icon: typeof Server, title: string, body: string) => (
    <button type="button" className="radio flex-1 flex items-start gap-3 text-left" aria-pressed={choice === value} onClick={() => { setChoice(value); setTest({ state: 'idle' }); }}>
      <Icon className="w-5 h-5 mt-0.5 flex-none" />
      <span>
        <span className="block font-semibold text-[15px]">{title}</span>
        <span className="block text-[13px] text-ink-2">{body}</span>
      </span>
    </button>
  );

  const form = (
    <>
      <div className="mb-5">
        <label className="lbl" htmlFor="fr-name">Trainer name</label>
        <input id="fr-name" className="inp" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Main" maxLength={40} autoComplete="nickname" />
      </div>
      <span className="lbl">Where to keep your data</span>
      <div className={`flex gap-2 ${isDesktop ? '' : 'flex-col'}`}>
        {option('device', Smartphone, isDesktop ? 'This device' : 'This device only', isDesktop ? 'Works offline' : 'Works offline. Export backups any time.')}
        {option('server', Server, isDesktop ? 'My server' : 'My own server', isDesktop ? 'Sync devices' : 'Sync across devices with a URL and API key.')}
      </div>
      {choice === 'server' && (
        <div className="mt-3 space-y-3">
          <div>
            <label className="lbl" htmlFor="fr-url">Server URL</label>
            <input id="fr-url" className="inp" type="url" inputMode="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://dex.example.com" autoComplete="off" />
          </div>
          <div>
            <label className="lbl" htmlFor="fr-key">API key <span className="font-normal text-ink-2">if your server needs one</span></label>
            <input id="fr-key" className="inp" type="password" value={key} onChange={e => setKey(e.target.value)} autoComplete="off" spellCheck={false} />
          </div>
          <TestResult test={test} />
        </div>
      )}
    </>
  );

  const fileInput = <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={restore} />;

  if (isDesktop) {
    return (
      <div className="min-h-screen grid place-items-center p-6">
        <div className="panel shadow-e2 w-full max-w-[560px] p-10">
          <LogoMark size={44} />
          <h1 className="dsp text-[30px] leading-[38px] font-bold mt-6">Welcome to GO Dex Tracker</h1>
          <p className="text-ink-2 text-[15px] mt-2 mb-6">Your checklist for every Pokémon, shiny, shadow and form you catch in Pokémon GO.</p>
          {form}
          <div className="flex items-center mt-6">
            <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}><Upload className="w-4 h-4" />Restore backup</button>
            <button type="button" className="btn btn-primary ml-auto" onClick={start} disabled={busy}>{busy && <span className="spin" />}Start tracking</button>
          </div>
          {fileInput}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col px-6 pt-[max(48px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
      <LogoMark size={48} />
      <h1 className="dsp text-[30px] leading-[36px] font-bold mt-6">Track every Pokémon you have caught.</h1>
      <p className="text-ink-2 text-[15px] mt-2 mb-7">Tap a card to mark it caught. Long-press for details and lists.</p>
      {form}
      <div className="flex-1 min-h-8" />
      <button type="button" className="btn btn-primary w-full !h-12" onClick={start} disabled={busy}>{busy && <span className="spin" />}Start tracking</button>
      <button type="button" className="btn btn-ghost w-full mt-2" onClick={() => fileRef.current?.click()}>Restore a backup</button>
      {fileInput}
    </div>
  );
};
