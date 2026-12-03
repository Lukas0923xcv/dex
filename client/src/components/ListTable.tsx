import React, { useMemo } from 'react';
import { Check, Flame, Image as ImageIcon, MoreHorizontal, Sparkles } from 'lucide-react';
import { Pokemon, ProgressFeature } from '../types';
import { useApp } from '../context/AppContext';
import { useCardStateFn } from './PokemonGrid';
import { Sprite, splitName } from './PokemonCard';
import { dexNo, MenuButton, TypeBadges, typeVars } from './ui';

interface TrackerDef {
  key: string;
  label: string;
  /** Column header (desktop) */
  header: string;
  items: Array<{ feature: ProgressFeature; field: keyof Pokemon; label: React.ReactNode; aria: string; shiny?: boolean; when?: (p: Pokemon) => boolean }>;
}

/** Which per-Pokémon trackers the current view offers */
export function useTrackers(): TrackerDef[] {
  const { mode, activeCollection: c } = useApp();
  return useMemo(() => {
    const out: TrackerDef[] = [];
    const shinyMain = mode === 'shiny' || Boolean(mode === 'custom' && c?.trackShiny);
    const shadowMain = mode === 'shadow' || Boolean(mode === 'custom' && c?.categoryType === 'shadow');
    if (!shinyMain) {
      out.push({ key: 'shiny', label: 'Shiny', header: 'Shiny', items: [
        { feature: 'shiny', field: 'shinyCaught', label: <><Sparkles className="w-3.5 h-3.5" /><span className="lg:hidden">Shiny</span></>, aria: 'Shiny', shiny: true, when: p => p.hasShiny },
      ] });
    }
    if (mode !== 'custom' && !shadowMain) {
      out.push({ key: 'shadow', label: 'Shadow', header: 'Shadow', items: [
        { feature: 'shadow', field: 'shadowCaught', label: <><Flame className="w-3.5 h-3.5" /><span className="lg:hidden">Shadow</span></>, aria: 'Shadow', when: p => Boolean(p.hasShadow) },
      ] });
    }
    if (mode === 'custom' && c) {
      if (c.trackHundo) out.push({ key: 'hundo', label: '100%', header: 'Hundo', items: [{ feature: 'hundo', field: 'hundoCaught', label: '100%', aria: '100% IV' }] });
      if (c.trackGender) out.push({ key: 'gender', label: 'Gender', header: 'Gender', items: [
        { feature: 'gender_m', field: 'genderMCaught', label: <span className="text-[16px] leading-none font-semibold">♂</span>, aria: 'Male' },
        { feature: 'gender_f', field: 'genderFCaught', label: <span className="text-[16px] leading-none font-semibold">♀</span>, aria: 'Female' },
      ] });
      if (c.trackBackground) out.push({ key: 'bg', label: 'BG', header: 'BG', items: [
        { feature: 'bg', field: 'bgCaught', label: <><ImageIcon className="w-3.5 h-3.5" /><span className="lg:hidden">BG</span></>, aria: 'Special background' },
      ] });
      if (c.trackSize) out.push({ key: 'size', label: 'Size', header: 'Size', items: [
        { feature: 'xxl', field: 'xxlCaught', label: 'XXL', aria: 'XXL' },
        { feature: 'xxs', field: 'xxsCaught', label: 'XXS', aria: 'XXS' },
      ] });
    }
    return out;
  }, [mode, c]);
}

const Trackers: React.FC<{ p: Pokemon; group: TrackerDef }> = ({ p, group }) => {
  const { toggleFeature } = useApp();
  return (
    <>
      {group.items.map(it => {
        if (it.when && !it.when(p)) {
          return <span key={it.feature} className="inline-grid place-items-center min-w-[36px] h-8 text-ink-3" aria-hidden="true">–</span>;
        }
        const on = Boolean(p[it.field]);
        return (
          <button
            key={it.feature}
            type="button"
            className={`trk ${it.shiny ? 'sy' : ''}`}
            aria-pressed={on}
            aria-label={`${it.aria}: ${on ? 'yes' : 'no'}`}
            onClick={() => toggleFeature(p.id, it.feature)}
          >
            {it.label}
          </button>
        );
      })}
    </>
  );
};

