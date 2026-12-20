import type React from 'react';
import { createContext, useContext } from 'react';
import { BookOpen, CircleDot, Flame, Gem, Mountain, Shapes, Shirt, Sparkles } from 'lucide-react';
import { CustomCollection, DashboardTabConfig, Pokemon } from '../types';
import { useDex } from '../hooks/useDex';
import { PresetMode, ViewStat } from '../utils/viewPools';

export type Page = 'home' | 'dex' | 'lists' | 'studio' | 'settings';
export type CardSize = 'compact' | 'large';
export type ListLayout = 'grid' | 'list';

export interface ToastOptions {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface PresetView {
  mode: PresetMode;
  label: string;
  visible: boolean;
}

/** What the Pokémon picker edits: an existing list, or a draft in the Studio */
export type PickerTarget =
  | { kind: 'collection'; collection: CustomCollection }
  | { kind: 'draft'; ids: string[]; categoryType: string; onSave: (ids: string[]) => void };

export type AppCtx = ReturnType<typeof useDex> & {
  page: Page;
  setPage: (p: Page) => void;
  isDesktop: boolean;
  isWide: boolean;
  viewStats: Record<PresetMode, ViewStat>;
  presetViews: PresetView[];
  dashboardTabs: DashboardTabConfig[];
  saveDashboardTabs: (tabs: DashboardTabConfig[]) => void;
  pinnedIds: Set<string>;
  /** Pinned views and lists in order: "preset:<mode>" or "list:<collectionId>" */
  pinnedKeys: string[];
  isPinned: (key: string) => boolean;
  togglePinKey: (key: string) => void;
  togglePin: (collectionId: string) => void;
  activeCollection: CustomCollection | undefined;
  currentTitle: string;
  selectPreset: (mode: PresetMode) => void;
  selectCollection: (id: string) => void;
  /** Tap on a card: toggle caught in the current view and offer Undo */
  tapPokemon: (p: Pokemon) => void;
  showToast: (t: ToastOptions) => void;
  openSwitcher: () => void;
  openAccounts: () => void;
  openDetail: (p: Pokemon) => void;
  openAddToList: (p: Pokemon) => void;
  openPicker: (t: PickerTarget) => void;
  openViewsEditor: () => void;
  openInstall: () => void;
  openStudio: (tab?: 'new' | 'import') => void;
  studioTab: 'new' | 'import';
  setStudioTab: (t: 'new' | 'import') => void;
  cardSize: CardSize;
  setCardSize: (s: CardSize) => void;
  listLayout: ListLayout;
  setListLayout: (l: ListLayout) => void;
  bumpStats: () => void;
};

export const AppContext = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppContext.Provider>');
  return ctx;
}

export const PRESET_LABELS: Record<PresetMode, string> = {
  standard: 'Standard Dex',
  shiny: 'Shiny Dex',
  shadow: 'Shadow Dex',
  mega: 'Mega Dex',
  dynamax: 'Dynamax',
  gigantamax: 'Gigantamax',
  form: 'All Forms',
  costume: 'Costumes',
};

/** Identity colour and icon of each built-in view (sidebar, header panel, Lists page) */
export const VIEW_META: Record<PresetMode, { color: string; icon: React.FC<{ className?: string }> }> = {
  standard: { color: '#0E9F7E', icon: BookOpen },
  shiny: { color: '#D69A12', icon: Sparkles },
  shadow: { color: '#7A4FD8', icon: Flame },
  mega: { color: '#E0559A', icon: Gem },
  dynamax: { color: '#E5484D', icon: CircleDot },
  gigantamax: { color: '#F07A2E', icon: Mountain },
  form: { color: '#3E8BEA', icon: Shapes },
  costume: { color: '#C0339B', icon: Shirt },
};

export const LIST_TYPE_LABELS: Record<string, string> = {
  normal: 'Normal',
  shiny: 'Shiny',
  lucky: 'Lucky',
  shadow: 'Shadow',
  purified: 'Purified',
  mega: 'Mega',
  dynamax: 'Dynamax',
  gigantamax: 'Gigantamax',
  event: 'Costume',
};

/** Display type of a list: "Shiny" is a Normal list that tracks shiny */
export function listTypeOf(c: CustomCollection): string {
  const t = c.categoryType || 'normal';
  if (t === 'normal' && c.trackShiny) return 'shiny';
  return t;
}

export const LIST_COLORS = ['#0E9F7E', '#3E8BEA', '#5C54E0', '#E488D4', '#C9433A', '#F07A2E', '#D69A12', '#6B5B51'];
