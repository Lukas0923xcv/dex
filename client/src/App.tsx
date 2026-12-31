import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDex } from './hooks/useDex';
import { useIsDesktop, useIsWide } from './hooks/useMediaQuery';
import { useViewStats } from './hooks/useViewStats';
import { storage } from './services/storage';
import { CustomCollection, DashboardTabConfig, Pokemon } from './types';
import { PRESET_MODES, PresetMode } from './utils/viewPools';
import {
  AppContext, AppCtx, CardSize, ListLayout, Page, PickerTarget, PRESET_LABELS, PresetView, ToastOptions
} from './context/AppContext';
import { Sidebar } from './components/Sidebar';
import { BottomNav } from './components/BottomNav';
import { DexView } from './views/DexView';
import { HomeView } from './views/HomeView';
import { CollectionsView } from './views/CollectionsView';
import { StudioView } from './views/StudioView';
import { SettingsView } from './views/SettingsView';
import { FirstRun, needsFirstRun } from './views/FirstRun';
import { Switcher } from './components/Switcher';
import { AccountSheet } from './components/AccountSheet';
import { PokemonDetail } from './components/PokemonDetail';
import { AddToListSheet } from './components/AddToListSheet';
import { PokemonPicker } from './components/PokemonPicker';
import { ViewsEditor } from './components/ViewsEditor';
import { InstallSheet } from './components/InstallSheet';
import { LoadingScreen } from './components/PokemonGrid';
import { Check } from 'lucide-react';

const CARD_SIZE_KEY = 'pogo_card_size_v1';
const LIST_LAYOUT_KEY = 'pogo_list_layout_v1';

