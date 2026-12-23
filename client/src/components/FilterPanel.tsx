import React from 'react';
import { X } from 'lucide-react';
import { AvailabilityFilterType, FilterState, SortOption } from '../types';
import { useApp } from '../context/AppContext';
import { INITIAL_FILTERS } from '../hooks/useDex';
import { Segmented, Sheet, Toggle, fmt, typeClass } from './ui';

export const REGIONS: Array<{ id: number | 'all'; label: string }> = [
  { id: 'all', label: 'All regions' },
  { id: 1, label: 'Kanto' },
  { id: 2, label: 'Johto' },
  { id: 3, label: 'Hoenn' },
  { id: 4, label: 'Sinnoh' },
  { id: 5, label: 'Unova' },
  { id: 6, label: 'Kalos' },
  { id: 7, label: 'Alola' },
  { id: 8, label: 'Galar' },
  { id: 85, label: 'Hisui' },
  { id: 9, label: 'Paldea' },
  { id: 0, label: 'Unknown' },
];

export const regionLabel = (id: number | 'all') => REGIONS.find(r => r.id === id)?.label || 'All regions';

export const AVAILABILITY: Array<{ id: AvailabilityFilterType; label: string }> = [
  { id: 'wild', label: 'Wild' },
  { id: 'raid', label: 'Raids' },
  { id: 'egg', label: 'Eggs' },
  { id: 'research', label: 'Research' },
  { id: 'event', label: 'Event-only' },
  { id: 'regional', label: 'Regional' },
  { id: 'biome', label: 'Biome' },
  { id: 'evolution', label: 'Evolution only' },
  { id: 'costume', label: 'Costume' },
  { id: 'special', label: 'Special' },
];

export const TYPES = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];

export const SORTS: Array<{ id: SortOption; label: string; short: string }> = [
  { id: 'dexAsc', label: 'Dex number', short: 'Dex no.' },
  { id: 'dexDesc', label: 'Dex number, high first', short: 'Dex ↓' },
  { id: 'nameAsc', label: 'Name', short: 'Name' },
  { id: 'typeAsc', label: 'Type', short: 'Type' },
  { id: 'regionAsc', label: 'Region', short: 'Region' },
];

/** Which of the "Show only" toggles make sense in the current view */
export function useToggleOptions() {
  const { mode, activeCollection } = useApp();
  const isList = mode === 'custom';
  const listMulti = isList && (activeCollection?.variantMode !== 'single');
  return {
    shiny: mode !== 'shiny' && !(isList && activeCollection?.trackShiny),
    shadow: mode !== 'shadow' && !(isList && activeCollection?.categoryType === 'shadow'),
    gender: mode === 'form' || listMulti,
    baseForms: mode === 'shiny' || mode === 'shadow' || listMulti,
    includeBase: mode === 'form',
  };
}

/** Active secondary filters as removable chips (shown above the grid) */
export function useActiveFilterChips(): Array<{ key: string; label: string; clear: (f: FilterState) => FilterState }> {
  const { filters } = useApp();
  const opts = useToggleOptions();
  const chips: Array<{ key: string; label: string; clear: (f: FilterState) => FilterState }> = [];
  for (const a of filters.availability) {
    chips.push({ key: `a-${a}`, label: AVAILABILITY.find(x => x.id === a)?.label || a, clear: f => ({ ...f, availability: f.availability.filter(x => x !== a) }) });
  }
  for (const t of filters.types) {
    chips.push({ key: `t-${t}`, label: t, clear: f => ({ ...f, types: f.types.filter(x => x !== t) }) });
  }
  if (opts.shiny && filters.shinyOnly) chips.push({ key: 'shiny', label: 'Shiny available', clear: f => ({ ...f, shinyOnly: false }) });
  if (opts.shadow && filters.shadowOnly) chips.push({ key: 'shadow', label: 'Shadow available', clear: f => ({ ...f, shadowOnly: false }) });
  if (opts.gender && filters.showGenderTracking) chips.push({ key: 'gender', label: 'Gender differences', clear: f => ({ ...f, showGenderTracking: false }) });
  if (opts.baseForms && filters.baseFormsOnly) chips.push({ key: 'base', label: 'Base forms only', clear: f => ({ ...f, baseFormsOnly: false }) });
  return chips;
}

export function useFilterCount(includeSort: boolean): number {
  const { filters } = useApp();
  return useActiveFilterChips().length + (includeSort && filters.sortBy !== 'dexAsc' ? 1 : 0);
}

export function resetSecondaryFilters(f: FilterState): FilterState {
  return {
    ...f,
    availability: [],
    types: [],
    shinyOnly: false,
    shadowOnly: false,
    showGenderTracking: false,
    baseFormsOnly: false,
    includeBaseInForms: INITIAL_FILTERS.includeBaseInForms,
    sortBy: 'dexAsc',
  };
}

const ToggleRow: React.FC<{ label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, hint, checked, onChange }) => (
  <div className="flex items-center gap-3 min-h-[52px]">
    <div className="flex-1 min-w-0">
      <div className="text-[15px] font-medium">{label}</div>
      {hint && <div className="text-[12px] text-ink-2">{hint}</div>}
    </div>
    <Toggle checked={checked} onChange={onChange} label={label} />
  </div>
);

