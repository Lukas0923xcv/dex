import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, Binoculars, Calendar, Check, ChevronLeft, ChevronRight, Clover, Compass, Egg, Flame, Gift, Info,
  ListPlus, MapPin, Repeat, Sparkles, Star, Sun, Swords, Ticket, X
} from 'lucide-react';
import { Pokemon, ProgressFeature } from '../types';
import { useApp } from '../context/AppContext';
import { storage } from '../services/storage';
import { getPokemonDetailInfo } from '../data/pokemonObtainData';
import { compareFormsWithinSpecies } from '../utils/formSorting';
import { Sheet, TypeBadges, dexNo, fmt, typeVars } from './ui';
import { Sprite, splitName } from './PokemonCard';

const METHOD_ICON: Record<string, React.FC<{ className?: string }>> = {
  wild: Binoculars,
  biome: Compass,
  egg: Egg,
  egg_exclusive: Egg,
  raid: Swords,
  research: Star,
  paid_research: Ticket,
  rocket: Flame,
  evolution: ArrowRight,
  evolution_only: ArrowRight,
  event: Calendar,
  event_exclusive: Calendar,
  special: Sparkles,
  trade: Repeat,
};

function formLabel(p: Pokemon, baseName: string): string {
  if (p.category === 'standard') return p.formName && p.formName !== 'Standard' ? p.formName : 'Normal';
  if (p.category === 'dynamax') return 'Dynamax';
  if (p.category === 'gigantamax') return 'Gigantamax';
  const [, form] = splitName(p.name);
  if (form) return form;
  // "Mega Charizard X" → "Mega X", "Alolan Raichu" → "Alolan"
  const short = baseName ? p.name.replace(baseName, '').replace(/\s+/g, ' ').trim() : '';
  return short || p.formName || p.name;
}