export const App: React.FC = () => {
  const dex = useDex();
  const {
    activeAccountId, pokemonList, collections, mode, filters, loading,
    setMode, setFilters, toggleCaught, isCaughtInView, listIsCurrent
  } = dex;

  const isDesktop = useIsDesktop();
  const isWide = useIsWide();
  const [page, setPageState] = useState<Page>('home');
  const [statsVersion, setStatsVersion] = useState(0);
  const viewStats = useViewStats(activeAccountId, mode, pokemonList, statsVersion, listIsCurrent);
  const [firstRun, setFirstRun] = useState(() => needsFirstRun());

  // Overlays
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [addToListId, setAddToListId] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [viewsEditorOpen, setViewsEditorOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<'new' | 'import'>('new');

  const [cardSize, setCardSizeState] = useState<CardSize>(() => (localStorage.getItem(CARD_SIZE_KEY) === 'compact' ? 'compact' : 'large'));
  const setCardSize = (s: CardSize) => { localStorage.setItem(CARD_SIZE_KEY, s); setCardSizeState(s); };
  const [listLayout, setListLayoutState] = useState<ListLayout>(() => (localStorage.getItem(LIST_LAYOUT_KEY) === 'list' ? 'list' : 'grid'));
  const setListLayout = (l: ListLayout) => { localStorage.setItem(LIST_LAYOUT_KEY, l); setListLayoutState(l); };

  const setPage = useCallback((p: Page) => {
    setPageState(p);
    window.scrollTo({ top: 0 });
  }, []);

  // Dashboard layout: order / visibility of dex views, pinned lists
  const [dashboardTabs, setDashboardTabs] = useState<DashboardTabConfig[]>(() => storage.getDashboardTabs(collections));
  useEffect(() => { setDashboardTabs(storage.getDashboardTabs(collections)); }, [collections]);
  const saveDashboardTabs = useCallback((tabs: DashboardTabConfig[]) => {
    storage.saveDashboardTabs(tabs);
    setDashboardTabs(tabs);
  }, []);

  const presetViews = useMemo<PresetView[]>(() => {
    const out: PresetView[] = [];
    for (const t of dashboardTabs) {
      if (t.type === 'preset' && (PRESET_MODES as string[]).includes(t.id)) {
        out.push({ mode: t.id as PresetMode, label: PRESET_LABELS[t.id as PresetMode], visible: t.visible });
      }
    }
    for (const m of PRESET_MODES) {
      if (!out.some(v => v.mode === m)) out.push({ mode: m, label: PRESET_LABELS[m], visible: true });
    }
    return out;
  }, [dashboardTabs]);

  // One pin system for built-in views and lists: a dashboard tab with visible = true is pinned.
  // Pinned items show in the sidebar and on the dashboard, in dashboardTabs order.
  const pinnedKeys = useMemo(() => {
    const out: string[] = [];
    for (const t of dashboardTabs) {
      if (!t.visible) continue;
      if (t.type === 'preset' && (PRESET_MODES as string[]).includes(t.id)) out.push(`preset:${t.id}`);
      else if (t.type === 'custom' && t.collectionId && collections.some(c => c.id === t.collectionId)) out.push(`list:${t.collectionId}`);
    }
    return out;
  }, [dashboardTabs, collections]);

  const pinnedIds = useMemo(() => new Set(
    pinnedKeys.filter(k => k.startsWith('list:')).map(k => k.slice(5))
  ), [pinnedKeys]);

  const isPinned = useCallback((key: string) => pinnedKeys.includes(key), [pinnedKeys]);

  const togglePinKey = useCallback((key: string) => {
    if (key.startsWith('preset:')) {
      const m = key.slice(7) as PresetMode;
      const exists = dashboardTabs.some(t => t.id === m);
      const next: DashboardTabConfig[] = exists
        ? dashboardTabs.map(t => (t.id === m ? { ...t, visible: !t.visible } : t))
        : [...dashboardTabs, { id: m, label: PRESET_LABELS[m], type: 'preset', visible: true }];
      saveDashboardTabs(next);
      return;
    }
    const collectionId = key.slice(5);
    const coll = collections.find(c => c.id === collectionId);
    if (!coll) return;
    const tabId = `custom:${collectionId}`;
    const tab = dashboardTabs.find(t => t.id === tabId);
    // A newly pinned item goes to the end of the pinned order
    const rest = dashboardTabs.filter(t => t.id !== tabId);
    const next: DashboardTabConfig[] = tab?.visible
      ? dashboardTabs.map(t => (t.id === tabId ? { ...t, visible: false } : t))
      : [...rest, { ...(tab || { id: tabId, label: coll.name, type: 'custom' as const, collectionId, color: coll.color }), visible: true }];
    saveDashboardTabs(next);
  }, [collections, dashboardTabs, saveDashboardTabs]);

  const togglePin = useCallback((collectionId: string) => togglePinKey(`list:${collectionId}`), [togglePinKey]);

  const activeCollection: CustomCollection | undefined = mode === 'custom'
    ? collections.find(c => c.id === filters.activeCollectionId)
    : undefined;

  const currentTitle = mode === 'custom' ? (activeCollection?.name || 'List') : PRESET_LABELS[mode as PresetMode];

  const selectPreset = useCallback((m: PresetMode) => {
    setMode(m);
    setFilters(f => ({ ...f, generation: 'all', search: '' }));
    setPageState('dex');
    window.scrollTo({ top: 0 });
  }, [setMode, setFilters]);

  const selectCollection = useCallback((id: string) => {
    setMode('custom');
    setFilters(f => ({ ...f, activeCollectionId: id, generation: 'all', search: '' }));
    setPageState('dex');
    window.scrollTo({ top: 0 });
  }, [setMode, setFilters]);

  // Leaving a view or switching account: re-read the other views' progress
  const bumpStats = useCallback(() => setStatsVersion(v => v + 1), []);

  // Toast (one at a time, 4 s, with Undo)
  const [toast, setToast] = useState<(ToastOptions & { id: number }) | null>(null);
  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((t: ToastOptions) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    const id = Date.now();
    setToast({ ...t, id });
    toastTimer.current = window.setTimeout(() => setToast(cur => (cur?.id === id ? null : cur)), 4000);
  }, []);
  useEffect(() => { setToast(null); }, [mode, filters.activeCollectionId, activeAccountId]);

  const tapPokemon = useCallback((p: Pokemon) => {
    const wasCaught = isCaughtInView(p);
    toggleCaught(p.id);
    const coll = mode === 'custom' ? activeCollection : undefined;
    const kind = mode === 'shiny' || coll?.trackShiny ? 'shiny'
      : mode === 'shadow' || coll?.categoryType === 'shadow' ? 'shadow'
      : coll?.categoryType === 'lucky' ? 'lucky'
      : coll?.categoryType === 'purified' ? 'purified'
      : 'caught';
    const label = kind === 'caught' ? 'caught' : `${kind} caught`;
    showToast({
      message: wasCaught ? `${p.name} unmarked` : `${p.name} marked as ${label}`,
      actionLabel: 'Undo',
      onAction: () => toggleCaught(p.id),
    });
  }, [isCaughtInView, toggleCaught, mode, activeCollection, showToast]);

  // ⌘K / Ctrl+K opens the switcher, "/" focuses search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSwitcherOpen(o => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const detailPokemon = detailId ? pokemonList.find(p => p.id === detailId) || null : null;
  const addToListPokemon = addToListId ? pokemonList.find(p => p.id === addToListId) || null : null;

  const ctx: AppCtx = {
    ...dex,
    page, setPage, isDesktop, isWide, viewStats, presetViews, dashboardTabs, saveDashboardTabs,
    pinnedIds, pinnedKeys, isPinned, togglePinKey, togglePin, activeCollection, currentTitle, selectPreset, selectCollection, tapPokemon, showToast,
    openSwitcher: () => setSwitcherOpen(true),
    openAccounts: () => setAccountsOpen(true),
    openDetail: (p) => setDetailId(p.id),
    openAddToList: (p) => setAddToListId(p.id),
    openPicker: (t) => setPickerTarget(t),
    openViewsEditor: () => setViewsEditorOpen(true),
    openInstall: () => setInstallOpen(true),
    openStudio: (tab) => { if (tab) setStudioTab(tab); setPage('studio'); },
    studioTab, setStudioTab,
    cardSize, setCardSize, listLayout, setListLayout, bumpStats,
  };

  if (loading) {
    return (
      <AppContext.Provider value={ctx}>
        <LoadingScreen />
      </AppContext.Provider>
    );
  }

  if (firstRun) {
    return (
      <AppContext.Provider value={ctx}>
        <FirstRun onDone={() => setFirstRun(false)} />
      </AppContext.Provider>
    );
  }

  return (
    <AppContext.Provider value={ctx}>
      <div className="min-h-screen lg:flex">
        {isDesktop && <Sidebar />}
        <main className="flex-1 min-w-0 pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-0">
          {page === 'home' && <HomeView />}
          {page === 'dex' && <DexView />}
          {page === 'lists' && <CollectionsView />}
          {page === 'studio' && <StudioView />}
          {page === 'settings' && <SettingsView />}
        </main>
        {!isDesktop && <BottomNav />}
      </div>

      <Switcher open={switcherOpen} onClose={() => setSwitcherOpen(false)} />
      <AccountSheet open={accountsOpen} onClose={() => setAccountsOpen(false)} />
      <PokemonDetail
        pokemon={detailPokemon}
        onClose={() => setDetailId(null)}
        onNavigate={(p) => setDetailId(p.id)}
      />
      <AddToListSheet pokemon={addToListPokemon} onClose={() => setAddToListId(null)} />
      <PokemonPicker target={pickerTarget} onClose={() => setPickerTarget(null)} />
      <ViewsEditor open={viewsEditorOpen} onClose={() => setViewsEditorOpen(false)} />
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />

      {toast && (
        <div
          className="fixed z-[60] left-3 right-3 bottom-[calc(88px+env(safe-area-inset-bottom))] lg:left-auto lg:right-6 lg:bottom-6 lg:w-[380px] anim-pop"
          role="status"
          aria-live="polite"
        >
          <div className="toast">
            <Check className="w-4 h-4 shrink-0" />
            <span className="truncate">{toast.message}</span>
            {toast.actionLabel && (
              <button type="button" onClick={() => { toast.onAction?.(); setToast(null); }}>
                {toast.actionLabel}
              </button>
            )}
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
};

export default App;
