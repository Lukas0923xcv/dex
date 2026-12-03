import { Pokemon, TrackingMode } from '../types';

export type PresetMode = Exclude<TrackingMode, 'custom'>;

export const PRESET_MODES: PresetMode[] = ['standard', 'shiny', 'shadow', 'mega', 'dynamax', 'gigantamax', 'form', 'costume'];

export const isRegionalForm = (p: Pokemon) => {
  const fid = (p.formId || '').toUpperCase();
  const fname = (p.formName || '').toUpperCase();
  const name = (p.name || '').toUpperCase();
  return (
    fid.includes('ALOLA') || fid.includes('GALAR') || fid.includes('HISUI') || fid.includes('PALDEA') ||
    fname.includes('ALOLA') || fname.includes('GALAR') || fname.includes('HISUI') || fname.includes('PALDEA') ||
    name.includes('ALOLAN') || name.includes('GALARIAN') || name.includes('HISUIAN') || name.includes('PALDEAN')
  );
};

/**
 * Entries that belong to a built-in dex view (before region / search / status filters).
 * `pokemonList` must already be limited to Pokémon released in GO.
 */
export function filterPresetPool(
  pokemonList: Pokemon[],
  mode: PresetMode,
  opts: { includeGender?: boolean; includeBaseInForms?: boolean } = {}
): Pokemon[] {
  switch (mode) {
    case 'standard':
      return pokemonList.filter(p => p.category === 'standard');
    case 'shiny':
      // Dynamax / Gigantamax have their own dexes and would otherwise duplicate every species
      return pokemonList.filter(p => p.hasShiny && p.category !== 'dynamax' && p.category !== 'gigantamax');
    case 'shadow':
      return pokemonList.filter(p => Boolean(p.hasShadow));
    case 'mega':
      return pokemonList.filter(p => p.category === 'mega' || p.isMega);
    case 'dynamax':
      return pokemonList.filter(p => p.category === 'dynamax');
    case 'gigantamax':
      return pokemonList.filter(p => p.category === 'gigantamax');
    case 'costume':
      return pokemonList.filter(p => p.category === 'costume' || p.isCostume);
    case 'form': {
      const includeGender = Boolean(opts.includeGender);
      const includeBase = opts.includeBaseInForms !== false;
      const isQualifyingForm = (p: Pokemon) => {
        if (p.category !== 'form' && !p.isForm) return false;
        return !(p.isGenderDifference && !includeGender);
      };
      const qualifying = pokemonList.filter(isQualifyingForm);
      const regionalDexNrs = new Set(qualifying.filter(isRegionalForm).map(p => p.dexNr));
      const nonRegionalDexNrs = new Set(qualifying.filter(p => !isRegionalForm(p)).map(p => p.dexNr));
      return pokemonList.filter(p => {
        if (isQualifyingForm(p)) return true;
        if (p.category === 'standard') {
          if (includeBase && regionalDexNrs.has(p.dexNr)) return true;
          if (nonRegionalDexNrs.has(p.dexNr)) return true;
        }
        return false;
      });
    }
    default:
      return pokemonList;
  }
}

/** Which progress flag a built-in view counts as "caught". */
export function isCaughtForPreset(
  progress: { caught?: boolean; shinyCaught?: boolean; shadowCaught?: boolean } | undefined,
  mode: PresetMode
): boolean {
  if (!progress) return false;
  if (mode === 'shiny') return Boolean(progress.shinyCaught);
  if (mode === 'shadow') return Boolean(progress.shadowCaught);
  return Boolean(progress.caught);
}

export interface ViewStat {
  caught: number;
  total: number;
  percentage: number;
}

export function toStat(caught: number, total: number): ViewStat {
  let percentage = total > 0 ? Math.round((caught / total) * 100) : 0;
  // Never show 100 % until the very last one is caught (and never 0 % once one is)
  if (percentage === 100 && caught < total) percentage = 99;
  if (percentage === 0 && caught > 0) percentage = 1;
  return { caught, total, percentage };
}
