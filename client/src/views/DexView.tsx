import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown, Braces, Check, ChevronDown, Download, LayoutGrid, List as ListIcon, MoreHorizontal, Pencil, Pin,
  PinOff, Plus, Search, SlidersHorizontal, Trash2, X, Undo2, Eye
} from 'lucide-react';
import { useApp, LIST_TYPE_LABELS, VIEW_META, listTypeOf } from '../context/AppContext';
import { PresetMode } from '../utils/viewPools';
import { PokemonGrid } from '../components/PokemonGrid';
import { ListUpdateNotice } from '../components/ListUpdateNotice';
import { ListTable, useTrackers } from '../components/ListTable';
import {
  FilterSheet, FilterSidePanel, REGIONS, SORTS, regionLabel, resetSecondaryFilters, useActiveFilterChips, useFilterCount
} from '../components/FilterPanel';
import { Avatar, EmptyState, MenuButton, Progress, Segmented, ViewBadge, downloadJson, fmt, slug, today } from '../components/ui';
import { StatusFilter } from '../types';

/** Small edit distance for "Did you mean …?" */
function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'uncaught', label: 'Missing' },
  { value: 'caught', label: 'Caught' },
];

export const DexView: React.FC = () => {
  const app = useApp();
  const {
    mode, filters, setFilters, filteredPokemon, currentViewStats, currentTitle, activeCollection, isDesktop,
    accounts, activeAccountId, storageStatus, openAccounts, setPage, listLayout, setListLayout, markFilteredCaught,
    pokemonList, openPicker, openStudio, togglePin, pinnedIds, isPinned, togglePinKey, deleteCollection, exportBackup, showToast,
    openViewsEditor, openSwitcher
  } = app;

  const [filtersOpen, setFiltersOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const isList = mode === 'custom';
  const list = isList ? activeCollection : undefined;
  const listType = list ? listTypeOf(list) : 'normal';
  const isShinyView = mode === 'shiny' || Boolean(list?.trackShiny);
  const viewMeta = !list && mode !== 'custom' ? VIEW_META[mode as PresetMode] : undefined;
  const progressColor = list ? list.color : (viewMeta?.color || 'var(--accent)');
  const heroStyle = { '--vc': progressColor } as React.CSSProperties;
  const ViewIcon = viewMeta?.icon;
  const chips = useActiveFilterChips();
  const filterCountDesktop = useFilterCount(false);
  const filterCountPhone = useFilterCount(true);
  const trackers = useTrackers();
  const account = accounts.find(a => a.id === activeAccountId);
  const showRegionChips = true;
  const layout = listLayout;

  // Close the desktop filter panel when switching to phone layout
  useEffect(() => { if (!isDesktop) setFiltersOpen(false); }, [isDesktop]);

  // "/" focuses search on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey) return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const didYouMean = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    if (!q || filteredPokemon.length > 0 || /^\d+$/.test(q) || q.length < 3) return null;
    let best: { name: string; d: number } | null = null;
    const seen = new Set<string>();
    for (const p of pokemonList) {
      if (p.category !== 'standard' || seen.has(p.name)) continue;
      seen.add(p.name);
      const d = editDistance(q, p.name.toLowerCase());
      if (d <= 2 && (!best || d < best.d)) best = { name: p.name, d };
    }
    return best?.name || null;
  }, [filters.search, filteredPokemon.length, pokemonList]);

  const markAll = async (caught: boolean) => {
    const n = filteredPokemon.length;
    if (n === 0) return;
    const verb = caught ? 'caught' : 'not caught';
    if (n > 1 && !window.confirm(`Mark ${fmt(n)} Pokémon as ${verb} in ${currentTitle}?`)) return;
    await markFilteredCaught(caught);
    showToast({ message: `${fmt(n)} Pokémon marked as ${verb}` });
  };

  const exportList = async () => {
    if (!list) return;
    try {
      downloadJson(await exportBackup(list.id), `pogo-collection-${slug(list.name)}-${today()}.json`);
    } catch (err: any) {
      window.alert(`Export failed: ${err?.message || err}`);
    }
  };

  const exportView = async () => {
    try {
      downloadJson(await exportBackup(`preset:${mode}`), `pogo-preset-${mode}-${today()}.json`);
    } catch (err: any) {
      window.alert(`Export failed: ${err?.message || err}`);
    }
  };

  const removeList = async () => {
    if (!list) return;
    if (!window.confirm(`Delete the list "${list.name}"? Its progress is removed too.`)) return;
    await deleteCollection(list.id);
    showToast({ message: `Deleted "${list.name}"` });
  };

  const editPokemon = () => list && openPicker({ kind: 'collection', collection: list });

  const overflowItems = isList ? [
    { label: 'Edit Pokémon', icon: <Pencil className="w-4 h-4" />, onClick: editPokemon, hidden: isDesktop },
    { label: pinnedIds.has(list!.id) ? 'Unpin' : 'Pin', icon: pinnedIds.has(list!.id) ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />, onClick: () => togglePin(list!.id) },
    { label: 'Export JSON', icon: <Download className="w-4 h-4" />, onClick: exportList, hidden: isDesktop },
    { label: 'Mark shown as not caught', icon: <Undo2 className="w-4 h-4" />, onClick: () => markAll(false) },
    { label: 'Delete list', icon: <Trash2 className="w-4 h-4" />, onClick: removeList, danger: true },
  ] : [
    { label: 'Mark all caught', icon: <Check className="w-4 h-4" />, onClick: () => markAll(true), hidden: isDesktop },
    { label: 'Mark shown as not caught', icon: <Undo2 className="w-4 h-4" />, onClick: () => markAll(false) },
    { label: 'Export this view', icon: <Download className="w-4 h-4" />, onClick: exportView },
    { label: isPinned(`preset:${mode}`) ? 'Unpin' : 'Pin', icon: isPinned(`preset:${mode}`) ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />, onClick: () => togglePinKey(`preset:${mode}`) },
    { label: 'Reorder pinned', icon: <Eye className="w-4 h-4" />, onClick: openViewsEditor },
  ];

  const progressText = (
    <span className="text-[14px] text-ink-2 whitespace-nowrap">
      <b className="tnum text-ink font-bold text-[15px]">{fmt(currentViewStats.caught)}</b>
      {' / '}
      <span className="tnum">{fmt(currentViewStats.total)}</span>
      {currentViewStats.total > 0 ? <> · <span className="tnum">{currentViewStats.percentage}%</span></> : ' · no Pokémon yet'}
    </span>
  );

  const searchField = (
    <label className="field flex-1 min-w-0">
      <Search className="w-5 h-5 flex-none" />
      <input
        ref={searchRef}
        type="search"
        enterKeyHint="search"
        value={filters.search}
        onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
        placeholder={isList ? 'Search this list' : isDesktop ? 'Search name, number, form or type' : 'Name, number, form or type'}
        aria-label="Search Pokémon"
      />
      {filters.search ? (
        <button type="button" className="text-ink-2 hover:text-ink -mr-1 p-1" onClick={() => setFilters(f => ({ ...f, search: '' }))} aria-label="Clear search">
          <X className="w-4 h-4" />
        </button>
      ) : isDesktop ? <span className="kbd">/</span> : null}
    </label>
  );

  const statusSeg = (
    <Segmented<StatusFilter>
      ariaLabel="Caught status"
      options={STATUS_OPTIONS}
      value={filters.status}
      onChange={v => setFilters(f => ({ ...f, status: v }))}
      className={isDesktop ? 'w-[270px] flex-none' : 'flex-1'}
    />
  );

  const layoutToggle = (
    <Segmented<'grid' | 'list'>
      ariaLabel="Layout"
      small={!isDesktop}
      options={[
        { value: 'grid', label: <LayoutGrid className="w-4 h-4" aria-label="Grid" /> },
        { value: 'list', label: <ListIcon className="w-4 h-4" aria-label="List with trackers" /> },
      ]}
      value={layout}
      onChange={setListLayout}
      className="flex-none [&_button]:!px-2.5"
    />
  );

  // ---------- Results ----------
  let results: React.ReactNode;
  const emptyList = isList && list && list.totalItems === 0 && filteredPokemon.length === 0 && !filters.search;
  if (emptyList) {
    results = (
      <div className="rounded-[16px] border border-dashed border-line-strong">
        <EmptyState
          icon={<LayoutGrid className="w-7 h-7" />}
          title="This list is empty"
          body="Add Pokémon one by one, or paste dex numbers to fill it fast."
        >
          <div className="flex flex-wrap gap-2 justify-center">
            <button type="button" className="btn btn-primary" onClick={editPokemon}><Plus className="w-4 h-4" />Choose Pokémon</button>
            <button type="button" className="btn btn-secondary" onClick={() => openStudio('import')}><Braces className="w-4 h-4" />Paste dex numbers</button>
          </div>
        </EmptyState>
      </div>
    );
  } else if (filteredPokemon.length === 0) {
    const q = filters.search.trim();
    const scopeParts = [
      filters.generation !== 'all' ? regionLabel(filters.generation) : null,
      filters.status === 'uncaught' ? 'Missing only' : filters.status === 'caught' ? 'Caught only' : null,
      chips.length ? `${chips.length} filter${chips.length === 1 ? '' : 's'}` : null,
    ].filter(Boolean);
    const narrowed = scopeParts.length > 0;
    results = (
      <EmptyState
        icon={<Search className="w-7 h-7" />}
        title={q ? <>No Pokémon match “{q}”</> : 'Nothing to show'}
        body={narrowed ? `Searching ${scopeParts.join(', ')}. ${filters.generation !== 'all' ? 'Try all regions, or check the spelling.' : 'Try fewer filters.'}` : q ? 'Check the spelling, or search by dex number.' : 'No Pokémon match this view yet.'}
      >
        <div className="flex flex-col items-stretch gap-3 w-full max-w-[326px]">
          {filters.generation !== 'all' && (
            <button type="button" className="btn btn-secondary" onClick={() => setFilters(f => ({ ...f, generation: 'all' }))}>Search all regions</button>
          )}
          {filters.generation === 'all' && (chips.length > 0 || filters.status !== 'all') && (
            <button type="button" className="btn btn-secondary" onClick={() => setFilters(f => ({ ...resetSecondaryFilters(f), status: 'all' }))}>Clear filters</button>
          )}
          {didYouMean && (
            <button type="button" className="text-accent-ink font-medium text-[15px] h-11" onClick={() => setFilters(f => ({ ...f, search: didYouMean }))}>
              Did you mean {didYouMean}?
            </button>
          )}
        </div>
      </EmptyState>
    );
  } else if (layout === 'list') {
    results = <ListTable pokemonList={filteredPokemon} />;
  } else {
    results = <PokemonGrid pokemonList={filteredPokemon} />;
  }

  const activeChipsRow = (chips.length > 0 || (isDesktop && filters.search)) && filteredPokemon.length > 0 ? (
    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mb-3">
      <span className="text-[13px] text-ink-2 whitespace-nowrap">{fmt(filteredPokemon.length)} results</span>
      {chips.map(c => (
        <button key={c.key} type="button" className="tag acc !h-6 whitespace-nowrap" onClick={() => setFilters(c.clear)} aria-label={`Remove filter ${c.label}`}>
          {c.label}<X className="w-3 h-3" />
        </button>
      ))}
    </div>
  ) : null;

  // ---------- Phone ----------
  if (!isDesktop) {
    return (
      <div className="px-4">
        <header className="hero-ph -mx-4 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-3 mb-3" style={heroStyle}>
          <div className="flex items-start gap-3">
            <button type="button" className="flex-1 min-w-0 text-left" onClick={() => setPage('lists')} aria-label={`${currentTitle}. Switch view or list`}>
              <span className="flex items-center gap-2 min-w-0">
                {list ? <span className="sq !w-3 !h-3" style={{ background: list.color }} /> : viewMeta && <ViewBadge color={viewMeta.color} icon={viewMeta.icon} />}
                <span className="dsp text-[24px] leading-[30px] font-bold truncate">{currentTitle}</span>
                <ChevronDown className="w-5 h-5 flex-none" />
              </span>
              {progressText}
            </button>
            <button type="button" onClick={openAccounts} aria-label="Trainer accounts" className="flex-none mt-0.5">
              <Avatar name={account?.name || 'Main'} seed={account?.id} size={40} status={storageStatus.isBackendConnected ? 'online' : 'offline'} />
            </button>
          </div>
          <Progress value={currentViewStats.percentage} color={progressColor} className="mt-2.5" label={`${currentTitle} progress`} />
        </header>

        {list && (
          <div className="flex items-center gap-2 mb-3">
            <span className="tag">{LIST_TYPE_LABELS[listType]} list</span>
            <span className="text-[13px] text-ink-2 truncate flex-1 min-w-0">{list.description}</span>
            {layoutToggle}
            <MenuButton label="List options" items={overflowItems}><MoreHorizontal className="w-5 h-5" /></MenuButton>
          </div>
        )}

        <div className="flex gap-2 mb-2">
          {searchField}
          <button type="button" className="iconbtn bg-surface-2 relative !text-ink" onClick={() => setFiltersOpen(true)} aria-label={`Filters${filterCountPhone ? `, ${filterCountPhone} active` : ''}`}>
            <SlidersHorizontal className="w-5 h-5" />
            {filterCountPhone > 0 && <span className="count absolute -top-1.5 -right-1.5">{filterCountPhone}</span>}
          </button>
        </div>
        <div className="flex gap-2 mb-3">
          {statusSeg}
          {showRegionChips && (
            <label className="relative flex-none">
              <span className="sr-only">Region</span>
              <select
                className="btn btn-outline !pr-8 appearance-none bg-transparent max-w-[140px]"
                value={String(filters.generation)}
                onChange={e => setFilters(f => ({ ...f, generation: e.target.value === 'all' ? 'all' : Number(e.target.value) }))}
              >
                {REGIONS.map(r => <option key={String(r.id)} value={String(r.id)}>{r.id === 'all' ? 'All' : r.label}</option>)}
              </select>
              <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </label>
          )}
          {!list && (
            <MenuButton label="View options" items={overflowItems} className="iconbtn">
              <MoreHorizontal className="w-5 h-5" />
            </MenuButton>
          )}
        </div>

        {isList && <ListUpdateNotice />}
        {activeChipsRow}
        {results}

        <FilterSheet
          open={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          resultCount={filteredPokemon.length}
          onMarkAll={() => { setFiltersOpen(false); markAll(true); }}
          showRegion={!showRegionChips}
        />
      </div>
    );
  }

  // ---------- Desktop ----------
  const eyebrow = list ? `${LIST_TYPE_LABELS[listType]} list` : 'Dex view';
  return (
    <div className="flex min-w-0">
      <div className="flex-1 min-w-0 px-8 pt-7 pb-16">
        <header className="hero mb-5" style={heroStyle}>
          {ViewIcon && <span className="deco" aria-hidden="true"><ViewIcon className="w-full h-full" /></span>}
          <div className="cap mb-1.5">{eyebrow}</div>
          <div className="flex items-center gap-3 min-w-0">
            {list ? <span className="sq !w-3.5 !h-3.5" style={{ background: list.color }} /> : viewMeta && <ViewBadge color={viewMeta.color} icon={viewMeta.icon} large />}
            <button type="button" className="flex items-center gap-2 min-w-0 rounded-[10px] hover:bg-surface-2 -ml-1.5 px-1.5" onClick={openSwitcher} aria-label={`${currentTitle}. Switch view or list`}>
              <h1 className="dsp text-[32px] leading-[36px] font-bold truncate">{currentTitle}</h1>
              <ChevronDown className="w-6 h-6 flex-none text-ink-2" />
            </button>
          </div>
          {list?.description && <p className="text-[15px] text-ink-2 mt-2 max-w-[640px]">{list.description}</p>}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 mt-3">
            <div className="flex items-center gap-3 flex-1 min-w-[280px]">
              <Progress value={currentViewStats.percentage} color={progressColor} className="lg w-[340px] max-w-[50%]" label={`${currentTitle} progress`} />
              {progressText}
            </div>
            <div className="flex items-center gap-2">
              {list && (
                <>
                  <button type="button" className="btn btn-outline btn-sm" onClick={editPokemon}><Pencil className="w-4 h-4" />Edit Pokémon</button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={exportList}><Download className="w-4 h-4" />Export JSON</button>
                </>
              )}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => markAll(true)} disabled={filteredPokemon.length === 0}><Check className="w-4 h-4" />Mark all caught</button>
              <MenuButton label={isList ? 'List options' : 'View options'} items={overflowItems} className="iconbtn !w-9 !h-9">
                <MoreHorizontal className="w-5 h-5" />
              </MenuButton>
            </div>
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-2 mb-3">
          <div className="flex-1 min-w-[260px] max-w-[420px] flex">{searchField}</div>
          {statusSeg}
          {isList && trackers.length > 0 && (
            <span className="tag acc !h-7 !px-2.5">Trackers: {trackers.map(t => t.label).join(', ')}</span>
          )}
          <label className="relative flex-none">
            <span className="sr-only">Sort by</span>
            <ArrowUpDown className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              className="btn btn-outline !pl-10 !pr-9 appearance-none bg-transparent"
              value={filters.sortBy}
              onChange={e => setFilters(f => ({ ...f, sortBy: e.target.value as any }))}
            >
              {SORTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </label>
          <button type="button" className="btn btn-outline" aria-pressed={filtersOpen} onClick={() => setFiltersOpen(o => !o)}>
            <SlidersHorizontal className="w-4 h-4" />Filters
            {filterCountDesktop > 0 && <span className="count">{filterCountDesktop}</span>}
          </button>
          <div className="ml-auto">{layoutToggle}</div>
        </div>

        {showRegionChips && (
          <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Region">
            {REGIONS.map(r => (
              <button key={String(r.id)} type="button" className="chip" aria-pressed={filters.generation === r.id} onClick={() => setFilters(f => ({ ...f, generation: r.id }))}>
                {r.label}
              </button>
            ))}
          </div>
        )}

        {isList && <ListUpdateNotice />}
        {activeChipsRow}
        {results}
      </div>
      {filtersOpen && <FilterSidePanel onClose={() => setFiltersOpen(false)} showRegion={!showRegionChips} />}
    </div>
  );
};
