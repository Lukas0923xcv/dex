import React, { useMemo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { Pokemon } from '../types';
import { LIST_TYPE_LABELS, listTypeOf, useApp } from '../context/AppContext';
import { storage } from '../services/storage';
import { Sheet } from './ui';
import { Sprite } from './PokemonCard';

export const AddToListSheet: React.FC<{ pokemon: Pokemon | null; onClose: () => void }> = ({ pokemon, onClose }) => {
  const { collections, toggleCollectionItem, openStudio } = useApp();
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const lists = useMemo(() => collections.filter(c => !query || c.name.toLowerCase().includes(query)), [collections, query]);

  if (!pokemon) return null;
  return (
    <Sheet
      open
      onClose={onClose}
      size="sm"
      title={<span className="flex items-center gap-2"><Sprite pokemon={pokemon} shiny={false} className="w-8 h-8 object-contain" />Add {pokemon.name}</span>}
    >
      {collections.length > 6 && (
        <label className="field mb-3">
          <Search className="w-5 h-5" />
          <input data-autofocus type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search lists" aria-label="Search lists" />
        </label>
      )}
      {collections.length === 0 && <p className="text-ink-2 text-[14px] py-2">You have no lists yet.</p>}
      <div className="-mx-2">
        {lists.map(c => {
          const inList = storage.getCollectionItemIds(c.id).has(pokemon.id);
          const t = listTypeOf(c);
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={inList}
              onClick={() => toggleCollectionItem(c.id, pokemon.id)}
              className="w-full flex items-center gap-3 h-[52px] px-2 rounded-[10px] hover:bg-surface-2 text-left"
            >
              <span className="sq !w-3 !h-3" style={{ background: c.color }} />
              <span className="flex-1 min-w-0 truncate text-[15px] font-medium">{c.name}</span>
              {t !== 'normal' && <span className="tag">{LIST_TYPE_LABELS[t]}</span>}
              <span className={`ck !w-7 !h-7 ${inList ? 'on' : ''}`}><Check className="w-4 h-4" strokeWidth={3} /></span>
            </button>
          );
        })}
      </div>
      <button type="button" className="btn btn-ghost w-full mt-2 !text-accent-ink" onClick={() => { onClose(); openStudio('new'); }}>
        <Plus className="w-4 h-4" />New list
      </button>
    </Sheet>
  );
};
