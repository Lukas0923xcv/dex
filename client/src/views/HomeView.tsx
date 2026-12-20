import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, EyeOff, Pin, Plus, Search, Settings2, Star, Upload } from 'lucide-react';
import { useApp, VIEW_META } from '../context/AppContext';
import { storage } from '../services/storage';
import { PRESET_MODES, PresetMode, filterPresetPool, isCaughtForPreset, toStat } from '../utils/viewPools';
import { isPokemonInRegion } from '../utils/regions';
import { REGIONS } from '../components/FilterPanel';
import { sortLists } from '../components/Switcher';
import { Avatar, Progress, ViewBadge, fmt } from '../components/ui';
import { CustomCollection, DashboardTabConfig } from '../types';

type Flags = { caught?: boolean; shinyCaught?: boolean; shadowCaught?: boolean };

/** Featured cards: "preset:<mode>" or "list:<collectionId>", stored per device */
const FEATURED_KEY = 'pogo_dashboard_featured_v1';
const REGION_VIEW_KEY = 'pogo_dashboard_region_view_v1';

function loadFeatured(): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(FEATURED_KEY) || 'null');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null;
  } catch {
    return null;
  }
}

const Ring: React.FC<{ value: number; color: string; size?: number }> = ({ value, color, size = 112 }) => {
  const stroke = 11;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="flex-none" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
      {v > 0 && (
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="dsp" fontSize={size * 0.22} fontWeight={700} fill="var(--text)">
        {v}%
      </text>
    </svg>
  );
};

/** One entry the dashboard can show: a built-in view or a list, with the same numbers either way */
interface Item {
  key: string;
  label: string;
  color: string;
  icon?: React.FC<{ className?: string }>;
  caught: number;
  total: number;
  percentage: number;
  preset?: PresetMode;
  list?: CustomCollection;
}

const IconBtn: React.FC<{ on: boolean; label: string; onClick: () => void; children: React.ReactNode }> = ({ on, label, onClick, children }) => (
  <button
    type="button"
    className={`w-8 h-8 grid place-items-center rounded-[8px] flex-none hover:bg-surface-3 ${on ? 'text-ink' : 'text-ink-3 hover:text-ink'}`}
    aria-pressed={on}
    aria-label={label}
    title={label}
    onClick={e => { e.stopPropagation(); onClick(); }}
  >
    {children}
  </button>
);

/** Start page: featured progress, region breakdown, views and pinned lists, all lists */
export const HomeView: React.FC = () => {
  const {
    accounts, activeAccountId, storageStatus, presetViews, viewStats, collections, pinnedIds, togglePin, pokemonList, mode,
    dashboardTabs, saveDashboardTabs, selectPreset, selectCollection, setFilters, openAccounts, openSwitcher,
    openStudio, openViewsEditor, isDesktop
  } = useApp();

  const account = accounts.find(a => a.id === activeAccountId);
  const online = storageStatus.isBackendConnected;
  const visible = presetViews.filter(v => v.visible);

  const presetItem = (m: PresetMode): Item => ({
    key: `preset:${m}`,
    label: presetViews.find(v => v.mode === m)?.label || m,
    color: VIEW_META[m].color,
    icon: VIEW_META[m].icon,
    ...viewStats[m],
    preset: m,
  });
  const listItem = (c: CustomCollection): Item => ({
    key: `list:${c.id}`,
    label: c.name,
    color: c.color,
    ...toStat(c.caughtItems, c.totalItems),
    list: c,
  });
  const itemByKey = (key: string): Item | null => {
    if (key.startsWith('preset:')) {
      const m = key.slice(7) as PresetMode;
      return PRESET_MODES.includes(m) ? presetItem(m) : null;
    }
    const c = collections.find(x => `list:${x.id}` === key);
    return c ? listItem(c) : null;
  };

  // ---------- Featured ----------
  const [featuredKeys, setFeaturedKeys] = useState<string[]>(() => loadFeatured() || [`preset:${(visible[0] || presetViews[0]).mode}`]);
  const saveFeatured = (keys: string[]) => {
    localStorage.setItem(FEATURED_KEY, JSON.stringify(keys));
    setFeaturedKeys(keys);
  };
  const isFeatured = (key: string) => featuredKeys.includes(key);
  const toggleFeatured = (key: string) => saveFeatured(isFeatured(key) ? featuredKeys.filter(k => k !== key) : [...featuredKeys, key]);
  const featured = featuredKeys.map(itemByKey).filter((x): x is Item => Boolean(x));

  const open = (it: Item, missing = false) => {
    if (it.preset) selectPreset(it.preset);
    else if (it.list) selectCollection(it.list.id);
    if (missing) setFilters(f => ({ ...f, status: 'uncaught' }));
  };

  // ---------- Region breakdown (built-in views only) ----------
  const [regionView, setRegionViewState] = useState<PresetMode>(() => {
    const saved = localStorage.getItem(REGION_VIEW_KEY) as PresetMode | null;
    return saved && PRESET_MODES.includes(saved) ? saved : (visible[0] || presetViews[0]).mode;
  });
  const setRegionView = (m: PresetMode) => { localStorage.setItem(REGION_VIEW_KEY, m); setRegionViewState(m); };
  const regionMeta = VIEW_META[regionView];

  // The open view has live flags on pokemonList, the others come from the stored progress summary.
  const [summary, setSummary] = useState<Record<string, Record<string, Flags>>>({});
  useEffect(() => {
    let cancelled = false;
    storage.getProgressSummary(activeAccountId, [regionView])
      .then(s => { if (!cancelled) setSummary(s || {}); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [activeAccountId, regionView, viewStats[regionView].caught]);

  const regions = useMemo(() => {
    const pool = filterPresetPool(pokemonList, regionView);
    const progress = summary[regionView] || {};
    const isCaught = (id: string, live: Flags) => (regionView === mode ? isCaughtForPreset(live, regionView) : isCaughtForPreset(progress[id], regionView));
    return REGIONS.filter(r => r.id !== 'all').map(r => {
      const inRegion = pool.filter(p => isPokemonInRegion(p, r.id));
      const caught = inRegion.filter(p => isCaught(p.id, p)).length;
      return { id: r.id as number, label: r.label, ...toStat(caught, inRegion.length) };
    }).filter(r => r.total > 0);
  }, [pokemonList, regionView, mode, summary]);

  const openRegion = (id: number) => {
    selectPreset(regionView);
    setFilters(f => ({ ...f, generation: id, status: 'uncaught' }));
  };

  // ---------- Views & pinned lists ----------
  const started = visible.filter(v => viewStats[v.mode].caught > 0);
  const notStarted = visible.filter(v => viewStats[v.mode].caught === 0);
  const shownViews = started.length ? started : visible.slice(0, 1);
  const pinned = collections.filter(c => pinnedIds.has(c.id));
  const cards: Item[] = [...shownViews.map(v => presetItem(v.mode)), ...pinned.map(listItem)];

  const hideNotStarted = () => {
    const hide = new Set<string>(notStarted.filter(v => !shownViews.includes(v)).map(v => v.mode));
    const next: DashboardTabConfig[] = dashboardTabs.map(t => (t.type === 'preset' && hide.has(t.id) ? { ...t, visible: false } : t));
    for (const m of hide) {
      if (!next.some(t => t.id === m)) next.push({ id: m, label: m, type: 'preset', visible: false });
    }
    saveDashboardTabs(next);
  };

  const allLists = sortLists(collections, 'recent');
  const totalCaughtInLists = collections.reduce((n, c) => n + c.caughtItems, 0);

  /** Card used for views and pinned lists alike */
  const card = (it: Item) => (
    <div
      key={it.key}
      role="button"
      tabIndex={0}
      onClick={() => open(it)}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(it); } }}
      className="vcard cursor-pointer"
      style={{ '--vc': it.color } as React.CSSProperties}
    >
      <span className="flex items-center gap-2 mb-2">
        {it.icon ? <ViewBadge color={it.color} icon={it.icon} /> : <ViewBadge color={it.color} />}
        <span className="flex-1 min-w-0 font-semibold text-[15px] truncate" title={it.label}>{it.label}</span>
        <span className="flex -my-1.5 -mr-1.5">
          <IconBtn on={isFeatured(it.key)} label={isFeatured(it.key) ? `Remove ${it.label} from top` : `Show ${it.label} at the top`} onClick={() => toggleFeatured(it.key)}>
            <Star className={`w-4 h-4 ${isFeatured(it.key) ? 'fill-current' : ''}`} />
          </IconBtn>
          {it.list && (
            <IconBtn on label={`Unpin ${it.label}`} onClick={() => togglePin(it.list!.id)}>
              <Pin className="w-4 h-4 fill-current" />
            </IconBtn>
          )}
        </span>
      </span>
      <span className="flex items-center gap-2">
        <Progress value={it.percentage} color={it.color} thin className="flex-1" />
        <span className="tnum text-[12px] font-semibold">{it.percentage}%</span>
      </span>
      <span className="block tnum text-[12px] text-ink-2 mt-1">{fmt(it.caught)} / {fmt(it.total)}</span>
    </div>
  );

  return (
    <div className="px-4 lg:px-8 pt-[max(16px,env(safe-area-inset-top))] lg:pt-7 pb-8 max-w-[1200px]">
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

      {featured.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 mb-4">
          {featured.map(it => (
            <section key={it.key} className="panel p-4 flex flex-col">
              <div className="flex items-center gap-2 mb-3">
                {it.icon ? <ViewBadge color={it.color} icon={it.icon} /> : <ViewBadge color={it.color} />}
                <h2 className="font-semibold text-[16px] flex-1 min-w-0 truncate" title={it.label}>{it.label}</h2>
                <IconBtn on label={`Remove ${it.label} from top`} onClick={() => toggleFeatured(it.key)}>
                  <Star className="w-4 h-4 fill-current" />
                </IconBtn>
              </div>
              <div className="flex items-center gap-5 flex-1">
                <Ring value={it.percentage} color={it.color} />
                <dl className="grid gap-1.5 text-[14px]">
                  <div><dt className="text-ink-2">Caught</dt><dd className="dsp tnum text-[20px] font-bold">{fmt(it.caught)} <span className="text-ink-2 text-[14px] font-medium">/ {fmt(it.total)}</span></dd></div>
                  <div><dt className="text-ink-2">Missing</dt><dd className="dsp tnum text-[20px] font-bold">{fmt(it.total - it.caught)}</dd></div>
                </dl>
              </div>
              <div className="flex gap-2 mt-4">
                <button type="button" className="btn btn-primary btn-sm flex-1" onClick={() => open(it)}>Open<ArrowRight className="w-4 h-4" /></button>
                <button type="button" className="btn btn-outline btn-sm flex-1" onClick={() => open(it, true)}>Show missing</button>
              </div>
            </section>
          ))}
        </div>
      ) : (
        <p className="panel p-4 mb-4 text-[14px] text-ink-2">Use the star on a view or list below to show it here with its progress ring.</p>
      )}

      <section className="panel p-5 mb-6" style={{ '--vc': regionMeta.color } as React.CSSProperties}>
        <div className="flex items-center gap-2 mb-3">
          <h2 className="font-semibold text-[16px]">By region</h2>
          <label className="relative">
            <span className="sr-only">View for region breakdown</span>
            <select
              className="appearance-none bg-transparent font-semibold text-[16px] pr-6 cursor-pointer"
              style={{ color: regionMeta.color }}
              value={regionView}
              onChange={e => setRegionView(e.target.value as PresetMode)}
            >
              {presetViews.map(v => <option key={v.mode} value={v.mode}>{v.label}</option>)}
            </select>
            <ChevronDown className="w-4 h-4 absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: regionMeta.color }} />
          </label>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6">
          {regions.map(r => (
            <button
              key={r.id}
              type="button"
              className="flex items-center gap-3 h-10 text-left rounded-[8px] hover:bg-surface-2 px-2 -mx-2"
              onClick={() => openRegion(r.id)}
              title={`Show missing in ${r.label}`}
            >
              <span className="w-[64px] text-[14px] font-medium truncate">{r.label}</span>
              <Progress value={r.percentage} color={regionMeta.color} thin className="flex-1" />
              <span className="tnum text-[12px] text-ink-2 w-[64px] text-right">{r.caught}/{r.total}</span>
            </button>
          ))}
          {regions.length === 0 && <p className="text-[14px] text-ink-2">No Pokémon in this view.</p>}
        </div>
      </section>

      <section className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <h2 className="cap">Views &amp; pinned lists</h2>
          <button type="button" className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2 hover:text-ink h-8" onClick={openViewsEditor}>
            <Settings2 className="w-4 h-4" />Manage views
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {cards.map(card)}
        </div>
        {notStarted.filter(v => !shownViews.includes(v)).length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mt-3 text-[13px] text-ink-2">
            <span>Not started:</span>
            {notStarted.filter(v => !shownViews.includes(v)).map(v => (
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
          <h2 className="cap">All lists{collections.length > 0 ? ` · ${collections.length} · ${fmt(totalCaughtInLists)} caught` : ''}</h2>
          <div className="flex items-center gap-3">
            <button type="button" className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2 hover:text-ink h-8" onClick={() => openStudio('import')}>
              <Upload className="w-4 h-4" />Import
            </button>
            <button type="button" className="flex items-center gap-1.5 text-[13px] font-medium text-accent-ink h-8" onClick={() => openStudio('new')}>
              <Plus className="w-4 h-4" />New list
            </button>
          </div>
        </div>
        {allLists.length === 0 ? (
          <p className="panel p-5 text-[14px] text-ink-2">No lists yet. A list groups Pokémon for one goal, for example a shiny living dex for one region.</p>
        ) : (
          <div className="panel px-4">
            {allLists.map(c => {
              const it = listItem(c);
              const isPinned = pinnedIds.has(c.id);
              return (
                <div key={c.id} className="flex items-center gap-3 min-h-[52px] border-b border-line last:border-0">
                  <button type="button" className="flex-1 min-w-0 flex items-center gap-3 py-2 text-left" onClick={() => selectCollection(c.id)}>
                    <span className="sq" style={{ background: c.color }} />
                    <span className="flex-1 min-w-0 font-medium text-[15px] truncate">{c.name}</span>
                    <Progress value={it.percentage} color={c.color} thin className="w-[90px] sm:w-[160px] flex-none" />
                    <span className="tnum text-[12px] text-ink-2 w-[72px] text-right flex-none">{c.caughtItems}/{c.totalItems}</span>
                  </button>
                  <IconBtn on={isFeatured(it.key)} label={isFeatured(it.key) ? `Remove ${c.name} from top` : `Show ${c.name} at the top`} onClick={() => toggleFeatured(it.key)}>
                    <Star className={`w-4 h-4 ${isFeatured(it.key) ? 'fill-current' : ''}`} />
                  </IconBtn>
                  <IconBtn on={isPinned} label={isPinned ? `Unpin ${c.name}` : `Pin ${c.name}`} onClick={() => togglePin(c.id)}>
                    <Pin className={`w-4 h-4 ${isPinned ? 'fill-current' : ''}`} />
                  </IconBtn>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