export const PokemonDetail: React.FC<{ pokemon: Pokemon | null; onClose: () => void; onNavigate: (p: Pokemon) => void }> = ({ pokemon, onClose, onNavigate }) => {
  const { pokemonList, filteredPokemon, toggleFeature, mode, activeCollection, collections, openAddToList, isDesktop, currentTitle } = useApp();
  const [showShiny, setShowShiny] = useState(false);
  const [allCostumes, setAllCostumes] = useState(false);

  useEffect(() => { setAllCostumes(false); }, [pokemon?.dexNr]);
  useEffect(() => { setShowShiny(mode === 'shiny' || Boolean(activeCollection?.trackShiny && mode === 'custom')); }, [pokemon?.id, mode, activeCollection]);

  // Prev / next follow what is on screen; fall back to the standard dex order
  const sequence = useMemo(() => {
    if (pokemon && filteredPokemon.some(p => p.id === pokemon.id)) return filteredPokemon;
    return pokemonList.filter(p => p.category === 'standard');
  }, [pokemon, filteredPokemon, pokemonList]);
  const idx = pokemon ? sequence.findIndex(p => p.id === pokemon.id) : -1;
  const prev = idx > 0 ? sequence[idx - 1] : null;
  const next = idx >= 0 && idx < sequence.length - 1 ? sequence[idx + 1] : null;

  useEffect(() => {
    if (!pokemon) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowLeft' && prev) onNavigate(prev);
      if (e.key === 'ArrowRight' && next) onNavigate(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pokemon, prev, next, onNavigate]);

  const family = useMemo(() => {
    if (!pokemon) return { regular: [] as Pokemon[], costumes: [] as Pokemon[] };
    const all = pokemonList.filter(p => p.dexNr === pokemon.dexNr).sort(compareFormsWithinSpecies);
    return {
      regular: all.filter(p => p.category !== 'costume' && !p.isCostume),
      costumes: all.filter(p => p.category === 'costume' || p.isCostume),
    };
  }, [pokemon, pokemonList]);

  const info = useMemo(() => (pokemon ? getPokemonDetailInfo(pokemon, pokemonList) : null), [pokemon, pokemonList]);
  const listCount = useMemo(
    () => (pokemon ? collections.filter(c => storage.getCollectionItemIds(c.id).has(pokemon.id)).length : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pokemon, collections]
  );

  if (!pokemon) return null;
  const p = pokemon;
  const [name, form] = splitName(p.name);

  const toggles: Array<{ feature: ProgressFeature; on: boolean; label: string; icon: React.ReactNode; tone: 'acc' | 'shiny' | 'shadow' }> = [
    { feature: 'caught', on: Boolean(p.caught), label: 'Caught', icon: <Check className="w-4 h-4" strokeWidth={2.6} />, tone: 'acc' },
  ];
  if (p.hasShiny) toggles.push({ feature: 'shiny', on: Boolean(p.shinyCaught), label: 'Shiny', icon: <Sparkles className="w-4 h-4" />, tone: 'shiny' });
  if (p.hasShadow) toggles.push({ feature: 'shadow', on: Boolean(p.shadowCaught), label: 'Shadow', icon: <Flame className="w-4 h-4" />, tone: 'shadow' });
  if (mode === 'custom' && activeCollection?.categoryType === 'lucky') toggles.push({ feature: 'lucky', on: Boolean(p.luckyCaught), label: 'Lucky', icon: <Clover className="w-4 h-4" />, tone: 'shiny' });
  if (mode === 'custom' && activeCollection?.categoryType === 'purified') toggles.push({ feature: 'purified', on: Boolean(p.purifiedCaught), label: 'Purified', icon: <Sun className="w-4 h-4" />, tone: 'acc' });

  const toneOn = { acc: 'btn-primary', shiny: '!bg-shiny-bg !text-shiny', shadow: '!bg-shade-bg !text-shade' };

  const head = (
    <div className="flex items-center gap-1 px-3 lg:px-5 pt-1 lg:pt-4 pb-1">
      {isDesktop ? (
        <>
          <span className="text-[13px] text-ink-2 font-medium flex-1 truncate">
            {currentTitle} · #{dexNo(p.dexNr)}{idx >= 0 ? ` · ${fmt(idx + 1)} of ${fmt(sequence.length)}` : ''}
          </span>
          <button type="button" className="btn btn-ghost btn-sm" disabled={!prev} onClick={() => prev && onNavigate(prev)}>
            <ChevronLeft className="w-4 h-4" />{prev ? splitName(prev.name)[0] : 'Previous'}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={!next} onClick={() => next && onNavigate(next)}>
            {next ? splitName(next.name)[0] : 'Next'}<ChevronRight className="w-4 h-4" />
          </button>
        </>
      ) : (
        <>
          <button type="button" className="iconbtn" disabled={!prev} onClick={() => prev && onNavigate(prev)} aria-label="Previous Pokémon"><ChevronLeft className="w-5 h-5" /></button>
          <span className="flex-1 text-center tnum text-[14px] text-ink-2">
            {prev && <>#{dexNo(prev.dexNr)} · </>}<b className="text-ink">#{dexNo(p.dexNr)}</b>{next && <> · #{dexNo(next.dexNr)}</>}
          </span>
          <button type="button" className="iconbtn" disabled={!next} onClick={() => next && onNavigate(next)} aria-label="Next Pokémon"><ChevronRight className="w-5 h-5" /></button>
        </>
      )}
      <button type="button" className="iconbtn" onClick={onClose} aria-label="Close"><X className="w-5 h-5" /></button>
    </div>
  );

  const hero = (
    <div className="flex flex-col items-center text-center">
      <div className="relative">
        <span className="well tw w-[148px] h-[148px] lg:w-[200px] lg:h-[200px]" style={typeVars(p.type1, p.type2)}>
          <Sprite pokemon={p} shiny={showShiny} className="w-[120px] h-[120px] lg:w-[168px] lg:h-[168px] object-contain" />
        </span>
        {p.hasShiny && (
          <button
            type="button"
            className={`absolute bottom-1 right-1 grid place-items-center w-9 h-9 rounded-full border border-line ${showShiny ? 'bg-shiny-bg text-shiny' : 'bg-surface text-ink-2'}`}
            aria-pressed={showShiny}
            aria-label="Show shiny sprite"
            title="Show shiny sprite"
            onClick={() => setShowShiny(s => !s)}
          >
            <Sparkles className="w-4 h-4" />
          </button>
        )}
      </div>
      <h2 className="dsp text-[28px] lg:text-[32px] leading-tight font-bold mt-3">{name}</h2>
      {form && <p className="text-[14px] text-ink-2">{form}</p>}
      <TypeBadges type1={p.type1} type2={p.type2} large className="mt-2 justify-center" />
    </div>
  );

  const actions = (
    <div className="mt-4">
      <div className={`grid gap-2 ${toggles.length >= 3 ? 'grid-cols-3' : toggles.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {toggles.map(t => (
          <button
            key={t.feature}
            type="button"
            aria-pressed={t.on}
            onClick={() => toggleFeature(p.id, t.feature)}
            className={`btn !h-14 lg:!h-11 flex-col lg:flex-row !gap-1 lg:!gap-2 text-[14px] ${t.on ? toneOn[t.tone] : 'btn-secondary'}`}
          >
            {t.icon}{t.label}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-outline w-full mt-2" onClick={() => openAddToList(p)}>
        <ListPlus className="w-4 h-4" />Add to list{listCount > 0 && <span className="text-ink-2 font-medium">· in {listCount}</span>}
      </button>
    </div>
  );

  const baseName = family.regular.find(f => f.category === 'standard')?.name || name;
  const shownCostumes = allCostumes ? family.costumes : family.costumes.slice(0, 12);
  const forms = (family.regular.length > 1 || family.costumes.length > 0) && (
    <section>
      <h3 className="lbl">Forms and variants</h3>
      <div className={`flex gap-2 ${isDesktop ? 'flex-wrap' : 'overflow-x-auto no-scrollbar -mx-5 px-5'}`}>
        {[...family.regular, ...shownCostumes].map(f => (
          <button key={f.id} type="button" className="chip" aria-pressed={f.id === p.id} onClick={() => onNavigate(f)}>
            {formLabel(f, baseName)}
          </button>
        ))}
        {family.costumes.length > 12 && (
          <button type="button" className="chip !border-dashed" onClick={() => setAllCostumes(a => !a)}>
            {allCostumes ? 'Fewer costumes' : `All ${family.costumes.length} costumes`}
          </button>
        )}
      </div>
    </section>
  );

  const methods = info?.obtainMethods || [];
  const howTo = (
    <section>
      <h3 className="lbl">How to get it in Pokémon GO</h3>
      {methods.length === 0 && <p className="text-[14px] text-ink-2">No details yet.</p>}
      <div className="divide-y divide-[var(--border)] lg:border-t lg:border-line">
        {methods.map((m, i) => {
          const Icon = METHOD_ICON[m.type] || Info;
          return (
            <div key={i} className={`flex gap-3 py-2.5 ${m.available ? '' : 'opacity-60'}`}>
              <span className="grid place-items-center w-9 h-9 rounded-[10px] bg-surface-2 text-ink-2 flex-none"><Icon className="w-4 h-4" /></span>
              <div className="min-w-0">
                <div className="text-[15px] font-semibold">{m.label}</div>
                {m.description && <div className="text-[13px] text-ink-2">{m.description}</div>}
              </div>
            </div>
          );
        })}
        {info?.regional?.isRegional && (
          <div className="flex gap-3 py-2.5">
            <span className="grid place-items-center w-9 h-9 rounded-[10px] bg-surface-2 text-ink-2 flex-none"><MapPin className="w-4 h-4" /></span>
            <div className="min-w-0">
              <div className="text-[15px] font-semibold">Regional{info.regional.regionName ? `: ${info.regional.regionName}` : ''}</div>
              <div className="text-[13px] text-ink-2">{[info.regional.countries, info.regional.hemisphere, info.regional.notes].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
        )}
      </div>
    </section>
  );

  const extras = (
    <>
      {info && info.alternativeDexMethods.length > 0 && (
        <section>
          <h3 className="lbl">Also counts for #{dexNo(p.dexNr)}</h3>
          <div className="space-y-2">
            {info.alternativeDexMethods.map((m, i) => (
              <div key={i} className="rounded-[12px] bg-surface-2 px-3.5 py-2.5">
                <div className="text-[14px] font-semibold flex items-center gap-2"><Gift className="w-4 h-4 text-ink-2" />{m.title}</div>
                <div className="text-[13px] text-ink-2 mt-0.5">{m.description}</div>
              </div>
            ))}
          </div>
        </section>
      )}
      {(p.isForm || info?.specialNotes) && (
        <section>
          <h3 className="lbl">Notes</h3>
          <div className="rounded-[12px] bg-surface-2 px-3.5 py-3 text-[14px] text-ink-2 space-y-2">
            {p.isForm && <p>Catching this {p.formName ? `${p.formName} ` : ''}form also registers #{dexNo(p.dexNr)} in your Pokédex.</p>}
            {info?.specialNotes && <p>{info.specialNotes}</p>}
          </div>
        </section>
      )}
    </>
  );

  return (
    <Sheet open={Boolean(pokemon)} onClose={onClose} bare size="xl" ariaLabel={`${p.name} details`} bodyClassName="">
      {head}
      {isDesktop ? (
        <div className="grid grid-cols-[380px_1fr] gap-8 px-8 pb-8 pt-2">
          <div>{hero}{actions}</div>
          <div className="space-y-5 min-w-0">{forms}{howTo}{extras}</div>
        </div>
      ) : (
        <div className="px-5 pb-6 space-y-5">
          <div>{hero}{actions}</div>
          {forms}
          {howTo}
          {extras}
        </div>
      )}
    </Sheet>
  );
};
