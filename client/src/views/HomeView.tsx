import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, EyeOff, Pin, Plus, Search, Settings2, Upload } from 'lucide-react';
import { useApp, VIEW_META } from '../context/AppContext';
import { storage } from '../services/storage';
import { PresetMode, filterPresetPool, isCaughtForPreset, toStat } from '../utils/viewPools';
import { isPokemonInRegion } from '../utils/regions';
import { REGIONS } from '../components/FilterPanel';
import { listPercent, sortLists } from '../components/Switcher';
import { Avatar, Progress, ViewBadge, fmt } from '../components/ui';
import { DashboardTabConfig } from '../types';

type Flags = { caught?: boolean; shinyCaught?: boolean; shadowCaught?: boolean };

const Ring: React.FC<{ value: number; color: string; size?: number }> = ({ value, color, size = 132 }) => {
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="flex-none" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
      {v > 0 && <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />}
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="dsp" fontSize={size * 0.22} fontWeight={700} fill="var(--text)">
        {v}%
      </text>
    </svg>
  );
};

/** Start page: progress of the main view, its regions, the views in use and the lists */
export const HomeView: React.FC = () => {
  const {
    accounts, activeAccountId, storageStatus, presetViews, viewStats, collections, pinnedIds, pokemonList, mode,
    dashboardTabs, saveDashboardTabs, selectPreset, selectCollection, setFilters, openAccounts, openSwitcher,
    openStudio, openViewsEditor, isDesktop
  } = useApp();

  const account = accounts.find(a => a.id === activeAccountId);
  const online = storageStatus.isBackendConnected;
  const visible = presetViews.filter(v => v.visible);
  const main: PresetMode = (visible[0] || presetViews[0]).mode;
  const mainStat = viewStats[main];
  const mainMeta = VIEW_META[main];
  const mainLabel = presetViews.find(v => v.mode === main)?.label || main;

  // Region breakdown of the main view. The open view has live flags on pokemonList,
  // the others come from the stored progress summary.
  const [summary, setSummary] = useState<Record<string, Record<string, Flags>>>({});
  useEffect(() => {
    let cancelled = false;
    storage.getProgressSummary(activeAccountId, [main])
      .then(s => { if (!cancelled) setSummary(s || {}); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [activeAccountId, main, mainStat.caught]);

  const regions = useMemo(() => {
    const pool = filterPresetPool(pokemonList, main);
    const progress = summary[main] || {};
    const isCaught = (id: string, live: Flags) => (main === mode ? isCaughtForPreset(live, main) : isCaughtForPreset(progress[id], main));
    return REGIONS.filter(r => r.id !== 'all').map(r => {
      const inRegion = pool.filter(p => isPokemonInRegion(p, r.id));
      const caught = inRegion.filter(p => isCaught(p.id, p)).length;
      return { id: r.id, label: r.label, ...toStat(caught, inRegion.length) };
    }).filter(r => r.total > 0);
  }, [pokemonList, main, mode, summary]);

  const started = visible.filter(v => viewStats[v.mode].caught > 0);
  const notStarted = visible.filter(v => viewStats[v.mode].caught === 0 && v.mode !== main);

  const hideNotStarted = () => {
    const hide = new Set<string>(notStarted.map(v => v.mode));
    const next: DashboardTabConfig[] = dashboardTabs.map(t => (t.type === 'preset' && hide.has(t.id) ? { ...t, visible: false } : t));
    for (const m of hide) {
      if (!next.some(t => t.id === m)) next.push({ id: m, label: m, type: 'preset', visible: false });
    }
    saveDashboardTabs(next);
  };

  const openRegion = (id: number) => {
    selectPreset(main);
    setFilters(f => ({ ...f, generation: id, status: 'uncaught' }));
  };

  const pinned = collections.filter(c => pinnedIds.has(c.id));
  const recent = sortLists(collections.filter(c => !pinnedIds.has(c.id)), 'recent').slice(0, Math.max(0, 6 - pinned.length));
  const lists = [...pinned, ...recent];
  const totalCaughtInLists = collections.reduce((n, c) => n + c.caughtItems, 0);

  return (
    <div className="px-4 lg:px-8 pt-[max(16px,env(safe-area-inset-top))] lg:pt-7 pb-8 max-w-[1100px]">
      <header className="flex items-center gap-3 mb-5">
        <div className="flex-1 min-w-0">
          <div className="cap mb-1">Dashboard</div>
          <h1 className="dsp text-[28px] lg:text-[32px] leading-[36px] font-bold truncate">{account?.name || 'Main'}</h1>
        </div>
        <button type="button" className="btn btn-outline hidden sm:inline-flex" onClick={openSwitcher}>
          <Search className="w-4 h-4" />Find view or list
        </button>
        {!isDesktop && (
          <button type="button" onClick={openAccounts} aria-label="Trainer accounts">
            <Avatar name={account?.name || 'Main'} seed={account?.id} size={40} status={online ? 'online' : 'offline'} />
          </button>
        )}
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] mb-6">
        <section className="panel p-5 flex flex-col" style={{ '--vc': mainMeta.color } as React.CSSProperties}>
          <div className="flex items-center gap-2 mb-4">
            <ViewBadge color={mainMeta.color} icon={mainMeta.icon} />
            <h2 className="font-semibold text-[16px] flex-1">{mainLabel}</h2>
          </div>
          <div className="flex items-center gap-5 flex-1">
            <Ring value={mainStat.percentage} color={mainMeta.color} />
            <dl className="grid gap-2 text-[14px]">
              <div><dt className="text-ink-2">Caught</dt><dd className="dsp tnum text-[22px] font-bold">{fmt(mainStat.caught)}</dd></div>
              <div><dt className="text-ink-2">Missing</dt><dd className="dsp tnum text-[22px] font-bold">{fmt(mainStat.total - mainStat.caught)}</dd></div>
            </dl>
          </div>
          <div className="flex gap-2 mt-5">
            <button type="button" className="btn btn-primary flex-1" onClick={() => selectPreset(main)}>
              Open {mainLabel}<ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => { selectPreset(main); setFilters(f => ({ ...f, status: 'uncaught' })); }}
            >
              Show missing
            </button>
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="font-semibold text-[16px] mb-3">{mainLabel} by region</h2>
          <div className="grid sm:grid-cols-2 gap-x-6">
            {regions.map(r => (
              <button
                key={r.id}
                type="button"
                className="flex items-center gap-3 h-10 text-left rounded-[8px] hover:bg-surface-2 px-2 -mx-2"
                onClick={() => openRegion(r.id as number)}
                title={`Show missing in ${r.label}`}
              >
                <span className="w-[64px] text-[14px] font-medium truncate">{r.label}</span>
                <Progress value={r.percentage} color={mainMeta.color} thin className="flex-1" />
                <span className="tnum text-[12px] text-ink-2 w-[64px] text-right">{r.caught}/{r.total}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <section className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <h2 className="cap">Views in use</h2>
          <button type="button" className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2 hover:text-ink h-8" onClick={openViewsEditor}>
            <Settings2 className="w-4 h-4" />Manage views
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {(started.length ? started : visible.slice(0, 1)).map(v => {
            const st = viewStats[v.mode];
            const meta = VIEW_META[v.mode];
            return (
              <button key={v.mode} type="button" onClick={() => selectPreset(v.mode)} className="vcard" style={{ '--vc': meta.color } as React.CSSProperties}>
                <span className="flex items-center gap-2 mb-2">
                  <ViewBadge color={meta.color} icon={meta.icon} />
                  <span className="flex-1 min-w-0 font-semibold text-[15px] truncate">{v.label}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Progress value={st.percentage} color={meta.color} thin className="flex-1" />
                  <span className="tnum text-[12px] font-semibold">{st.percentage}%</span>
                </span>
                <span className="block tnum text-[12px] text-ink-2 mt-1">{fmt(st.caught)} / {fmt(st.total)}</span>
              </button>
            );
          })}
        </div>
        {notStarted.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mt-3 text-[13px] text-ink-2">
            <span>Not started:</span>
            {notStarted.map(v => (
              <button key={v.mode} type="button" className="tag hover:text-ink" onClick={() => selectPreset(v.mode)}>{v.label}</button>
            ))}
            <button type="button" className="flex items-center gap-1 font-medium hover:text-ink ml-1" onClick={hideNotStarted}>
              <EyeOff className="w-3.5 h-3.5" />Hide these
            </button>
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="cap">Lists{collections.length > 0 ? ` · ${collections.length} · ${fmt(totalCaughtInLists)} caught` : ''}</h2>
          <div className="flex items-center gap-3">
            <button type="button" className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2 hover:text-ink h-8" onClick={() => openStudio('import')}>
              <Upload className="w-4 h-4" />Import
            </button>
            <button type="button" className="flex items-center gap-1.5 text-[13px] font-medium text-accent-ink h-8" onClick={() => openStudio('new')}>
              <Plus className="w-4 h-4" />New list
            </button>
          </div>
        </div>
        {lists.length === 0 ? (
          <p className="panel p-5 text-[14px] text-ink-2">No lists yet. A list groups Pokémon for one goal, for example a shiny living dex for one region.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {lists.map(c => (
              <button key={c.id} type="button" className="panel p-3.5 text-left hover:bg-surface-2" onClick={() => selectCollection(c.id)}>
                <span className="flex items-center gap-2 mb-2">
                  <span className="sq" style={{ background: c.color }} />
                  <span className="flex-1 min-w-0 font-semibold text-[15px] truncate">{c.name}</span>
                  {pinnedIds.has(c.id) && <Pin className="w-3.5 h-3.5 text-ink-2 fill-current" aria-label="Pinned" />}
                </span>
                <span className="flex items-center gap-2">
                  <Progress value={listPercent(c)} color={c.color} thin className="flex-1" />
                  <span className="tnum text-[12px] text-ink-2">{c.caughtItems}/{c.totalItems}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
