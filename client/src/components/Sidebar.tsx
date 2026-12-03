import React from 'react';
import { ChevronsUpDown, List, Plus, SquarePlus, Settings } from 'lucide-react';
import { VIEW_META, useApp } from '../context/AppContext';
import { Avatar, ViewBadge } from './ui';
import { LogoMark } from './Logo';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const MOD_KEY = isMac ? '⌘' : 'Ctrl';

export const Sidebar: React.FC = () => {
  const {
    accounts, activeAccountId, storageStatus, presetViews, viewStats, mode, page, collections, pinnedIds,
    activeCollection, selectPreset, selectCollection, openSwitcher, openAccounts, openViewsEditor, openStudio, setPage
  } = useApp();

  const account = accounts.find(a => a.id === activeAccountId);
  const online = storageStatus.isBackendConnected;
  const pinned = collections.filter(c => pinnedIds.has(c.id));
  // The open list stays visible in the sidebar even when it is not pinned
  const shown = activeCollection && !pinnedIds.has(activeCollection.id) ? [...pinned, activeCollection] : pinned;
  const onDex = page === 'dex';

  return (
    <aside className="side sticky top-0 h-screen w-[264px] flex-none flex flex-col">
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

      <nav className="flex-1 overflow-y-auto px-3 pb-3" aria-label="Collections">
        <div className="flex items-center justify-between px-2.5 pt-6 pb-2">
          <span className="cap">Dex views</span>
          <button type="button" onClick={openViewsEditor} className="text-[12px] font-medium text-ink-2 hover:text-ink">Edit</button>
        </div>
        {presetViews.filter(v => v.visible).map(v => (
          <button
            key={v.mode}
            type="button"
            className="si"
            style={{ '--vc': VIEW_META[v.mode].color } as React.CSSProperties}
            aria-current={onDex && mode === v.mode ? 'page' : undefined}
            onClick={() => selectPreset(v.mode)}
          >
            <ViewBadge color={VIEW_META[v.mode].color} icon={VIEW_META[v.mode].icon} />
            {v.label}
            <span className="r">{viewStats[v.mode].percentage}%</span>
          </button>
        ))}

        <div className="px-2.5 pt-6 pb-2"><span className="cap">{pinned.length > 0 ? 'Pinned lists' : 'Lists'}</span></div>
        {shown.map(c => (
          <button
            key={c.id}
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
        ))}
        <button type="button" className="si" onClick={openSwitcher}>
          <List className="w-4 h-4" />
          All lists
          <span className="r flex items-center gap-2">{collections.length}<span className="kbd">{MOD_KEY === '⌘' ? '⌘K' : 'Ctrl K'}</span></span>
        </button>
        <button type="button" className="si !text-accent-ink font-semibold" onClick={() => openStudio('new')}>
          <Plus className="w-4 h-4" />
          New list
        </button>
      </nav>

      <div className="px-3 pb-4 pt-2 border-t border-line">
        <button type="button" className="si" aria-current={page === 'studio' ? 'page' : undefined} onClick={() => openStudio()}>
          <SquarePlus className="w-4 h-4" />
          Collection Studio
        </button>
        <button type="button" className="si" aria-current={page === 'settings' ? 'page' : undefined} onClick={() => setPage('settings')}>
          <Settings className="w-4 h-4" />
          Settings
        </button>
      </div>
    </aside>
  );
};
