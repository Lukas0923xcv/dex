import React from 'react';
import { ChevronsUpDown, Home, LayoutGrid, List, Plus, Search, Settings } from 'lucide-react';
import { PRESET_LABELS, VIEW_META, useApp } from '../context/AppContext';
import { PresetMode } from '../utils/viewPools';
import { Avatar, ViewBadge } from './ui';
import { LogoMark } from './Logo';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const MOD_KEY = isMac ? '⌘' : 'Ctrl';

export const Sidebar: React.FC = () => {
  const {
    accounts, activeAccountId, storageStatus, mode, page, collections, pinnedKeys, activeCollection, currentTitle,
    viewStats, selectPreset, selectCollection, openSwitcher, openAccounts, openStudio, openViewsEditor, setPage
  } = useApp();

  const account = accounts.find(a => a.id === activeAccountId);
  const online = storageStatus.isBackendConnected;
  const onDex = page === 'dex';
  const dexColor = mode === 'custom' ? activeCollection?.color : VIEW_META[mode as PresetMode]?.color;

  return (
    <aside className="side sticky top-0 h-screen w-[240px] flex-none flex flex-col">
      <div className="flex items-center gap-2.5 px-5 pt-5 pb-4">
        <LogoMark />
        <span className="dsp text-[17px] font-bold">GO Dex Tracker</span>
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={openAccounts}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[12px] border border-line hover:bg-surface-2 text-left"
          aria-label="Trainer accounts"
        >
          <Avatar name={account?.name || 'Main'} seed={account?.id} size={30} status={online ? 'online' : 'offline'} />
          <span className="flex-1 min-w-0">
            <span className="block text-[14px] font-medium truncate">{account?.name || 'Main'}</span>
            <span className="block text-[12px] text-ink-2 truncate">{online ? 'Server · synced' : 'This device'}</span>
          </span>
          <ChevronsUpDown className="w-4 h-4 text-ink-2" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-3 pt-5" aria-label="Main">
        <button type="button" className="si" aria-current={page === 'home' ? 'page' : undefined} onClick={() => setPage('home')}>
          <Home className="w-4 h-4" />
          Dashboard
        </button>
        <button
          type="button"
          className="si"
          style={{ '--vc': dexColor } as React.CSSProperties}
          aria-current={onDex ? 'page' : undefined}
          onClick={() => setPage('dex')}
          title={currentTitle}
        >
          <LayoutGrid className="w-4 h-4" />
          Dex
          <span className="r truncate max-w-[110px]">{currentTitle}</span>
        </button>
        <button type="button" className="si" aria-current={page === 'lists' ? 'page' : undefined} onClick={() => setPage('lists')}>
          <List className="w-4 h-4" />
          Views &amp; lists
          <span className="r">{collections.length}</span>
        </button>
        <button type="button" className="si" onClick={openSwitcher}>
          <Search className="w-4 h-4" />
          Jump to
          <span className="r"><span className="kbd">{MOD_KEY === '⌘' ? '⌘K' : 'Ctrl K'}</span></span>
        </button>

        <div className="flex items-center justify-between px-2.5 pt-6 pb-2">
          <span className="cap">Pinned</span>
          <button type="button" onClick={openViewsEditor} className="text-[12px] font-medium text-ink-2 hover:text-ink">Edit</button>
        </div>
        {pinnedKeys.map(key => {
          if (key.startsWith('preset:')) {
            const m = key.slice(7) as PresetMode;
            return (
              <button
                key={key}
                type="button"
                className="si"
                style={{ '--vc': VIEW_META[m].color } as React.CSSProperties}
                aria-current={onDex && mode === m ? 'page' : undefined}
                onClick={() => selectPreset(m)}
                title={PRESET_LABELS[m]}
              >
                <ViewBadge color={VIEW_META[m].color} icon={VIEW_META[m].icon} />
                <span className="truncate">{PRESET_LABELS[m]}</span>
                <span className="r">{viewStats[m].percentage}%</span>
              </button>
            );
          }
          const c = collections.find(x => x.id === key.slice(5));
          if (!c) return null;
          return (
            <button
              key={key}
              type="button"
              className="si"
              style={{ '--vc': c.color } as React.CSSProperties}
              aria-current={onDex && mode === 'custom' && activeCollection?.id === c.id ? 'page' : undefined}
              onClick={() => selectCollection(c.id)}
              title={c.name}
            >
              <span className="sq" style={{ background: c.color }} />
              <span className="truncate">{c.name}</span>
              <span className="r">{c.caughtItems}/{c.totalItems}</span>
            </button>
          );
        })}
        {pinnedKeys.length === 0 && <p className="px-2.5 text-[13px] text-ink-2">Pin views or lists to keep them here.</p>}
      </nav>

      <div className="px-3 pb-4 pt-2 border-t border-line">
        <button type="button" className="si !text-accent-ink font-semibold" aria-current={page === 'studio' ? 'page' : undefined} onClick={() => openStudio('new')}>
          <Plus className="w-4 h-4" />
          New list
        </button>
        <button type="button" className="si" aria-current={page === 'settings' ? 'page' : undefined} onClick={() => setPage('settings')}>
          <Settings className="w-4 h-4" />
          Settings
        </button>
      </div>
    </aside>
  );
};
