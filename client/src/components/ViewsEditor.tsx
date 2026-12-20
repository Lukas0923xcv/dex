import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Pin } from 'lucide-react';
import { DashboardTabConfig } from '../types';
import { PRESET_LABELS, VIEW_META, useApp } from '../context/AppContext';
import { PRESET_MODES, PresetMode } from '../utils/viewPools';
import { Sheet, ViewBadge } from './ui';

/**
 * Pin, unpin and reorder built-in views and lists in one place.
 * Pinned items show in the sidebar and on the dashboard in this order.
 */
export const ViewsEditor: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { dashboardTabs, saveDashboardTabs, collections } = useApp();

  const build = (): DashboardTabConfig[] => {
    const out = dashboardTabs.filter(t =>
      (t.type === 'preset' && (PRESET_MODES as string[]).includes(t.id)) ||
      (t.type === 'custom' && t.collectionId && collections.some(c => c.id === t.collectionId))
    );
    for (const m of PRESET_MODES) {
      if (!out.some(t => t.id === m)) out.push({ id: m, label: PRESET_LABELS[m], type: 'preset', visible: false });
    }
    for (const c of collections) {
      if (!out.some(t => t.collectionId === c.id)) out.push({ id: `custom:${c.id}`, label: c.name, type: 'custom', collectionId: c.id, visible: false, color: c.color });
    }
    // Pinned first, keeping their order, then the rest
    return [...out.filter(t => t.visible), ...out.filter(t => !t.visible)];
  };

  const [draft, setDraft] = useState<DashboardTabConfig[]>(build);
  useEffect(() => { if (open) setDraft(build()); }, [open, dashboardTabs, collections]);

  const pinnedCount = draft.filter(t => t.visible).length;

  const move = (i: number, d: -1 | 1) => setDraft(prev => {
    const j = i + d;
    if (j < 0 || j >= pinnedCount) return prev;
    const next = [...prev];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  const toggle = (id: string) => setDraft(prev => {
    const t = prev.find(x => x.id === id)!;
    const rest = prev.filter(x => x.id !== id);
    const pinned = rest.filter(x => x.visible);
    const unpinned = rest.filter(x => !x.visible);
    return t.visible
      ? [...pinned, { ...t, visible: false }, ...unpinned]
      : [...pinned, { ...t, visible: true }, ...unpinned];
  });

  const save = () => {
    saveDashboardTabs(draft);
    onClose();
  };

  const labelOf = (t: DashboardTabConfig) =>
    t.type === 'preset' ? PRESET_LABELS[t.id as PresetMode] : collections.find(c => c.id === t.collectionId)?.name || t.label;

  const row = (t: DashboardTabConfig, i: number) => {
    const label = labelOf(t);
    const meta = t.type === 'preset' ? VIEW_META[t.id as PresetMode] : null;
    const color = meta?.color || collections.find(c => c.id === t.collectionId)?.color || t.color || '#888';
    return (
      <div key={t.id} className="flex items-center gap-2 h-[52px] px-1 border-b border-line last:border-0">
        <ViewBadge color={color} icon={meta?.icon} />
        <span className={`flex-1 min-w-0 truncate text-[15px] font-medium ${t.visible ? '' : 'text-ink-2'}`}>{label}</span>
        {t.visible && (
          <>
            <button type="button" className="iconbtn !w-9 !h-9" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${label} up`}><ArrowUp className="w-4 h-4" /></button>
            <button type="button" className="iconbtn !w-9 !h-9" onClick={() => move(i, 1)} disabled={i === pinnedCount - 1} aria-label={`Move ${label} down`}><ArrowDown className="w-4 h-4" /></button>
          </>
        )}
        <button
          type="button"
          className={`iconbtn !w-9 !h-9 ${t.visible ? '!text-accent-ink' : ''}`}
          aria-pressed={t.visible}
          onClick={() => toggle(t.id)}
          aria-label={t.visible ? `Unpin ${label}` : `Pin ${label}`}
        >
          <Pin className={`w-4 h-4 ${t.visible ? 'fill-current' : ''}`} />
        </button>
      </div>
    );
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Pinned views & lists"
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-secondary flex-1 lg:flex-none" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary flex-1 lg:flex-none" onClick={save}>Save</button>
        </>
      }
    >
      <p className="text-[14px] text-ink-2 mb-3">Pinned items show in the sidebar and on the dashboard, in this order. Everything stays reachable with search (Ctrl K).</p>
      <h3 className="cap mb-1">Pinned · {pinnedCount}</h3>
      <div className="-mx-1 mb-4">
        {draft.slice(0, pinnedCount).map((t, i) => row(t, i))}
        {pinnedCount === 0 && <p className="text-[14px] text-ink-2 py-3 px-1">Nothing pinned.</p>}
      </div>
      <h3 className="cap mb-1">Not pinned</h3>
      <div className="-mx-1">
        {draft.slice(pinnedCount).map((t, i) => row(t, pinnedCount + i))}
      </div>
    </Sheet>
  );
};
