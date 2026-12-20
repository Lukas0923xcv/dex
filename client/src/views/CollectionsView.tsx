import React, { useMemo, useState } from 'react';
import { ArrowUpDown, List, Pin, Plus, Search, X } from 'lucide-react';
import { CustomCollection } from '../types';
import { LIST_TYPE_LABELS, VIEW_META, listTypeOf, useApp } from '../context/AppContext';
import { EmptyState, Progress, ViewBadge } from '../components/ui';
import { ListSort, listPercent, sortLists } from '../components/Switcher';

const SORT_LABEL: Record<ListSort, string> = { recent: 'Recent', name: 'Name', progress: 'Progress' };
const NEXT_SORT: Record<ListSort, ListSort> = { recent: 'name', name: 'progress', progress: 'recent' };

/** Lists tab (phone) / all lists page: dex views, pinned lists, every list */
export const CollectionsView: React.FC = () => {
  const {
    presetViews, viewStats, collections, pinnedIds, mode, activeCollection, page, selectPreset, selectCollection,
    togglePin, isPinned, togglePinKey, openStudio, openViewsEditor
  } = useApp();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<ListSort>(() => (localStorage.getItem('pogo_list_sort_v1') as ListSort) || 'recent');
  const setSortSaved = (s: ListSort) => { localStorage.setItem('pogo_list_sort_v1', s); setSort(s); };

  const query = q.trim().toLowerCase();
  const views = presetViews.filter(v => !query || v.label.toLowerCase().includes(query));
  const matching = useMemo(
    () => collections.filter(c => !query || c.name.toLowerCase().includes(query) || (c.description || '').toLowerCase().includes(query)),
    [collections, query]
  );
  const pinned = sortLists(matching.filter(c => pinnedIds.has(c.id)), sort);
  const others = sortLists(matching.filter(c => !pinnedIds.has(c.id)), sort);
  const isCurrentView = (m: string) => page !== 'lists' && mode === m;

  const row = (c: CustomCollection) => {
    const t = listTypeOf(c);
    const current = mode === 'custom' && activeCollection?.id === c.id;
    return (
      <div key={c.id} className="flex items-center gap-3 min-h-[60px] border-b border-line last:border-0">
        <button type="button" className="flex-1 min-w-0 flex items-center gap-3 py-2 text-left" onClick={() => selectCollection(c.id)}>
          <span className="w-2.5 self-stretch my-1 rounded-full flex-none" style={{ background: c.color }} />
          <span className="flex-1 min-w-0">
            <span className={`block text-[16px] truncate ${current ? 'font-bold' : 'font-semibold'}`}>{c.name}</span>
            <span className="flex items-center gap-2 mt-1">
              <Progress value={listPercent(c)} color={c.color} thin className="w-[72px]" />
              <span className="tnum text-[13px] text-ink-2">{c.caughtItems}/{c.totalItems}</span>
              {t !== 'normal' && <span className="tag">{LIST_TYPE_LABELS[t]}</span>}
            </span>
          </span>
        </button>
        <button
          type="button"
          className={`iconbtn ${pinnedIds.has(c.id) ? '!text-accent-ink' : ''}`}
          aria-pressed={pinnedIds.has(c.id)}
          aria-label={pinnedIds.has(c.id) ? `Unpin ${c.name}` : `Pin ${c.name}`}
          onClick={() => togglePin(c.id)}
        >
          <Pin className={`w-[18px] h-[18px] ${pinnedIds.has(c.id) ? 'fill-current' : ''}`} />
        </button>
      </div>
    );
  };

  return (
    <div className="px-4 lg:px-8 pt-[max(16px,env(safe-area-inset-top))] lg:pt-7 pb-6 max-w-[880px]">
      <header className="flex items-center gap-3 mb-4">
        <h1 className="dsp text-[28px] lg:text-[32px] leading-[36px] font-bold flex-1">Collections</h1>
        {collections.length > 0 && (
          <button type="button" className="btn btn-primary" onClick={() => openStudio('new')}><Plus className="w-4 h-4" />New list</button>
        )}
      </header>

      {collections.length > 0 && (
        <label className="field mb-5">
          <Search className="w-5 h-5" />
          <input
            type="search"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder={`Search ${presetViews.length} views and ${collections.length} lists`}
            aria-label="Search views and lists"
          />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="p-1"><X className="w-4 h-4" /></button>}
        </label>
      )}

      {views.length > 0 && (
        <section className="mb-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="cap">Dex views</h2>
            <button type="button" className="text-[13px] font-medium text-ink-2 hover:text-ink h-8" onClick={openViewsEditor}>Reorder pinned</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {views.map(v => {
              const st = viewStats[v.mode];
              const current = isCurrentView(v.mode);
              return (
                <div key={v.mode} className="relative">
                  <button
                    type="button"
                    onClick={() => selectPreset(v.mode)}
                    className="vcard w-full"
                    style={{ '--vc': VIEW_META[v.mode].color } as React.CSSProperties}
                    aria-current={current ? 'page' : undefined}
                  >
                    <span className="flex items-center gap-2 mb-2 pr-7">
                      <ViewBadge color={VIEW_META[v.mode].color} icon={VIEW_META[v.mode].icon} />
                      <span className="flex-1 min-w-0 font-semibold text-[15px] truncate">{v.label}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <Progress value={st.percentage} color={VIEW_META[v.mode].color} thin className="flex-1" />
                      <span className="tnum text-[12px] font-semibold">{st.percentage}%</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`absolute top-1.5 right-1.5 w-8 h-8 grid place-items-center rounded-[8px] hover:bg-surface-3 ${isPinned(`preset:${v.mode}`) ? 'text-ink' : 'text-ink-3'}`}
                    aria-pressed={isPinned(`preset:${v.mode}`)}
                    aria-label={isPinned(`preset:${v.mode}`) ? `Unpin ${v.label}` : `Pin ${v.label}`}
                    onClick={() => togglePinKey(`preset:${v.mode}`)}
                  >
                    <Pin className={`w-4 h-4 ${isPinned(`preset:${v.mode}`) ? 'fill-current' : ''}`} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {collections.length === 0 ? (
        <EmptyState
          icon={<List className="w-7 h-7" />}
          title="No lists yet"
          body="Group Pokémon for a goal: a PvP team, a trade wishlist, a type set."
        >
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary" onClick={() => openStudio('new')}><Plus className="w-4 h-4" />New list</button>
            <button type="button" className="btn btn-secondary" onClick={() => openStudio('import')}>Import JSON</button>
          </div>
        </EmptyState>
      ) : (
        <>
          {pinned.length > 0 && (
            <section className="mb-6">
              <h2 className="cap mb-1">Pinned</h2>
              <div>{pinned.map(row)}</div>
            </section>
          )}
          <section>
            <div className="flex items-center justify-between mb-1">
              <h2 className="cap">All lists · {others.length}</h2>
              <button type="button" className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2 hover:text-ink h-9" onClick={() => setSortSaved(NEXT_SORT[sort])} aria-label={`Sort lists: ${SORT_LABEL[sort]}`}>
                <ArrowUpDown className="w-4 h-4" />{SORT_LABEL[sort]}
              </button>
            </div>
            <div>{others.map(row)}</div>
            {matching.length === 0 && <p className="text-ink-2 text-[14px] py-6 text-center">No list matches “{q}”.</p>}
          </section>
        </>
      )}
    </div>
  );
};
