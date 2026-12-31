import { useState, useEffect, useMemo, useCallback, useRef, useDeferredValue } from 'react';
import { Pokemon, CustomCollection, TrackingMode, FilterState, BackupData, SingleCollectionBackup, UserAccount, DexScope, ProgressFeature, ThemePreference } from '../types';
import { storage, StorageStatus } from '../services/storage';
import { isPokemonInRegion, regionRank } from '../utils/regions';
import { getPrimaryAvailabilityTag, matchesAvailabilityFilter } from '../data/pokemonObtainData';
import { compareFormsWithinSpecies } from '../utils/formSorting';
import { filterPresetPool, isRegionalForm as isRegionalFormEntry, toStat, PresetMode } from '../utils/viewPools';
import confetti from 'canvas-confetti';

export const INITIAL_FILTERS: FilterState = {
  search: '',
  generation: 'all',
  types: [],
  status: 'all',
  availability: [],
  releasedOnly: true, // Default to showing only Pokémon currently available in Pokémon GO
  activeCollectionId: null,
  sortBy: 'dexAsc',
  showGenderTracking: false,
  includeBaseInForms: true,
  shinyOnly: false,
  shadowOnly: false,
  baseFormsOnly: false
};

export const isRegionalForm = isRegionalFormEntry;

const GERMAN_BASE_FORM_LABELS: Record<number, string> = {
  201: 'A',
  327: 'Muster 1',
  351: 'Normalform',
  386: 'Normalform',
  412: 'Pflanzenumhang',
  413: 'Pflanzenumhang',
  421: 'Wolkenform',
  422: 'Westliches Meer',
  423: 'Westliches Meer',
  479: 'Normalform',
  483: 'Standardform',
  484: 'Standardform',
  487: 'Wandelform',
  492: 'Landform',
  550: 'Rotlinig',
  555: 'Normalform',
  585: 'Frühlingsform',
  586: 'Frühlingsform',
  641: 'Inkarnationsform',
  642: 'Inkarnationsform',
  645: 'Inkarnationsform',
  646: 'Kyurem',
  647: 'Normalform',
  648: 'Arie',
  649: 'Normalmodul',
  666: 'Wiesenmuster',
  669: 'Rotblütler',
  670: 'Rotblütler',
  671: 'Rotblütler',
  676: 'Zottelform',
  678: 'Männlich',
  681: 'Schildform',
  710: 'Normalgroß',
  711: 'Normalgroß',
  718: '50%-Form',
  720: 'Gebannt',
  741: 'Flamenco',
  745: 'Tagform',
  746: 'Einzelform',
  774: 'Meteorform',
  778: 'Verkleidungsform',
  800: 'Standardform',
  845: 'Schlingform',
  849: 'Hoch-Form',
  854: 'Fälschungsform',
  855: 'Fälschungsform',
  875: 'Kopfüber-Form',
  876: 'Männlich',
  877: 'Morpeko',
  888: 'Kämpferheld',
  889: 'Held des Krieges',
  892: 'Fokussierter Stil',
  905: 'Inkarnationsform',
  916: 'Männlich',
  925: 'Viererfamilie',
  931: 'Grünes Gefieder',
  978: 'Gekrümmte Form',
  982: 'Zweistufige Form',
  999: 'Wanderform',
  1012: 'Nachahmungsform',
  1013: 'Unscheinbare Form'
};



