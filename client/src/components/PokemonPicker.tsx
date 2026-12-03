import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { CustomCollection, Pokemon } from '../types';
import { PickerTarget, useApp } from '../context/AppContext';
import { storage } from '../services/storage';
import { isPokemonInRegion } from '../utils/regions';
import { REGIONS } from './FilterPanel';
import { Sheet, dexNo, fmt, typeVars } from './ui';
import { Sprite, splitName } from './PokemonCard';

type Category = 'all' | 'standard' | 'form' | 'mega' | 'dynamax' | 'gigantamax' | 'costume' | 'shadow';

const CATEGORIES: Array<{ id: Category; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'standard', label: 'Species' },
  { id: 'form', label: 'Forms' },
  { id: 'mega', label: 'Mega' },
  { id: 'dynamax', label: 'Dynamax' },
  { id: 'gigantamax', label: 'Gigantamax' },
  { id: 'costume', label: 'Costumes' },
  { id: 'shadow', label: 'Has shadow' },
];

const CATEGORY_RANK: Record<string, number> = { standard: 0, form: 1, mega: 2, dynamax: 3, gigantamax: 4, costume: 5 };

function defaultCategory(type?: string): Category {
  if (type === 'mega' || type === 'dynamax' || type === 'gigantamax') return type;
  if (type === 'event') return 'costume';
  if (type === 'shadow' || type === 'purified') return 'shadow';
  return 'all';
}

/** What an empty list of this type shows by default (mirrors the dex logic) */
function defaultIdsFor(c: CustomCollection, all: Pokemon[]): string[] {
  let list = all;
  if (c.categoryType === 'mega') list = list.filter(p => p.category === 'mega' || p.isMega);
  else if (c.categoryType === 'dynamax' || c.categoryType === 'gigantamax') list = list.filter(p => p.category === c.categoryType);
  else if (c.categoryType === 'event') list = list.filter(p => p.category === 'costume' || p.isCostume);
  else if (c.categoryType === 'shadow' || c.categoryType === 'purified') list = list.filter(p => p.hasShadow && (p.category === 'standard' || (c.variantMode !== 'single' && p.category === 'form')));
  else if (c.variantMode === 'single') list = list.filter(p => p.category === 'standard');
  else list = list.filter(p => p.category === 'standard' || p.category === 'form' || p.isForm);
  if (c.trackShiny) list = list.filter(p => p.hasShiny);
  return list.map(p => p.id);
}

