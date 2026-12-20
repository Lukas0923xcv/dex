import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CornerDownLeft, Pin, Plus, Search } from 'lucide-react';
import { CustomCollection } from '../types';
import { LIST_TYPE_LABELS, VIEW_META, listTypeOf, useApp } from '../context/AppContext';
import { Sheet, Progress, ViewBadge } from './ui';
import { MOD_KEY } from './Sidebar';

export const listPercent = (c: CustomCollection) => (c.totalItems > 0 ? Math.round((c.caughtItems / c.totalItems) * 100) : 0);

export type ListSort = 'recent' | 'name' | 'progress';

export function sortLists(lists: CustomCollection[], sort: ListSort): CustomCollection[] {
  const out = [...lists];
  if (sort === 'name') out.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === 'progress') out.sort((a, b) => listPercent(b) - listPercent(a) || a.name.localeCompare(b.name));
  else out.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  return out;
}

const matches = (text: string, q: string) => text.toLowerCase().includes(q);

/** Desktop command palette for dex views and lists (⌘K). Also usable on phones. */
export const Switcher: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { presetViews, viewStats, collections, pinnedIds, mode, activeCollection, selectPreset, selectCollection, togglePin, togglePinKey, openStudio } = useApp();
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [cursor, setCursor] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open) { setQ(''); setTypeFilter('all'); setCursor(0); } }, [open]);

  const query = q.trim().toLowerCase();
  const views = presetViews.filter(v => !query || matches(v.label, query));
  const typesPresent = useMemo(() => {
    const set = new Set(collections.map(listTypeOf));
    return ['shiny', 'lucky', 'shadow', 'purified', 'mega', 'dynamax', 'gigantamax', 'event'].filter(t => set.has(t));
  }, [collections]);

  const lists = useMemo(() => {
    let out = collections.filter(c => !query || matches(c.name, query) || matches(c.description || '', query));
    if (typeFilter === 'pinned') out = out.filter(c => pinnedIds.has(c.id));
    else if (typeFilter !== 'all') out = out.filter(c => listTypeOf(c) === typeFilter);
    // Pinned first, then most recent
    return [...sortLists(out.filter(c => pinnedIds.has(c.id)), 'recent'), ...sortLists(out.filter(c => !pinnedIds.has(c.id)), 'recent')];
  }, [collections, query, typeFilter, pinnedIds]);

  // Keyboard list: views (when searching) then lists
  const items = useMemo(() => [
    ...(query ? views.map(v => ({ kind: 'view' as const, id: v.mode })) : []),
    ...lists.map(c => ({ kind: 'list' as const, id: c.id })),
  ], [query, views, lists]);

  useEffect(() => { setCursor(0); }, [query, typeFilter]);
  useEffect(() => {
    listRef.current?.querySelector('[data-cursor="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  const openItem = (it: { kind: 'view' | 'list'; id: string }) => {
    if (it.kind === 'view') selectPreset(it.id as any);
    else selectCollection(it.id);
    onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => Math.min(items.length - 1, c + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => Math.max(0, c - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); const it = items[cursor]; if (it) openItem(it); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      const it = items[cursor];
      if (it) togglePinKey(it.kind === 'list' ? `list:${it.id}` : `preset:${it.id}`);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} bare size="lg" top ariaLabel="Switch view or list" bodyClassName="">
      <div onKeyDown={onKeyDown}>
        <div className="flex items-center gap-3 px-5 h-[60px] border-b border-line">
          <Search className="w-5 h-5 text-ink-2 flex-none" />
          <input
            data-autofocus
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder={`Search ${presetViews.length} views and ${collections.length} lists`}
            className="flex-1 min-w-0 bg-transparent outline-none text-[17px]"
            aria-label="Search views and lists"
          />
          <button type="button" className="kbd hover:text-ink" onClick={onClose}>esc</button>
        </div>

        <div ref={listRef} className="max-h-[min(62vh,560px)] overflow-y-auto">
          {views.length > 0 && (
            <div className="px-4 pt-4">
              <div className="cap px-1 mb-2">Dex views</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {views.map(v => {
                  const idx = items.findIndex(i => i.kind === 'view' && i.id === v.mode);
                  const current = mode === v.mode;
                  return (
                    <button
                      key={v.mode}
                      type="button"
                      data-cursor={idx === cursor && idx >= 0}
                      onClick={() => openItem({ kind: 'view', id: v.mode })}
                      className={`flex items-center gap-2 h-10 pl-2 pr-3 rounded-[10px] border text-left text-[14px] font-medium ${current ? 'border-accent bg-accent-soft' : idx === cursor && idx >= 0 ? 'border-line-strong bg-surface-2' : 'border-line hover:bg-surface-2'} ${v.visible ? '' : 'opacity-70'}`}
                    >
                      <ViewBadge color={VIEW_META[v.mode].color} icon={VIEW_META[v.mode].icon} />
                      <span className="flex-1 truncate">{v.label}</span>
                      <span className="tnum text-[12px] text-ink-2">{viewStats[v.mode].percentage}%</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="px-4 pt-4 pb-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="cap px-1 mr-1">Lists · {lists.length} {query || typeFilter !== 'all' ? 'match' : ''}</span>
              {collections.length > 0 && (['all', 'pinned', ...typesPresent]).map(t => (
                <button key={t} type="button" className="chip sm" aria-pressed={typeFilter === t} onClick={() => setTypeFilter(t)}>
                  {t === 'all' ? 'All' : t === 'pinned' ? 'Pinned' : LIST_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>
          <div className="px-2 pb-3" role="listbox" aria-label="Lists">
            {lists.length === 0 && (
              <p className="px-3 py-6 text-center text-ink-2 text-[14px]">
                {collections.length === 0 ? 'No lists yet. Create one in the Collection Studio.' : 'No list matches.'}
              </p>
            )}
            {lists.map(c => {
              const idx = items.findIndex(i => i.kind === 'list' && i.id === c.id);
              const active = idx === cursor;
              const t = listTypeOf(c);
              return (
                <div
                  key={c.id}
                  role="option"
                  aria-selected={active}
                  data-cursor={active}
                  onMouseEnter={() => setCursor(idx)}
                  className={`flex items-center gap-3 h-11 pl-3 pr-2 rounded-[10px] cursor-pointer ${active ? 'bg-surface-2' : ''}`}
                  onClick={() => openItem({ kind: 'list', id: c.id })}
                >
                  <span className="sq" style={{ background: c.color }} />
                  <span className={`flex-1 min-w-0 truncate text-[15px] ${activeCollection?.id === c.id && mode === 'custom' ? 'font-semibold' : 'font-medium'}`}>{c.name}</span>
                  {t !== 'normal' && <span className="tag">{LIST_TYPE_LABELS[t]}</span>}
                  <Progress value={listPercent(c)} color={c.color} thin className="w-16 hidden sm:block" />
                  <span className="tnum text-[13px] text-ink-2 w-14 text-right">{c.caughtItems}/{c.totalItems}</span>
                  <button
                    type="button"
                    className={`grid place-items-center w-8 h-8 rounded-lg hover:bg-surface-3 ${pinnedIds.has(c.id) ? 'text-accent-ink' : 'text-ink-3'}`}
                    aria-label={pinnedIds.has(c.id) ? `Unpin ${c.name}` : `Pin ${c.name}`}
                    aria-pressed={pinnedIds.has(c.id)}
                    onClick={e => { e.stopPropagation(); togglePin(c.id); }}
                  >
                    <Pin className={`w-4 h-4 ${pinnedIds.has(c.id) ? 'fill-current' : ''}`} />
                  </button>
                  <span className={`kbd ${active ? '' : 'invisible'}`} aria-hidden="true"><CornerDownLeft className="w-3 h-3" /></span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-4 px-5 h-12 border-t border-line text-[13px] text-ink-2">
          <span className="hidden sm:flex items-center gap-1.5"><span className="kbd"><ArrowUp className="w-3 h-3" /></span><span className="kbd"><ArrowDown className="w-3 h-3" /></span>move</span>
          <span className="hidden sm:flex items-center gap-1.5"><span className="kbd"><CornerDownLeft className="w-3 h-3" /></span>open</span>
          <span className="hidden sm:flex items-center gap-1.5"><span className="kbd">{MOD_KEY}</span><span className="kbd">P</span>pin</span>
          <button type="button" className="ml-auto flex items-center gap-1.5 font-medium text-ink hover:text-accent-ink" onClick={() => { onClose(); openStudio('new'); }}>
            <Plus className="w-4 h-4" />New list
          </button>
        </div>
      </div>
    </Sheet>
  );
};