export function useDex() {
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [activeAccountId, setActiveAccountId] = useState<string>(() => storage.getActiveAccountId());
  const [pokemonList, setPokemonList] = useState<Pokemon[]>([]);
  const [collections, setCollections] = useState<CustomCollection[]>([]);
  const [mode, setMode] = useState<TrackingMode>(() => storage.getSavedMode());
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<FilterState>(() => ({
    ...INITIAL_FILTERS,
    status: storage.getSavedStatusFilter()
  }));

  useEffect(() => {
    storage.setSavedMode(mode);
  }, [mode]);

  useEffect(() => {
    storage.setSavedStatusFilter(filters.status);
  }, [filters.status]);
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem('pogo_dex_theme');
    return (saved === 'dark' || saved === 'light' || saved === 'auto') ? saved : 'light';
  });
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)').matches : false
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  const theme: 'dark' | 'light' = themePreference === 'auto' ? (systemDark ? 'dark' : 'light') : themePreference;

  const activeScope = useMemo<DexScope>(() => {
    if (mode === 'custom') {
      return `custom:${filters.activeCollectionId || 'default'}`;
    }
    return mode;
  }, [mode, filters.activeCollectionId]);

  useEffect(() => {
    localStorage.setItem('pogo_dex_theme', themePreference);
  }, [themePreference]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0D0F12' : '#F3F4F1');
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setThemePreference(prev => {
      const resolved = prev === 'auto' ? (systemDark ? 'dark' : 'light') : prev;
      return resolved === 'dark' ? 'light' : 'dark';
    });
  }, [systemDark]);

  const [storageStatus, setStorageStatus] = useState<StorageStatus>({
    isBackendConnected: false,
    backendUrl: '',
    isGitHubPages: false,
    walMode: false
  });

  // Load initial data
  // Only the newest request may write state: a slow response for the previous view would otherwise
  // put that view's caught flags into the one now open.
  const refreshSeq = useRef(0);
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const refreshData = useCallback(async () => {
    const seq = ++refreshSeq.current;
    try {
      const status = await storage.init();
      setStorageStatus(status);

      const [accs, pokes, colls] = await Promise.all([
        storage.getAccounts(),
        storage.getPokemonList(activeAccountId, activeScope),
        storage.getCollections(activeAccountId)
      ]);

      if (seq !== refreshSeq.current) return;
      setAccounts(accs);
      setLoadedScope(`${activeAccountId}|${activeScope}`);
      setPokemonList(pokes.filter(p => p.releasedInGo));
      setCollections(colls);
      setFilters(f => {
        if (colls.length > 0 && !f.activeCollectionId) {
          return { ...f, activeCollectionId: colls[0].id };
        }
        return f;
      });
    } catch (err) {
      console.error('Failed to initialize dex tracker:', err);
    } finally {
      if (seq === refreshSeq.current) setLoading(false);
    }
  }, [activeAccountId, activeScope]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Account Management Handlers
  const switchAccount = useCallback(async (accountId: string) => {
    storage.setActiveAccountId(accountId);
    setActiveAccountId(accountId);
  }, []);

  const createAccount = useCallback(async (name: string) => {
    const acc = await storage.createAccount(name);
    const updated = await storage.getAccounts();
    setAccounts(updated);
    storage.setActiveAccountId(acc.id);
    setActiveAccountId(acc.id);
    return acc;
  }, []);

  const renameAccount = useCallback(async (id: string, name: string) => {
    const updated = await storage.renameAccount(id, name);
    const updatedList = await storage.getAccounts();
    setAccounts(updatedList);
    return updated;
  }, []);

  const deleteAccount = useCallback(async (id: string) => {
    await storage.deleteAccount(id);
    const updated = await storage.getAccounts();
    setAccounts(updated);
    const currentActive = storage.getActiveAccountId();
    setActiveAccountId(currentActive);
  }, []);

  // Dynamic feature toggle (caught, shiny, lucky, hundo, shadow, purified, gender, size)
  const toggleFeature = useCallback(async (
    pokemonId: string,
    type: ProgressFeature
  ) => {
    const keyMap: Record<string, keyof Pokemon> = {
      caught: 'caught',
      shiny: 'shinyCaught',
      lucky: 'luckyCaught',
      hundo: 'hundoCaught',
      shadow: 'shadowCaught',
      purified: 'purifiedCaught',
      gender_m: 'genderMCaught',
      gender_f: 'genderFCaught',
      xxl: 'xxlCaught',
      xxs: 'xxsCaught',
      bg: 'bgCaught'
    };
    const key = keyMap[type] || 'caught';

    setPokemonList(prev =>
      prev.map(p => (p.id === pokemonId ? { ...p, [key]: !p[key] } : p))
    );
    await storage.toggleProgress(pokemonId, type, activeAccountId, activeScope);

    if (mode === 'custom') {
      const updatedColls = await storage.getCollections(activeAccountId);
      setCollections(updatedColls);
    }
  }, [activeAccountId, activeScope, mode]);

  // One-click caught toggle adapts to current mode or active collection type
  const toggleCaught = useCallback(async (pokemonId: string) => {
    const activeColl = collections.find(c => c.id === filters.activeCollectionId);
    let targetType: 'caught' | 'shiny' | 'lucky' | 'shadow' | 'purified' = 'caught';

    if (mode === 'shiny') {
      targetType = 'shiny';
    } else if (mode === 'shadow') {
      targetType = 'shadow';
    } else if (mode === 'custom' && (activeColl?.categoryType === 'shadow' || activeColl?.name.toLowerCase().includes('crypto') || activeColl?.name.toLowerCase().includes('shadow'))) {
      targetType = 'shadow';
    } else if (mode === 'custom' && activeColl?.categoryType === 'purified') {
      targetType = 'purified';
    } else if (mode === 'custom' && activeColl?.categoryType === 'lucky') {
      targetType = 'lucky';
    } else if (mode === 'custom' && activeColl?.trackShiny) {
      targetType = 'shiny';
    }

    await toggleFeature(pokemonId, targetType);
  }, [mode, collections, filters.activeCollectionId, toggleFeature]);

  // Toggle shiny status specifically
  const toggleShiny = useCallback(async (pokemonId: string) => {
    await toggleFeature(pokemonId, 'shiny');
  }, [toggleFeature]);

  // Custom Collections Management
  const createCollection = useCallback(async (
    name: string,
    description = '',
    color = '#3b82f6',
    options?: {
      categoryType?: any;
      variantMode?: any;
      trackShiny?: boolean;
      trackHundo?: boolean;
      trackGender?: boolean;
      trackBackground?: boolean;
      trackSize?: boolean;
      includeGenderForms?: boolean;
      pokemonIds?: string[];
    }
  ) => {
    const newColl = await storage.createCollection(name, description, color, options);
    setCollections(prev => [...prev, newColl]);
    setFilters(f => ({ ...f, activeCollectionId: newColl.id }));
    setMode('custom');
    return newColl;
  }, []);

  const deleteCollection = useCallback(async (id: string) => {
    await storage.deleteCollection(id);
    setCollections(prev => {
      const remaining = prev.filter(c => c.id !== id);
      if (filters.activeCollectionId === id) {
        if (remaining.length > 0) {
          setFilters(f => ({ ...f, activeCollectionId: remaining[0].id }));
        } else {
          setFilters(f => ({ ...f, activeCollectionId: null }));
          setMode(m => (m === 'custom' ? 'standard' : m));
        }
      }
      return remaining;
    });
  }, [filters.activeCollectionId]);

  const deleteAllCollections = useCallback(async () => {
    await storage.deleteAllCollections();
    setCollections([]);
    setFilters(f => ({ ...f, activeCollectionId: null }));
    setMode(m => (m === 'custom' ? 'standard' : m));
  }, []);

  const toggleCollectionItem = useCallback(async (collectionId: string, pokemonId: string) => {
    const itemIds = storage.getCollectionItemIds(collectionId);
    if (itemIds.has(pokemonId)) {
      await storage.removeItemFromCollection(collectionId, pokemonId);
    } else {
      await storage.addItemToCollection(collectionId, pokemonId);
    }

    const inAnyColl = storage.isPokemonInAnyCollection(pokemonId);
    setPokemonList(prev => prev.map(p => p.id === pokemonId ? { ...p, inCollection: inAnyColl } : p));
    const updatedColls = await storage.getCollections(activeAccountId);
    setCollections(updatedColls);
  }, [activeAccountId]);

  const setCollectionItems = useCallback(async (collectionId: string, pokemonIds: string[]) => {
    await storage.setCollectionItems(collectionId, pokemonIds);
    const updatedColls = await storage.getCollections(activeAccountId);
    setCollections(updatedColls);
    setPokemonList(prev => prev.map(p => ({ ...p, inCollection: storage.isPokemonInAnyCollection(p.id) })));
  }, [activeAccountId]);

  // Bulk mark caught/uncaught (for regions, whole lists, etc.)
  const markBatchCaught = useCallback(async (pokemonIds: string[], caught: boolean) => {
    if (pokemonIds.length === 0) return;
    const activeColl = collections.find(c => c.id === filters.activeCollectionId);
    const isShiny = mode === 'shiny' || Boolean(mode === 'custom' && activeColl?.trackShiny);
    const isShadow = mode === 'shadow' || Boolean(mode === 'custom' && activeColl?.categoryType === 'shadow');
    await storage.batchUpdateProgress(
      pokemonIds,
      {
        caught: (isShiny || isShadow) ? undefined : caught,
        shinyCaught: isShiny ? caught : undefined,
        shadowCaught: isShadow ? caught : undefined
      },
      activeAccountId,
      activeScope
    );

    setPokemonList(prev =>
      prev.map(p => {
        if (!pokemonIds.includes(p.id)) return p;
        return {
          ...p,
          caught: (isShiny || isShadow) ? p.caught : caught,
          shinyCaught: isShiny ? caught : p.shinyCaught,
          shadowCaught: isShadow ? caught : p.shadowCaught
        };
      })
    );

    const updatedColls = await storage.getCollections(activeAccountId);
    setCollections(updatedColls);
  }, [mode, collections, filters.activeCollectionId, activeAccountId, activeScope]);

  const activeColl = useMemo(
    () => collections.find(c => c.id === filters.activeCollectionId) || collections[0],
    [collections, filters.activeCollectionId]
  );

  // Which progress flag the current view tracks (regular, shiny, shadow, purified, lucky)
  const isCaughtInView = useCallback((p: Pokemon) => {
    if (filters.shinyOnly || mode === 'shiny') return Boolean(p.shinyCaught);
    if (mode === 'shadow') return Boolean(p.shadowCaught);
    if (mode === 'custom' && (activeColl?.categoryType === 'shadow' || activeColl?.name.toLowerCase().includes('crypto') || activeColl?.name.toLowerCase().includes('shadow'))) return Boolean(p.shadowCaught);
    if (mode === 'custom' && activeColl?.categoryType === 'purified') return Boolean(p.purifiedCaught);
    if (mode === 'custom' && activeColl?.categoryType === 'lucky') return Boolean(p.luckyCaught);
    if (mode === 'custom' && activeColl?.trackShiny) return Boolean(p.shinyCaught);
    return Boolean(p.caught);
  }, [mode, filters.shinyOnly, activeColl]);

  // Everything that belongs to the current dex view (mode, collection, shiny/shadow toggles, region).
  // Shared by the grid and the progress stats so both always count exactly the same entries.
  const scopePool = useMemo(() => {
    let result = pokemonList.filter(p => p.releasedInGo);

    // 1. Filter by Mode
    if (mode !== 'custom') {
      result = filterPresetPool(result, mode as PresetMode, {
        includeGender: Boolean(filters.showGenderTracking),
        includeBaseInForms: filters.includeBaseInForms !== false
      });
      if (mode === 'form') {
        // Non-regional multi-form species: show the base entry with its form name ("Castform (Normal)")
        const includeGender = Boolean(filters.showGenderTracking);
        const nonRegionalFormDexNrs = new Set(
          pokemonList
            .filter(p => (p.category === 'form' || p.isForm) && !(p.isGenderDifference && !includeGender) && !isRegionalForm(p))
            .map(p => p.dexNr)
        );
        result = result.map(p => {
          if (p.category === 'standard' && nonRegionalFormDexNrs.has(p.dexNr) && p.formName && p.formName !== 'Standard') {
            if (p.isForm && p.name.includes(`(${p.formName})`)) {
              return p;
            }
            const deLabel = GERMAN_BASE_FORM_LABELS[p.dexNr] || p.formName;
            return {
              ...p,
              isForm: true,
              name: !p.name.includes('(') ? `${p.name} (${p.formName})` : p.name,
              names: p.names ? {
                ...p.names,
                English: !p.name.includes('(') ? `${p.name} (${p.formName})` : (p.names.English || p.name),
                German: (p.names.German && !p.names.German.includes('(')) ? `${p.names.German} (${deLabel})` : (p.names.German || p.name)
              } : p.names
            };
          }
          return p;
        });
      }
    } else if (mode === 'custom') {
      if (activeColl) {
        const itemIds = storage.getCollectionItemIds(activeColl.id);
        const includeGender = Boolean(filters.showGenderTracking);
        const isExcludedGenderForm = (p: Pokemon) =>
          Boolean(p.isGenderDifference) && !includeGender;

        if (itemIds.size > 0) {
          result = result.filter(p => itemIds.has(p.id) && !isExcludedGenderForm(p));
        } else if (activeColl.categoryType === 'mega') {
          result = result.filter(p => p.category === 'mega' || p.isMega);
        } else if (activeColl.categoryType === 'dynamax' || activeColl.categoryType === 'gigantamax') {
          result = result.filter(p => p.category === activeColl.categoryType);
        } else if (activeColl.categoryType === 'event') {
          result = result.filter(p => p.category === 'costume' || p.isCostume);
        } else if (activeColl.categoryType === 'shadow' || activeColl.categoryType === 'purified' || activeColl.name.toLowerCase().includes('crypto') || activeColl.name.toLowerCase().includes('shadow') || activeColl.name.toLowerCase().includes('schatten')) {
          result = result.filter(p => Boolean(p.hasShadow));
          if (activeColl.variantMode === 'single') {
            result = result.filter(p => p.category === 'standard');
          } else {
            result = result.filter(p => {
              if (p.category === 'standard') return true;
              if (p.category === 'form' || p.isForm) {
                return !isExcludedGenderForm(p);
              }
              return false;
            });
          }
        } else if (activeColl.variantMode === 'single') {
          result = result.filter(p => p.category === 'standard');
        } else {
          result = result.filter(p => {
            if (p.category === 'standard') return true;
            if (p.category === 'form' || p.isForm) {
              return !isExcludedGenderForm(p);
            }
            return false;
          });
        }

        if (activeColl.trackShiny) {
          if (activeColl.categoryType === 'shadow') {
            result = result.filter(p => Boolean(p.hasShadowShiny));
          } else {
            result = result.filter(p => p.hasShiny);
          }
        }
      }
    }

    // 1b. Filter by Shiny Only (either toggle is on, or in custom mode with trackShiny)
    if (filters.shinyOnly) {
      if (mode === 'shadow' || (mode === 'custom' && activeColl?.categoryType === 'shadow')) {
        result = result.filter(p => Boolean(p.hasShadowShiny));
      } else {
        result = result.filter(p => p.hasShiny);
      }
    }

    // 1c. Filter by Shadow Only (toggle is on)
    if (filters.shadowOnly) {
      result = result.filter(p => Boolean(p.hasShadow));
    }

    // 1d. Base forms only: hide Megas, regional / alternate forms and costumes
    if (filters.baseFormsOnly && mode !== 'mega' && mode !== 'costume' && mode !== 'form') {
      result = result.filter(p =>
        p.category !== 'mega' && !p.isMega &&
        p.category !== 'costume' && !p.isCostume &&
        p.category !== 'form' && !p.isForm
      );
    }

    // 2. Filter by Generation / Region
    if (filters.generation !== 'all') {
      result = result.filter(p => isPokemonInRegion(p, filters.generation));
    }

    return result;
  }, [pokemonList, mode, activeColl, filters.showGenderTracking, filters.includeBaseInForms, filters.shinyOnly, filters.shadowOnly, filters.baseFormsOnly, filters.generation]);

  // Typing in the search box stays responsive; the grid re-filters at lower priority
  const deferredSearch = useDeferredValue(filters.search);

  // Filtered Pokémon list (scope pool + type, availability, status, search, sort)
  const filteredPokemon = useMemo(() => {
    let result = scopePool;

    // 3. Filter by Type (any of the selected types)
    if (filters.types.length > 0) {
      const wanted = new Set(filters.types.map(t => t.toLowerCase()));
      result = result.filter(
        p => wanted.has(p.type1.toLowerCase()) || Boolean(p.type2 && wanted.has(p.type2.toLowerCase()))
      );
    }

    // 3b. Filter by Availability (any of the selected ways to get it)
    if (filters.availability.length > 0) {
      result = result.filter(p => filters.availability.some(a => matchesAvailabilityFilter(p, a)));
    }

    // 4. Filter by Caught Status
    if (filters.status === 'caught') {
      result = result.filter(isCaughtInView);
    } else if (filters.status === 'uncaught') {
      result = result.filter(p => !isCaughtInView(p));
    }

    // 5. Search Filter (Name, Dex Number, Form Name, Smart Keywords: crypto/shadow, shiny, mega)
    if (deferredSearch.trim()) {
      const rawQuery = deferredSearch.trim().toLowerCase();
      let q = rawQuery;
      let requireShadow = false;
      let requireShiny = false;
      let requireMega = false;

      if (q === 'crypto' || q === 'shadow' || q === 'schatten') {
        requireShadow = true;
        q = '';
      } else if (q.startsWith('crypto ') || q.startsWith('shadow ') || q.startsWith('schatten ')) {
        requireShadow = true;
        q = q.replace(/^(crypto|shadow|schatten)\s+/, '');
      }

      if (q === 'shiny' || q === 'schillernd' || q === 'schillernde') {
        requireShiny = true;
        q = '';
      } else if (q.startsWith('shiny ') || q.startsWith('schillernd ')) {
        requireShiny = true;
        q = q.replace(/^(shiny|schillernd)\s+/, '');
      }

      if (q === 'mega') {
        requireMega = true;
        q = '';
      } else if (q.startsWith('mega ')) {
        requireMega = true;
        q = q.replace(/^mega\s+/, '');
      }

      const nr = parseInt(q, 10);
      result = result.filter(p => {
        if (requireShadow && !p.hasShadow) return false;
        if (requireShiny && !p.hasShiny) return false;
        if (requireMega && !(p.category === 'mega' || p.isMega)) return false;

        if (!q) return true;
        if (!isNaN(nr) && p.dexNr === nr) return true;
        if (p.name.toLowerCase().includes(q)) return true;
        if (p.formName && p.formName.toLowerCase().includes(q)) return true;
        if (p.names && Object.values(p.names).some(n => n.toLowerCase().includes(q))) return true;
        if (p.type1.toLowerCase().includes(q)) return true;
        if (p.type2 && p.type2.toLowerCase().includes(q)) return true;

        // Availability Tag search (egg, event, biome, paid, evolution, regional, incense, etc.)
        const availTag = getPrimaryAvailabilityTag(p);
        if (availTag) {
          if (availTag.label.toLowerCase().includes(q)) return true;
          if (availTag.shortLabel && availTag.shortLabel.toLowerCase().includes(q)) return true;
          if (availTag.type.toLowerCase().includes(q)) return true;
        }
        if ((q === 'egg' || q === 'eggs') && availTag?.type === 'egg_exclusive') return true;
        if (q === 'event' && (availTag?.type === 'event_exclusive' || p.category === 'costume' || p.isCostume)) return true;
        if (q === 'biome' && availTag?.type === 'biome') return true;
        if ((q === 'paid' || q === 'ticket') && availTag?.type === 'paid_research') return true;
        if ((q === 'evolution' || q === 'evo') && availTag?.type === 'evolution_only') return true;
        if (q === 'regional' && (availTag?.shortLabel === 'Regional' || isRegionalForm(p))) return true;
        if ((q === 'incense' || q === 'daily') && availTag?.label.toLowerCase().includes('incense')) return true;

        return false;
      });
    }

    // 6. Sort Order: Guarantee Base Form ALWAYS precedes Alternate & Gender Forms!
    // (copy first: scopePool is shared with the stats memo and must not be mutated)
    return [...result].sort((a, b) => {
      // Region first, so Alolan Vulpix sorts under Alola and not next to Kantonian Vulpix
      if (filters.sortBy === 'regionAsc') {
        const r = regionRank(a) - regionRank(b);
        if (r !== 0) return r;
      }
      if (a.dexNr === b.dexNr) {
        return compareFormsWithinSpecies(a, b);
      }

      if (filters.sortBy === 'dexDesc') {
        return b.dexNr - a.dexNr;
      } else if (filters.sortBy === 'nameAsc') {
        return a.name.localeCompare(b.name);
      } else if (filters.sortBy === 'typeAsc') {
        return a.type1.localeCompare(b.type1) || a.dexNr - b.dexNr;
      } else {
        return a.dexNr - b.dexNr;
      }
    });
  }, [scopePool, filters.types, filters.availability, filters.status, filters.sortBy, deferredSearch, isCaughtInView]);

  const markRegionCaught = useCallback(async (generation: number | 'all', caught: boolean) => {
    const targetIds = filteredPokemon
      .filter(p => generation === 'all' || isPokemonInRegion(p, generation))
      .map(p => p.id);
    await markBatchCaught(targetIds, caught);
  }, [filteredPokemon, markBatchCaught]);

  // Stats calculation for current view
  const currentViewStats = useMemo(() => {
    return toStat(scopePool.filter(isCaughtInView).length, scopePool.length);
  }, [scopePool, isCaughtInView]);

  // Mark everything matching the current filters (region, type, search...) caught / not caught
  const markFilteredCaught = useCallback(async (caught: boolean) => {
    await markBatchCaught(filteredPokemon.map(p => p.id), caught);
  }, [filteredPokemon, markBatchCaught]);

  // Trigger celebration only when the user actually completes the current view
  // (not on app start or when switching to a view that is already complete)
  const statsKey = `${activeAccountId}|${activeScope}|${filters.generation}|${filters.shinyOnly}|${filters.shadowOnly}|${filters.baseFormsOnly}|${filters.showGenderTracking}|${filters.includeBaseInForms}`;
  const lastStatsRef = useRef<{ key: string; caught: number; total: number } | null>(null);
  useEffect(() => {
    const prev = lastStatsRef.current;
    const { caught, total } = currentViewStats;
    lastStatsRef.current = { key: statsKey, caught, total };
    if (loading || !prev || prev.key !== statsKey) return;
    if (total > 0 && caught === total && prev.caught < prev.total) {
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  }, [currentViewStats, statsKey, loading]);

  // Export / Import
  const exportBackup = useCallback(async (collectionId?: string): Promise<BackupData | SingleCollectionBackup> => {
    return await storage.exportBackup(collectionId);
  }, []);

  const importBackup = useCallback(async (backup: any, specificCollectionId?: string) => {
    const result = await storage.importBackup(backup, specificCollectionId);
    await refreshData();
    return result;
  }, [refreshData]);

  const resetScopeProgress = useCallback(async () => {
    await storage.resetProgress(activeAccountId, activeScope);
    await refreshData();
  }, [activeAccountId, activeScope, refreshData]);

  const resetAllProgress = useCallback(async () => {
    await storage.resetProgress(activeAccountId);
    await refreshData();
  }, [activeAccountId, refreshData]);

  return {
    listIsCurrent: loadedScope === `${activeAccountId}|${activeScope}`,
    accounts,
    activeAccountId,
    activeScope,
    switchAccount,
    createAccount,
    renameAccount,
    deleteAccount,
    pokemonList,
    filteredPokemon,
    collections,
    mode,
    filters,
    loading,
    storageStatus,
    currentViewStats,
    theme,
    themePreference,
    setThemePreference,
    toggleTheme,
    isCaughtInView,
    markFilteredCaught,
    setMode,
    setFilters,
    toggleCaught,
    toggleShiny,
    toggleFeature,
    markBatchCaught,
    markRegionCaught,
    createCollection,
    deleteCollection,
    deleteAllCollections,
    toggleCollectionItem,
    setCollectionItems,
    exportBackup,
    importBackup,
    resetScopeProgress,
    resetAllProgress,
    refreshData
  };
}
