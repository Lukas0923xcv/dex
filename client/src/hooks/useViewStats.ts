import { useEffect, useMemo, useState } from 'react';
import { Pokemon, TrackingMode } from '../types';
import { storage } from '../services/storage';
import { PRESET_MODES, PresetMode, ViewStat, filterPresetPool, isCaughtForPreset, toStat } from '../utils/viewPools';

type Flags = { caught?: boolean; shinyCaught?: boolean; shadowCaught?: boolean };

/**
 * Completion of every built-in dex view for the sidebar and switcher.
 * The open view counts live from the loaded list; the others come from a progress summary that is
 * re-read whenever the account, the open view or `version` (imports, resets) changes.
 */
export function useViewStats(
  accountId: string,
  mode: TrackingMode,
  pokemonList: Pokemon[],
  version: number,
  /** False while the list still holds the previously open view's flags. */
  listIsCurrent: boolean
): Record<PresetMode, ViewStat> {
  const [summary, setSummary] = useState<Record<string, Record<string, Flags>>>({});

  useEffect(() => {
    let cancelled = false;
    storage.getProgressSummary(accountId, PRESET_MODES)
      .then(s => { if (!cancelled) setSummary({ ...s }); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [accountId, mode, version]);

  const pools = useMemo(() => {
    const out = {} as Record<PresetMode, Pokemon[]>;
    for (const m of PRESET_MODES) out[m] = filterPresetPool(pokemonList, m);
    return out;
  }, [pokemonList]);

  return useMemo(() => {
    const out = {} as Record<PresetMode, ViewStat>;
    for (const m of PRESET_MODES) {
      const pool = pools[m];
      const progress = summary[m] || {};
      const caught = m === mode && listIsCurrent
        ? pool.filter(p => isCaughtForPreset(p, m)).length
        : pool.filter(p => isCaughtForPreset(progress[p.id], m)).length;
      out[m] = toStat(caught, pool.length);
    }
    return out;
  }, [pools, summary, mode, listIsCurrent]);
}