export const FilterContent: React.FC<{ showSort: boolean; showRegion: boolean }> = ({ showSort, showRegion }) => {
  const { filters, setFilters } = useApp();
  const opts = useToggleOptions();
  const set = (partial: Partial<FilterState>) => setFilters(f => ({ ...f, ...partial }));
  const toggleIn = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);

  return (
    <div className="space-y-5">
      {showSort && (
        <section>
          <h3 className="lbl">Sort by</h3>
          <Segmented<SortOption>
            ariaLabel="Sort by"
            value={filters.sortBy === 'dexDesc' ? 'dexAsc' : filters.sortBy}
            onChange={v => set({ sortBy: v })}
            options={[{ value: 'dexAsc', label: 'Dex no.' }, { value: 'nameAsc', label: 'Name' }, { value: 'typeAsc', label: 'Type' }]}
          />
        </section>
      )}

      {showRegion && (
        <section>
          <h3 className="lbl">Region</h3>
          <div className="flex flex-wrap gap-2">
            {REGIONS.map(r => (
              <button key={String(r.id)} type="button" className="chip" aria-pressed={filters.generation === r.id} onClick={() => set({ generation: r.id })}>
                {r.label}
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className="lbl">How to get it</h3>
        <div className="flex flex-wrap gap-2">
          {AVAILABILITY.map(a => (
            <button key={a.id} type="button" className="chip" aria-pressed={filters.availability.includes(a.id)} onClick={() => set({ availability: toggleIn(filters.availability, a.id) })}>
              {a.label}
            </button>
          ))}
        </div>
      </section>

      {(opts.shiny || opts.shadow || opts.gender || opts.baseForms || opts.includeBase) && (
        <section>
          <h3 className="lbl !mb-0">Show only</h3>
          {opts.shiny && <ToggleRow label="Shiny available" checked={Boolean(filters.shinyOnly)} onChange={v => set({ shinyOnly: v })} />}
          {opts.shadow && <ToggleRow label="Shadow available" checked={Boolean(filters.shadowOnly)} onChange={v => set({ shadowOnly: v })} />}
          {opts.gender && <ToggleRow label="Gender differences" hint="Show ♂ / ♀ forms as their own entries" checked={Boolean(filters.showGenderTracking)} onChange={v => set({ showGenderTracking: v })} />}
          {opts.baseForms && <ToggleRow label="Base forms only" hint="Hides Megas, regional forms and costumes" checked={Boolean(filters.baseFormsOnly)} onChange={v => set({ baseFormsOnly: v })} />}
          {opts.includeBase && <ToggleRow label="Include base forms" hint="Show the regular form next to regional forms" checked={filters.includeBaseInForms !== false} onChange={v => set({ includeBaseInForms: v })} />}
        </section>
      )}

      <section>
        <h3 className="lbl">Type</h3>
        <div className="flex flex-wrap gap-2">
          {TYPES.map(t => (
            <button key={t} type="button" className="chip" aria-pressed={filters.types.includes(t)} onClick={() => set({ types: toggleIn(filters.types, t) })}>
              <span className={`pip ${typeClass(t)}`} />
              {t}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

/** Desktop: right-side panel in the page layout */
export const FilterSidePanel: React.FC<{ onClose: () => void; showRegion: boolean }> = ({ onClose, showRegion }) => {
  const { setFilters } = useApp();
  return (
    <aside className="side border-l border-r-0 w-[340px] flex-none sticky top-0 h-screen overflow-y-auto anim-right" aria-label="Filters">
      <div className="flex items-center gap-2 px-6 pt-6 pb-4">
        <h2 className="dsp text-[20px] font-bold flex-1">Filters</h2>
        <button type="button" className="btn btn-ghost btn-sm text-ink-2" onClick={() => setFilters(resetSecondaryFilters)}>Reset all</button>
        <button type="button" className="iconbtn !w-9 !h-9" onClick={onClose} aria-label="Close filters"><X className="w-5 h-5" /></button>
      </div>
      <div className="px-6 pb-8">
        <FilterContent showSort={false} showRegion={showRegion} />
      </div>
    </aside>
  );
};

/** Phone: bottom sheet with a sticky footer */
export const FilterSheet: React.FC<{ open: boolean; onClose: () => void; resultCount: number; onMarkAll: () => void; showRegion: boolean }> = ({ open, onClose, resultCount, onMarkAll, showRegion }) => {
  const { setFilters } = useApp();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filters"
      variant="sheet"
      headerExtra={<button type="button" className="btn btn-ghost btn-sm text-ink-2" onClick={() => setFilters(resetSecondaryFilters)}>Reset</button>}
      footer={
        <>
          <button type="button" className="btn btn-secondary flex-1" onClick={onMarkAll} disabled={resultCount === 0}>Mark {fmt(resultCount)} caught</button>
          <button type="button" className="btn btn-primary flex-1" onClick={onClose}>Show {fmt(resultCount)} Pokémon</button>
        </>
      }
    >
      <FilterContent showSort showRegion={showRegion} />
    </Sheet>
  );
};
