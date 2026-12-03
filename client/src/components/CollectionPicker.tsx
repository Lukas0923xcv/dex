import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bookmark, Check, ChevronDown, Pin, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { CustomCollection } from '../types';

interface CollectionPickerProps {
  collections: CustomCollection[];
  activeCollectionId: string | null;
  /** True while a custom list (not a preset dex) is being shown */
  isCustomMode: boolean;
  pinnedCollectionIds: Set<string>;
  onSelectCollection: (id: string) => void;
  onTogglePin?: (id: string) => void;
  onCreateCollection: () => void;
  onCustomizeTabs?: () => void;
}

const DESKTOP_QUERY = '(min-width: 640px)';
const SEARCH_THRESHOLD = 6;

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia(DESKTOP_QUERY).matches
  );
  useEffect(() => {
    const mql = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setIsDesktop(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

/**
 * One button that opens every custom list in a searchable panel
 * (a dropdown on desktop, a bottom sheet on phones), so lists no longer
 * crowd the tab bar. Lists can be pinned to the tab bar from here.
 */
export const CollectionPicker: React.FC<CollectionPickerProps> = ({
  collections,
  activeCollectionId,
  isCustomMode,
  pinnedCollectionIds,
  onSelectCollection,
  onTogglePin,
  onCreateCollection,
  onCustomizeTabs
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const isDesktop = useIsDesktop();

  const close = () => {
    setIsOpen(false);
    setQuery('');
  };

  // Desktop: place the dropdown under the trigger, right-aligned. The panel is portalled
  // to <body> because the sticky header's backdrop blur would otherwise clip it.
  useLayoutEffect(() => {
    if (!isOpen || !isDesktop) return;
    const place = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (rect) setAnchor({ top: rect.bottom + 8, right: Math.max(8, window.innerWidth - rect.right) });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { passive: true });
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place);
    };
  }, [isOpen, isDesktop]);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close();
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const visibleCollections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return collections;
    return collections.filter(c =>
      c.name.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q)
    );
  }, [collections, query]);

  const isHighlighted = isCustomMode && Boolean(activeCollectionId);

  const panel = (
    <>
      {/* Phone: dimmed backdrop behind the bottom sheet */}
      {!isDesktop && (
        <div className="fixed inset-0 z-[60] bg-slate-950/50 backdrop-blur-[1px]" aria-hidden="true" />
      )}
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Your lists"
        style={isDesktop && anchor ? { top: anchor.top, right: anchor.right } : undefined}
        className={
          isDesktop
            ? 'fixed z-[60] w-[26rem] max-h-[70vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl'
            : 'fixed inset-x-0 bottom-0 z-[61] max-h-[80vh] flex flex-col bg-white dark:bg-slate-900 rounded-t-3xl border-t border-slate-200 dark:border-slate-800 shadow-2xl pb-[env(safe-area-inset-bottom)]'
        }
      >
        {!isDesktop && <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden="true" />}

        <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">Your lists</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {collections.length === 1 ? '1 list' : `${collections.length} lists`} · pin favourites to the tab bar
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {collections.length > SEARCH_THRESHOLD && (
          <div className="px-4 pb-2">
            <label className="relative block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                autoFocus={isDesktop}
                placeholder="Search lists…"
                aria-label="Search lists"
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-100 dark:bg-slate-800/80 border border-transparent focus:border-blue-500 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
            </label>
          </div>
        )}

        <ul className="flex-1 overflow-y-auto overscroll-contain px-2 pb-2" role="listbox" aria-label="Lists">
          {visibleCollections.map(coll => {
            const isActive = isCustomMode && coll.id === activeCollectionId;
            const isPinned = pinnedCollectionIds.has(coll.id);
            const pct = coll.totalItems > 0 ? Math.round((coll.caughtItems / coll.totalItems) * 100) : 0;
            return (
              <li key={coll.id} role="option" aria-selected={isActive} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onSelectCollection(coll.id);
                    close();
                  }}
                  className={`flex-1 min-w-0 flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-950/50 ring-1 ring-blue-300 dark:ring-blue-800'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white dark:ring-slate-900 shadow-sm"
                    style={{ backgroundColor: coll.color || '#3b82f6' }}
                  />
                  <span className="flex-1 min-w-0">
                    <span className={`block truncate text-sm ${isActive ? 'font-bold text-blue-900 dark:text-blue-100' : 'font-semibold text-slate-800 dark:text-slate-200'}`}>
                      {coll.name}
                    </span>
                    <span className="mt-1 flex items-center gap-2">
                      <span className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <span
                          className="block h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: coll.color || '#3b82f6' }}
                        />
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {coll.caughtItems}/{coll.totalItems}
                      </span>
                    </span>
                  </span>
                  {isActive && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
                </button>
                {onTogglePin && (
                  <button
                    type="button"
                    onClick={() => onTogglePin(coll.id)}
                    className={`p-2 rounded-lg shrink-0 transition-colors cursor-pointer ${
                      isPinned
                        ? 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50'
                        : 'text-slate-300 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    title={isPinned ? 'Unpin from tab bar' : 'Pin to tab bar'}
                    aria-label={isPinned ? `Unpin ${coll.name} from tab bar` : `Pin ${coll.name} to tab bar`}
                    aria-pressed={isPinned}
                  >
                    <Pin className={`w-4 h-4 ${isPinned ? 'fill-current' : ''}`} />
                  </button>
                )}
              </li>
            );
          })}

          {collections.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No lists yet. Create one to track any group of Pokémon.
            </li>
          )}
          {collections.length > 0 && visibleCollections.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No list matches “{query.trim()}”.
            </li>
          )}
        </ul>

        <div className="flex items-center gap-2 px-3 py-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              close();
              onCreateCollection();
            }}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New list</span>
          </button>
          {onCustomizeTabs && (
            <button
              type="button"
              onClick={() => {
                close();
                onCustomizeTabs();
              }}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Customize tabs</span>
            </button>
          )}
        </div>
      </div>
    </>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (isOpen ? close() : setIsOpen(true))}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 active:scale-95 ${
          isHighlighted
            ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/25 ring-1 ring-blue-400/50'
            : 'bg-white dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800/80 shadow-xs'
        }`}
        title="Open your lists"
      >
        <Bookmark className={`w-4 h-4 ${isHighlighted ? 'text-white' : 'text-blue-500 dark:text-blue-400'}`} />
        <span>Lists</span>
        <span
          className={`text-[10px] font-mono px-1.5 rounded ${
            isHighlighted ? 'bg-blue-700/70 text-blue-100' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
          }`}
        >
          {collections.length}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''} ${isHighlighted ? 'text-blue-100' : 'text-slate-400'}`} />
      </button>
      {isOpen && createPortal(panel, document.body)}
    </>
  );
};
