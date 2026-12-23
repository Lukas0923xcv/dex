import React, { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { storage } from '../services/storage';
import { Pokemon } from '../types';

const GROUPS: Array<{ id: Pokemon['category']; label: string; match: (p: Pokemon) => boolean }> = [
  { id: 'mega', label: 'Megas / Primals', match: p => p.category === 'mega' || p.isMega },
  { id: 'dynamax', label: 'Dynamax Pokémon', match: p => p.category === 'dynamax' },
  { id: 'gigantamax', label: 'Gigantamax Pokémon', match: p => p.category === 'gigantamax' },
];

const DISMISS_KEY = 'pogo_list_update_dismissed_v1';

function loadDismissed(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(DISMISS_KEY) || '{}') || {}; } catch { return {}; }
}

/**
 * Lists keep a fixed set of Pokémon, so a list made to hold "all Megas" misses Megas released later.
 * When a list holds at least 80 % of a group (and 5 or more of it) but not all, offer to add the rest.
 */
export const ListUpdateNotice: React.FC = () => {
  const { activeCollection: list, pokemonList, collections, setCollectionItems, showToast } = useApp();
  const [dismissed, setDismissed] = useState(loadDismissed);
  const [busy, setBusy] = useState(false);

  const found = useMemo(() => {
    if (!list) return null;
    const ids = storage.getCollectionItemIds(list.id);
    if (ids.size === 0) return null; // rule-based list: already includes every released match
    for (const g of GROUPS) {
      const pool = pokemonList.filter(p => p.releasedInGo && g.match(p));
      const inList = pool.filter(p => ids.has(p.id)).length;
      if (inList >= 5 && inList < pool.length && inList >= pool.length * 0.8) {
        return { group: g, ids, missing: pool.filter(p => !ids.has(p.id)) };
      }
    }
    return null;
    // collections changes after items are saved, which re-reads the list's items
  }, [list, pokemonList, collections]);

  if (!list || !found) return null;
  const signature = found.missing.map(p => p.id).sort().join(',');
  if (dismissed[list.id] === signature) return null;

  const dismiss = () => {
    const next = { ...dismissed, [list.id]: signature };
    localStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    setDismissed(next);
  };

  const add = async () => {
    setBusy(true);
    try {
      await setCollectionItems(list.id, [...found.ids, ...found.missing.map(p => p.id)]);
      showToast({ message: `Added ${found.missing.length} to ${list.name}` });
    } finally {
      setBusy(false);
    }
  };

  const names = found.missing.map(p => p.name);
  const shown = names.length > 4 ? `${names.slice(0, 4).join(', ')} and ${names.length - 4} more` : names.join(', ');

  return (
    <div className="panel flex flex-wrap items-center gap-3 px-4 py-3 mb-3" role="status">
      <p className="flex-1 min-w-[220px] text-[14px]">
        <b className="font-semibold">{found.missing.length} released {found.group.label} {found.missing.length === 1 ? "isn't" : "aren't"} in this list:</b>{' '}
        <span className="text-ink-2">{shown}</span>
      </p>
      <button type="button" className="btn btn-primary btn-sm" onClick={add} disabled={busy}>
        <Plus className="w-4 h-4" />Add {found.missing.length === 1 ? 'it' : 'them'}
      </button>
      <button type="button" className="iconbtn !w-9 !h-9" onClick={dismiss} aria-label="Dismiss">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
