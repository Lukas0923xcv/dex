import React, { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { UserAccount } from '../types';
import { useApp } from '../context/AppContext';
import { storage } from '../services/storage';
import { filterPresetPool, isCaughtForPreset } from '../utils/viewPools';
import { Avatar, Sheet, fmt } from './ui';

export interface AccountStats { caught: number; shiny: number }

/** Caught / shiny counts for every account (Standard and Shiny Dex) */
export function useAccountStats(accounts: UserAccount[], enabled: boolean): Record<string, AccountStats> {
  const { pokemonList, viewStats } = useApp();
  const [stats, setStats] = useState<Record<string, AccountStats>>({});
  const pools = useMemo(() => ({
    standard: filterPresetPool(pokemonList, 'standard'),
    shiny: filterPresetPool(pokemonList, 'shiny'),
  }), [pokemonList]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    Promise.all(accounts.map(async a => {
      const s = await storage.getProgressSummary(a.id, ['standard', 'shiny']).catch(() => ({} as Record<string, Record<string, any>>));
      const st = s.standard || {};
      const sh = s.shiny || {};
      return [a.id, {
        caught: pools.standard.filter(p => isCaughtForPreset(st[p.id], 'standard')).length,
        shiny: pools.shiny.filter(p => isCaughtForPreset(sh[p.id], 'shiny')).length,
      }] as const;
    })).then(entries => { if (!cancelled) setStats(Object.fromEntries(entries)); });
    return () => { cancelled = true; };
    // viewStats changes whenever progress is re-read
  }, [accounts, enabled, pools, viewStats]);

  return stats;
}

/** One account row with inline rename; used by the sheet and the desktop Settings page */
export const AccountRow: React.FC<{
  account: UserAccount;
  active: boolean;
  stats?: AccountStats;
  extra?: string;
  onSwitch: () => void;
  showSwitchButton?: boolean;
  canDelete: boolean;
}> = ({ account, active, stats, extra, onSwitch, showSwitchButton, canDelete }) => {
  const { renameAccount, deleteAccount, showToast, bumpStats } = useApp();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(account.name);
  useEffect(() => setName(account.name), [account.name]);

  const save = async () => {
    const n = name.trim();
    if (n && n !== account.name) await renameAccount(account.id, n);
    setEditing(false);
  };
  const remove = async () => {
    if (!window.confirm(`Delete trainer account "${account.name}"? Its progress and lists are removed. This cannot be undone.`)) return;
    await deleteAccount(account.id);
    bumpStats();
    showToast({ message: `${account.name} deleted` });
  };

  const sub = stats ? `${fmt(stats.caught)} caught · ${fmt(stats.shiny)} shiny${extra ? ` · ${extra}` : ''}` : (extra || '');

  if (editing) {
    return (
      <form className="flex items-center gap-2 min-h-[64px] px-3" onSubmit={e => { e.preventDefault(); save(); }}>
        <Avatar name={name || account.name} seed={account.id} size={40} />
        <input className="inp flex-1 !h-11" value={name} onChange={e => setName(e.target.value)} autoFocus aria-label="Account name" maxLength={40} />
        <button type="submit" className="iconbtn" aria-label="Save name"><Check className="w-5 h-5" /></button>
        <button type="button" className="iconbtn" aria-label="Cancel" onClick={() => { setName(account.name); setEditing(false); }}><X className="w-5 h-5" /></button>
      </form>
    );
  }

  return (
    <div className={`flex items-center gap-3 min-h-[64px] px-3 rounded-[12px] ${active ? 'bg-accent-soft' : ''}`}>
      <button type="button" className="flex-1 min-w-0 flex items-center gap-3 text-left py-2" onClick={onSwitch} aria-current={active ? 'true' : undefined}>
        <Avatar name={account.name} seed={account.id} size={40} />
        <span className="min-w-0">
          <span className="block font-semibold text-[15px] truncate">{account.name}</span>
          {sub && <span className="block text-[13px] text-ink-2 tnum truncate">{sub}</span>}
        </span>
      </button>
      {active
        ? (showSwitchButton ? <span className="text-[12px] font-semibold text-accent-ink px-2">Active</span> : <Check className="w-5 h-5 text-accent-ink" />)
        : (showSwitchButton && <button type="button" className="btn btn-secondary btn-sm" onClick={onSwitch}>Switch</button>)}
      <button type="button" className="iconbtn" onClick={() => setEditing(true)} aria-label={`Rename ${account.name}`}><Pencil className="w-[18px] h-[18px]" /></button>
      {canDelete && (
        <button type="button" className="iconbtn !text-danger" onClick={remove} aria-label={`Delete ${account.name}`}><Trash2 className="w-[18px] h-[18px]" /></button>
      )}
    </div>
  );
};

/** Add-account row: dashed avatar that turns into a name field */
export const AddAccountRow: React.FC<{ onAdded?: () => void }> = ({ onAdded }) => {
  const { createAccount, showToast, bumpStats } = useApp();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const submit = async () => {
    const n = name.trim();
    if (!n) return;
    await createAccount(n);
    bumpStats();
    setName('');
    setAdding(false);
    showToast({ message: `Switched to ${n}` });
    onAdded?.();
  };
  if (adding) {
    return (
      <form className="flex items-center gap-2 min-h-[64px] px-3" onSubmit={e => { e.preventDefault(); submit(); }}>
        <Avatar name={name || '+'} size={40} />
        <input className="inp flex-1 !h-11" value={name} onChange={e => setName(e.target.value)} autoFocus placeholder="Trainer name" aria-label="New account name" maxLength={40} />
        <button type="submit" className="btn btn-primary btn-sm" disabled={!name.trim()}>Add</button>
        <button type="button" className="iconbtn" aria-label="Cancel" onClick={() => setAdding(false)}><X className="w-5 h-5" /></button>
      </form>
    );
  }
  return (
    <button type="button" className="w-full flex items-center gap-3 min-h-[64px] px-3 text-left rounded-[12px] hover:bg-surface-2" onClick={() => setAdding(true)}>
      <span className="w-10 h-10 rounded-full border-2 border-dashed border-line-strong grid place-items-center"><Plus className="w-5 h-5" /></span>
      <span className="font-medium text-[15px]">Add trainer account</span>
    </button>
  );
};

/** Trainer account switcher (avatar in the phone header, account button in the sidebar) */
export const AccountSheet: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { accounts, activeAccountId, switchAccount, showToast } = useApp();
  const stats = useAccountStats(accounts, open);

  const pick = async (id: string) => {
    if (id !== activeAccountId) {
      await switchAccount(id);
      showToast({ message: `Switched to ${accounts.find(a => a.id === id)?.name || 'account'}` });
    }
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Trainer accounts" size="sm">
      <div className="-mx-3 space-y-1">
        {accounts.map(a => (
          <AccountRow
            key={a.id}
            account={a}
            active={a.id === activeAccountId}
            stats={stats[a.id]}
            onSwitch={() => pick(a.id)}
            canDelete={accounts.length > 1}
          />
        ))}
        <AddAccountRow onAdded={onClose} />
      </div>
      <p className="text-[13px] text-ink-2 mt-3">Rename or delete with the icons. Each account keeps its own progress and lists.</p>
    </Sheet>
  );
};
