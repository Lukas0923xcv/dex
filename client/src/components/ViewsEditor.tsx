import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react';
import { DashboardTabConfig } from '../types';
import { PRESET_LABELS, useApp } from '../context/AppContext';
import { PresetMode } from '../utils/viewPools';
import { Sheet } from './ui';

/** Reorder and hide the built-in dex views (sidebar, Lists tab, switcher) */
export const ViewsEditor: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { presetViews, dashboardTabs, saveDashboardTabs, viewStats } = useApp();
  const [draft, setDraft] = useState(presetViews);
  useEffect(() => { if (open) setDraft(presetViews); }, [open, presetViews]);

  const move = (i: number, d: -1 | 1) => setDraft(prev => {
    const j = i + d;
    if (j < 0 || j >= prev.length) return prev;
    const next = [...prev];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  const visibleCount = draft.filter(v => v.visible).length;

  const save = () => {
    const custom = dashboardTabs.filter(t => t.type === 'custom');
    const presets: DashboardTabConfig[] = draft.map(v => {
      const existing = dashboardTabs.find(t => t.id === v.mode);
      return { ...(existing || { id: v.mode, label: PRESET_LABELS[v.mode as PresetMode], type: 'preset' as const }), visible: v.visible };
    });
    saveDashboardTabs([...presets, ...custom]);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Reorder & hide views"
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-secondary flex-1 lg:flex-none" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary flex-1 lg:flex-none" onClick={save}>Save</button>
        </>
      }
    >
      <p className="text-[14px] text-ink-2 mb-3">Hidden views stay reachable from search in the switcher.</p>
      <div className="-mx-1">
        {draft.map((v, i) => (
          <div key={v.mode} className="flex items-center gap-1 h-[52px] px-1 border-b border-line last:border-0">
            <span className={`flex-1 text-[15px] font-medium ${v.visible ? '' : 'text-ink-3 line-through'}`}>{v.label}</span>
            <span className="tnum text-[12px] text-ink-2 w-10 text-right mr-1">{viewStats[v.mode].percentage}%</span>
            <button type="button" className="iconbtn !w-10 !h-10" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${v.label} up`}><ArrowUp className="w-4 h-4" /></button>
            <button type="button" className="iconbtn !w-10 !h-10" onClick={() => move(i, 1)} disabled={i === draft.length - 1} aria-label={`Move ${v.label} down`}><ArrowDown className="w-4 h-4" /></button>
            <button
              type="button"
              className="iconbtn !w-10 !h-10"
              aria-pressed={v.visible}
              disabled={v.visible && visibleCount <= 1}
              onClick={() => setDraft(prev => prev.map(x => (x.mode === v.mode ? { ...x, visible: !x.visible } : x)))}
              aria-label={v.visible ? `Hide ${v.label}` : `Show ${v.label}`}
            >
              {v.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>
          </div>
        ))}
      </div>
    </Sheet>
  );
};