/** Choose which Pokémon belong to a list (existing list or Studio draft) */
export const PokemonPicker: React.FC<{ target: PickerTarget | null; onClose: () => void }> = ({ target, onClose }) => {
  const { pokemonList, setCollectionItems, showToast, isWide } = useApp();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category>('all');
  const [region, setRegion] = useState<number | 'all'>('all');
  const [onlySelected, setOnlySelected] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    setQ('');
    setRegion('all');
    setOnlySelected(false);
    if (target.kind === 'collection') {
      const ids = storage.getCollectionItemIds(target.collection.id);
      setSelected(new Set(ids.size > 0 ? ids : defaultIdsFor(target.collection, pokemonList)));
      setCat(defaultCategory(target.collection.categoryType));
    } else {
      setSelected(new Set(target.ids));
      setCat(defaultCategory(target.categoryType));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const shown = useMemo(() => {
    let list = pokemonList;
    if (onlySelected) list = list.filter(p => selected.has(p.id));
    if (cat === 'shadow') list = list.filter(p => p.hasShadow);
    else if (cat === 'mega') list = list.filter(p => p.category === 'mega' || p.isMega);
    else if (cat === 'form') list = list.filter(p => p.category === 'form');
    else if (cat === 'costume') list = list.filter(p => p.category === 'costume' || p.isCostume);
    else if (cat !== 'all') list = list.filter(p => p.category === cat);
    if (region !== 'all') list = list.filter(p => isPokemonInRegion(p, region));
    const query = q.trim().toLowerCase();
    if (query) {
      const nr = parseInt(query, 10);
      list = list.filter(p => (!isNaN(nr) && p.dexNr === nr) || p.name.toLowerCase().includes(query));
    }
    // Within a species: the base Pokémon first, then forms, Megas, Max and costumes
    return [...list].sort((a, b) => a.dexNr - b.dexNr || (CATEGORY_RANK[a.category] ?? 9) - (CATEGORY_RANK[b.category] ?? 9));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pokemonList, cat, region, q, onlySelected]);

  if (!target) return null;
  const title = target.kind === 'collection' ? `Pokémon in ${target.collection.name}` : 'Choose Pokémon';
  const allShownSelected = shown.length > 0 && shown.every(p => selected.has(p.id));

  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const toggleShown = () => setSelected(prev => {
    const next = new Set(prev);
    if (allShownSelected) shown.forEach(p => next.delete(p.id));
    else shown.forEach(p => next.add(p.id));
    return next;
  });

  const save = async () => {
    const ids = pokemonList.filter(p => selected.has(p.id)).map(p => p.id);
    if (target.kind === 'draft') {
      target.onSave(ids);
      onClose();
      return;
    }
    try {
      setSaving(true);
      await setCollectionItems(target.collection.id, ids);
      showToast({ message: `${target.collection.name}: ${fmt(ids.length)} Pokémon` });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      size="xl"
      bodyClassName="px-5 pb-4"
      footer={
        <>
          <span className="hidden lg:flex items-center mr-auto text-[14px] text-ink-2"><b className="tnum text-ink mr-1">{fmt(selected.size)}</b> selected</span>
          <button type="button" className="btn btn-secondary flex-1 lg:flex-none" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary flex-1 lg:flex-none" onClick={save} disabled={saving}>
            {saving ? <span className="spin" /> : <Check className="w-4 h-4" />}
            Save {fmt(selected.size)}
          </button>
        </>
      }
    >
      <div className="sticky top-0 z-10 bg-[var(--sheet)] pb-3 space-y-2">
        <div className="flex gap-2">
          <label className="field flex-1">
            <Search className="w-5 h-5" />
            <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Name or dex number" aria-label="Search Pokémon" />
          </label>
          <select
            className="btn btn-outline appearance-none bg-transparent !px-3 max-w-[130px]"
            value={String(region)}
            onChange={e => setRegion(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            aria-label="Region"
          >
            {REGIONS.map(r => <option key={String(r.id)} value={String(r.id)}>{r.label}</option>)}
          </select>
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {CATEGORIES.map(c => (
            <button key={c.id} type="button" className="chip sm" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-[13px]">
          <span className="text-ink-2"><b className="tnum text-ink">{fmt(selected.size)}</b> selected · {fmt(shown.length)} shown</span>
          <button type="button" className="ml-auto font-semibold text-accent-ink h-8" onClick={toggleShown} disabled={shown.length === 0}>
            {allShownSelected ? 'Deselect shown' : 'Select shown'}
          </button>
          <button type="button" className="font-semibold text-ink-2 h-8" aria-pressed={onlySelected} onClick={() => setOnlySelected(o => !o)}>
            {onlySelected ? 'Show all' : 'Only selected'}
          </button>
        </div>
      </div>

      <div className={`grid gap-1.5 ${isWide ? 'grid-cols-[repeat(auto-fill,minmax(104px,1fr))]' : 'grid-cols-4'}`}>
        {shown.map(p => {
          const on = selected.has(p.id);
          const [name, form] = splitName(p.name);
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(p.id)}
              className={`pcard !pt-5 ${on ? 'is-c' : ''}`}
              style={typeVars(p.type1, p.type2)}
              title={p.name}
            >
              <span className="cn">{dexNo(p.dexNr)}</span>
              <span className="cb"><Check className="w-3 h-3" strokeWidth={3} /></span>
              <span className="well !w-12 !h-12"><Sprite pokemon={p} shiny={false} className="sprite !w-10 !h-10" /></span>
              <span className="nm !text-[11px]">{name}</span>
              {form && <span className="fm">{form}</span>}
            </button>
          );
        })}
      </div>
      {shown.length === 0 && <p className="text-center text-ink-2 py-10">No Pokémon match.</p>}
    </Sheet>
  );
};