export const ListTable: React.FC<{ pokemonList: Pokemon[] }> = ({ pokemonList }) => {
  const { tapPokemon, openDetail, openAddToList, mode, activeCollection, toggleCollectionItem, isDesktop } = useApp();
  const { stateOf } = useCardStateFn();
  const trackers = useTrackers();
  const shinyView = mode === 'shiny' || Boolean(mode === 'custom' && activeCollection?.trackShiny);

  const rowMenu = (p: Pokemon) => (
    <MenuButton
      label={`More for ${p.name}`}
      items={[
        { label: 'Details', onClick: () => openDetail(p) },
        { label: 'Add to list', onClick: () => openAddToList(p) },
        {
          label: 'Remove from this list',
          danger: true,
          hidden: !(mode === 'custom' && activeCollection),
          onClick: () => activeCollection && toggleCollectionItem(activeCollection.id, p.id),
        },
      ]}
    >
      <MoreHorizontal className="w-5 h-5" />
    </MenuButton>
  );

  const caughtButton = (p: Pokemon) => {
    const st = stateOf(p);
    return (
      <button
        type="button"
        className={`ck ${st !== 'none' ? 'on' : ''} ${st === 'shiny' ? 'shiny' : ''}`}
        aria-pressed={st !== 'none'}
        aria-label={`${p.name}: ${st !== 'none' ? 'caught' : 'not caught'}`}
        onClick={() => tapPokemon(p)}
      >
        {st === 'shiny' ? <Sparkles className="w-4 h-4" /> : <Check className="w-4 h-4" strokeWidth={3} />}
      </button>
    );
  };

  if (isDesktop) {
    return (
      <div className="panel overflow-visible">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-[13px] text-ink-2 border-b border-line">
              <th className="font-medium py-3 pl-5 w-[72px]">No.</th>
              <th className="font-medium py-3">Pokémon</th>
              <th className="font-medium py-3">Type</th>
              <th className="font-medium py-3 text-center w-[72px]">Caught</th>
              {trackers.map(t => <th key={t.key} className="font-medium py-3 px-1">{t.header}</th>)}
              <th className="w-[56px]" />
            </tr>
          </thead>
          <tbody>
            {pokemonList.map(p => {
              const [name, form] = splitName(p.name);
              return (
                <tr key={p.id} className="border-b border-line last:border-0 [content-visibility:auto] [contain-intrinsic-size:auto_53px]">
                  <td className="pl-5 tnum text-[14px] text-ink-2">#{dexNo(p.dexNr)}</td>
                  <td className="py-2">
                    <button type="button" className="flex items-center gap-3 text-left" onClick={() => openDetail(p)}>
                      <span className="well tw w-9 h-9" style={typeVars(p.type1, p.type2)}><Sprite pokemon={p} shiny={shinyView} className="w-8 h-8 object-contain" /></span>
                      <span className="min-w-0">
                        <span className="block font-semibold text-[14px] truncate">{name}</span>
                        {form && <span className="block text-[12px] text-ink-2 truncate">{form}</span>}
                      </span>
                    </button>
                  </td>
                  <td><TypeBadges type1={p.type1} type2={p.type2} /></td>
                  <td className="text-center"><span className="inline-flex">{caughtButton(p)}</span></td>
                  {trackers.map(t => (
                    <td key={t.key} className="px-1"><span className="inline-flex gap-1"><Trackers p={p} group={t} /></span></td>
                  ))}
                  <td className="pr-3 text-right">{rowMenu(p)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="-mx-4 border-t border-line">
      {pokemonList.map(p => {
        const [name, form] = splitName(p.name);
        return (
          <div key={p.id} className="px-4 py-3 border-b border-line [content-visibility:auto] [contain-intrinsic-size:auto_112px]">
            <div className="flex items-center gap-3">
              <button type="button" className="well tw w-12 h-12" style={typeVars(p.type1, p.type2)} onClick={() => openDetail(p)} aria-label={`Details for ${p.name}`}>
                <Sprite pokemon={p} shiny={shinyView} className="w-10 h-10 object-contain" />
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <span className="font-semibold text-[15px] truncate">{name}</span>
                  <span className="tnum text-[13px] text-ink-2 shrink-0">#{dexNo(p.dexNr)}</span>
                </div>
                {form && <div className="text-[12px] text-ink-2 truncate">{form}</div>}
                <TypeBadges type1={p.type1} type2={p.type2} className="mt-1" />
              </div>
              {caughtButton(p)}
            </div>
            {trackers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2.5 pl-[60px]">
                {trackers.map(t => <Trackers key={t.key} p={p} group={t} />)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
