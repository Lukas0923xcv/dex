import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronRight, Copy, LayoutGrid, Plus, Upload } from 'lucide-react';
import { CollectionCategoryType, Pokemon } from '../types';
import { LIST_COLORS, LIST_TYPE_LABELS, useApp } from '../context/AppContext';
import { AI_PROMPT_TEMPLATE, DexListCollectionSpec, parseDexListText, resolveDexListCollection } from '../utils/dexListImport';
import { isPokemonInRegion } from '../utils/regions';
import { REGIONS } from '../components/FilterPanel';
import { Segmented, dexNo, fmt, typeVars } from '../components/ui';
import { Sprite, splitName } from '../components/PokemonCard';

type DraftType = 'normal' | 'shiny' | 'lucky' | 'shadow' | 'purified' | 'mega' | 'dynamax' | 'gigantamax' | 'event';
const DRAFT_TYPES: DraftType[] = ['normal', 'shiny', 'lucky', 'shadow', 'purified', 'mega', 'dynamax', 'gigantamax', 'event'];

type TrackerKey = 'trackHundo' | 'trackGender' | 'trackBackground' | 'trackSize';
const TRACKERS: Array<{ key: TrackerKey; label: string }> = [
  { key: 'trackHundo', label: '100%' },
  { key: 'trackGender', label: 'Gender' },
  { key: 'trackBackground', label: 'Background' },
  { key: 'trackSize', label: 'Size' },
];

/** Every Pokémon of a list type, optionally for one region (quick fill) */
function quickFillIds(type: DraftType, region: number | 'all', all: Pokemon[]): string[] {
  let list = region === 'all' ? all : all.filter(p => isPokemonInRegion(p, region));
  if (type === 'mega') list = list.filter(p => p.category === 'mega' || p.isMega);
  else if (type === 'dynamax' || type === 'gigantamax') list = list.filter(p => p.category === type);
  else if (type === 'event') list = list.filter(p => p.category === 'costume' || p.isCostume);
  else {
    list = list.filter(p => (p.category === 'standard' || p.category === 'form') && !p.isGenderDifference);
    if (type === 'shadow' || type === 'purified') list = list.filter(p => p.hasShadow);
  }
  if (type === 'shiny') list = list.filter(p => p.hasShiny);
  return list.map(p => p.id);
}

function joinNumbers(nums: number[]): string {
  const shown = nums.slice(0, 6).map(n => `#${dexNo(n)}`);
  const rest = nums.length - shown.length;
  if (rest > 0) return `${shown.join(', ')} and ${rest} more`;
  if (shown.length <= 1) return shown.join('');
  return `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

const SpriteStrip: React.FC<{ pokemon: Pokemon[]; max?: number }> = ({ pokemon, max = 4 }) => (
  <span className="flex items-center gap-1">
    {pokemon.slice(0, max).map(p => (
      <span key={p.id} className="well tw !w-10 !h-10" style={typeVars(p.type1, p.type2)}><Sprite pokemon={p} shiny={false} className="w-9 h-9 object-contain" /></span>
    ))}
    {pokemon.length > max && <span className="text-[12px] text-ink-2 tnum pl-1">+{fmt(pokemon.length - max)}</span>}
  </span>
);

/* ------------------------------------------------------------------ New list */

const NewListForm: React.FC<{ desktop: boolean }> = ({ desktop }) => {
  const { pokemonList, collections, createCollection, selectCollection, openPicker, showToast, setPage } = useApp();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(() => LIST_COLORS[collections.length % LIST_COLORS.length]);
  const [type, setType] = useState<DraftType>('normal');
  const [trackers, setTrackers] = useState<Record<TrackerKey, boolean>>({ trackHundo: false, trackGender: false, trackBackground: false, trackSize: false });
  const [ids, setIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState(false);

  const byId = useMemo(() => new Map(pokemonList.map(p => [p.id, p])), [pokemonList]);
  const selected = useMemo(() => ids.map(id => byId.get(id)).filter(Boolean) as Pokemon[], [ids, byId]);

  const reset = () => {
    setName(''); setDescription(''); setType('normal'); setIds([]);
    setTrackers({ trackHundo: false, trackGender: false, trackBackground: false, trackSize: false });
    setColor(LIST_COLORS[(collections.length + 1) % LIST_COLORS.length]);
  };

  const choose = () => openPicker({
    kind: 'draft',
    ids,
    categoryType: type === 'shiny' ? 'normal' : type,
    onSave: setIds,
  });

  const create = async () => {
    const n = name.trim();
    if (!n) { setNameError(true); return; }
    try {
      setSaving(true);
      const categoryType: CollectionCategoryType = type === 'shiny' ? 'normal' : type;
      const c = await createCollection(n, description.trim(), color, {
        categoryType,
        variantMode: 'multi',
        trackShiny: type === 'shiny',
        ...trackers,
        includeGenderForms: false,
        pokemonIds: ids,
      });
      showToast({ message: `${n} created` });
      reset();
      if (c?.id) selectCollection(c.id);
    } catch (err: any) {
      showToast({ message: `Could not create list: ${err?.message || err}` });
    } finally {
      setSaving(false);
    }
  };

  const typeLabel = LIST_TYPE_LABELS[type];
  const fill = (v: string) => {
    if (!v) return;
    const region = v === 'all' ? 'all' : Number(v);
    const next = quickFillIds(type, region, pokemonList);
    setIds(next);
    showToast({ message: `${fmt(next.length)} Pokémon selected` });
  };

  const fillSelect = (
    <select
      className="btn btn-outline btn-sm appearance-none bg-transparent !pr-3"
      value=""
      onChange={e => fill(e.target.value)}
      aria-label="Quick fill from a region"
    >
      <option value="" disabled>Quick fill…</option>
      {REGIONS.filter(r => r.id !== 0).map(r => (
        <option key={String(r.id)} value={String(r.id)}>{r.id === 'all' ? `Every ${typeLabel === 'Normal' ? 'Pokémon' : typeLabel}` : r.label}</option>
      ))}
    </select>
  );

  return (
    <form className="space-y-5" onSubmit={e => { e.preventDefault(); create(); }}>
      {desktop && <h2 className="dsp text-[20px] font-bold">New list</h2>}
      <div>
        <label className="lbl" htmlFor="nl-name">Name</label>
        <input
          id="nl-name"
          className="inp"
          value={name}
          onChange={e => { setName(e.target.value); setNameError(false); }}
          placeholder="e.g. Kanto hundo hunt"
          maxLength={60}
          aria-invalid={nameError}
        />
        {nameError && <p className="text-danger text-[13px] mt-1.5">Give the list a name.</p>}
      </div>
      <div>
        <label className="lbl" htmlFor="nl-desc">Description <span className="font-normal text-ink-2">optional</span></label>
        <input id="nl-desc" className="inp" value={description} onChange={e => setDescription(e.target.value)} placeholder="What is this list for?" maxLength={140} />
      </div>
      <div>
        <span className="lbl">Colour</span>
        <div className="flex flex-wrap gap-3">
          {LIST_COLORS.map(c => (
            <button key={c} type="button" className="sw" style={{ background: c }} aria-pressed={color === c} aria-label={`Colour ${c}`} onClick={() => setColor(c)} />
          ))}
        </div>
      </div>
      <div>
        <span className="lbl">List type</span>
        <div className="flex flex-wrap gap-2">
          {DRAFT_TYPES.map(t => (
            <button key={t} type="button" className="chip" aria-pressed={type === t} onClick={() => setType(t)}>{LIST_TYPE_LABELS[t]}</button>
          ))}
        </div>
      </div>
      <div>
        <span className="lbl">Extra trackers per Pokémon</span>
        <div className="flex flex-wrap gap-2">
          {TRACKERS.map(t => (
            <button
              key={t.key}
              type="button"
              className={`chip sm ${trackers[t.key] ? '' : '!border-dashed'}`}
              aria-pressed={trackers[t.key]}
              onClick={() => setTrackers(prev => ({ ...prev, [t.key]: !prev[t.key] }))}
            >
              {trackers[t.key] && <Check className="w-3.5 h-3.5" />}{t.label}
            </button>
          ))}
        </div>
        <p className="text-[12px] text-ink-2 mt-1.5">{type === 'shiny' ? 'Shiny is what this list counts.' : 'Shiny always gets its own column in the list layout.'}</p>
      </div>

      {desktop ? (
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="lbl !mb-0">Pokémon · <span className="tnum">{fmt(ids.length)}</span> selected</span>
            <span className="ml-auto flex items-center gap-2">
              {fillSelect}
              <button type="button" className="btn btn-ghost btn-sm !text-accent-ink" onClick={choose}><Plus className="w-4 h-4" />Choose Pokémon</button>
            </span>
          </div>
          {selected.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {selected.slice(0, 11).map(p => (
                <div key={p.id} className="pcard is-c !w-[76px] !h-[86px] !pt-2" title={p.name} style={typeVars(p.type1, p.type2)}>
                  <span className="well !w-11 !h-11"><Sprite pokemon={p} shiny={false} className="sprite !w-10 !h-10" /></span>
                  <span className="nm !text-[11px]">{splitName(p.name)[0]}</span>
                </div>
              ))}
              {selected.length > 11 && (
                <button type="button" onClick={choose} className="w-[76px] h-[86px] rounded-[12px] bg-surface-2 grid place-items-center text-[13px] font-semibold text-ink-2 tnum">
                  +{fmt(selected.length - 11)}
                </button>
              )}
            </div>
          ) : (
            <p className="text-[13px] text-ink-2">No Pokémon chosen: the list shows every {typeLabel === 'Normal' ? 'species and form' : `${typeLabel} entry`} until you pick some.</p>
          )}
        </div>
      ) : (
        <div>
          <button type="button" className="w-full flex items-center gap-3 h-14 px-4 rounded-[12px] border border-line-strong bg-surface" onClick={choose}>
            <LayoutGrid className="w-5 h-5" />
            <span className="flex-1 text-left font-medium">Choose Pokémon</span>
            <span className="text-ink-2 tnum text-[14px]">{fmt(ids.length)} selected</span>
            <ChevronRight className="w-5 h-5 text-ink-2" />
          </button>
          <div className="flex items-center gap-2 mt-2">
            {selected.length > 0 ? <SpriteStrip pokemon={selected} max={5} /> : <span className="text-[12px] text-ink-2">Empty lists show every {typeLabel === 'Normal' ? 'species and form' : `${typeLabel} entry`}.</span>}
            <span className="ml-auto">{fillSelect}</span>
          </div>
        </div>
      )}

      <div className={desktop ? 'flex justify-end gap-2 pt-1' : ''}>
        {desktop && <button type="button" className="btn btn-ghost" onClick={() => { reset(); setPage('lists'); }}>Cancel</button>}
        <button type="submit" className={`btn btn-primary ${desktop ? '' : 'w-full !h-12'}`} disabled={saving}>
          {saving && <span className="spin" />}Create list
        </button>
      </div>
    </form>
  );
};

/* ------------------------------------------------------------------ Import */

const ImportForm: React.FC<{ desktop: boolean }> = ({ desktop }) => {
  const { pokemonList, collections, createCollection, selectCollection, importBackup, showToast, bumpStats, setPage } = useApp();
  const [text, setText] = useState('');
  const [listName, setListName] = useState('');
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const byId = useMemo(() => new Map(pokemonList.map(p => [p.id, p])), [pokemonList]);

  const isPlainNumbers = text.trim() !== '' && !/^\s*(```(json)?\s*)?[[{]/i.test(text);
  const preview = useMemo(() => {
    if (!text.trim()) return null;
    try {
      const specs = parseDexListText(text, listName.trim() || 'Imported list');
      return { resolved: specs.map(s => resolveDexListCollection(s, pokemonList)), error: null as string | null };
    } catch (err: any) {
      return { resolved: [], error: String(err?.message || err) };
    }
  }, [text, listName, pokemonList]);

  const usable = preview?.resolved.filter(r => r.pokemonIds.length > 0) || [];
  const total = usable.reduce((n, r) => n + r.pokemonIds.length, 0);

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_PROMPT_TEMPLATE);
      showToast({ message: 'AI prompt copied' });
    } catch {
      window.prompt('Copy this prompt:', AI_PROMPT_TEMPLATE);
    }
  };

  const importSpecs = async (specs: DexListCollectionSpec[]) => {
    const resolved = specs.map(s => resolveDexListCollection(s, pokemonList)).filter(r => r.pokemonIds.length > 0);
    if (resolved.length === 0) throw new Error('None of the dex numbers matched a Pokémon.');
    let lastId: string | null = null;
    for (const [i, r] of resolved.entries()) {
      const { spec } = r;
      const hasVariants = spec.includeForms || spec.includeMegas || spec.includeCostumes || spec.includeDynamax || spec.includeGigantamax;
      const created = await createCollection(
        spec.name,
        spec.description || '',
        spec.color || LIST_COLORS[(collections.length + i) % LIST_COLORS.length],
        {
          categoryType: spec.categoryType,
          variantMode: hasVariants ? 'multi' : 'single',
          trackShiny: spec.trackShiny,
          includeGenderForms: false,
          pokemonIds: r.pokemonIds,
        }
      );
      if (created?.id) lastId = created.id;
    }
    return { count: resolved.length, lastId };
  };

  const runImport = async () => {
    if (importing || !preview || usable.length === 0) return;
    try {
      setImporting(true);
      const specs = parseDexListText(text, listName.trim() || 'Imported list');
      const res = await importSpecs(specs);
      setText('');
      setListName('');
      showToast({ message: res.count === 1 ? `Imported ${specs.find(s => s)?.name}` : `Imported ${res.count} lists` });
      if (res.lastId) selectCollection(res.lastId);
    } catch (err: any) {
      showToast({ message: `Import failed: ${err?.message || err}` });
    } finally {
      setImporting(false);
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const content = await file.text();
    let json: any = null;
    try { json = JSON.parse(content); } catch { /* lenient parse happens in the preview */ }
    if (json && json.app && json.data) {
      const isList = json.type === 'collection' || Boolean(json.data.collection);
      if (!isList && !window.confirm('This file is a full backup. Restoring it replaces progress and lists. Continue?')) return;
      try {
        const res = await importBackup(json);
        bumpStats();
        showToast({ message: res?.mode === 'collection' ? `Imported ${res.collectionName || 'list'}` : 'Backup restored' });
        setPage('lists');
      } catch (err: any) {
        showToast({ message: `Import failed: ${err?.message || err}` });
      }
      return;
    }
    setText(content);
    if (!listName.trim()) setListName(file.name.replace(/\.json$/i, ''));
  };

  const skippedNotes = (preview?.resolved || []).flatMap(r => {
    const notes: string[] = [];
    const prefix = (preview?.resolved.length || 0) > 1 ? `${r.spec.name}: ` : '';
    const skipped = r.unknownNumbers.length + r.missingVariantNumbers.length;
    if (skipped > 0) {
      const parts: string[] = [];
      if (r.unknownNumbers.length) parts.push(`${joinNumbers(r.unknownNumbers)} ${r.unknownNumbers.length === 1 ? 'is' : 'are'} not in Pokémon GO`);
      if (r.missingVariantNumbers.length) parts.push(`${joinNumbers(r.missingVariantNumbers)} ${r.missingVariantNumbers.length === 1 ? 'has' : 'have'} no ${LIST_TYPE_LABELS[r.spec.categoryType] || r.spec.categoryType} form`);
      notes.push(`${prefix}${skipped} of ${r.spec.dexNumbers.length} numbers were skipped: ${parts.join('; ')}.`);
    }
    if (r.spec.invalidTokens.length) notes.push(`${prefix}Ignored “${r.spec.invalidTokens.slice(0, 5).join('”, “')}”.`);
    return notes;
  });

  const fileInput = <input ref={fileRef} type="file" accept=".json,application/json,text/plain" className="hidden" onChange={onFile} />;

  return (
    <div className="space-y-4">
      {fileInput}
      <div className="flex items-center gap-3">
        {desktop
          ? <h2 className="dsp text-[20px] font-bold flex-1">Import Dex List</h2>
          : <label className="lbl !mb-0 flex-1" htmlFor="imp-text">Dex List JSON</label>}
        <button type="button" className={desktop ? 'btn btn-outline btn-sm' : 'flex items-center gap-1.5 text-[14px] font-medium text-accent-ink h-9'} onClick={copyPrompt}>
          <Copy className="w-4 h-4" />Copy AI prompt
        </button>
      </div>
      {desktop && <p className="text-[14px] text-ink-2 -mt-1">Paste JSON with a name and dex numbers. Ask an AI with the prompt, then paste its answer here.</p>}
      <textarea
        id="imp-text"
        className="ta font-mono !text-[13px] min-h-[140px]"
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder={'{\n  "name": "Kanto starters",\n  "dex": "1, 4, 7"\n}'}
        spellCheck={false}
        aria-label="Dex List JSON"
      />
      {isPlainNumbers && (
        <div>
          <label className="lbl" htmlFor="imp-name">List name</label>
          <input id="imp-name" className="inp" value={listName} onChange={e => setListName(e.target.value)} placeholder="Imported list" />
        </div>
      )}

      {preview?.error && (
        <p className="flex gap-2 text-danger text-[14px] font-medium"><AlertCircle className="w-4 h-4 mt-0.5 flex-none" />{preview.error}</p>
      )}
      {preview && !preview.error && (
        <>
          {usable.length > 0 ? (
            <p className="flex items-center gap-2 text-accent-ink text-[14px] font-semibold">
              <Check className="w-4 h-4" />Valid · {usable.length > 1 ? `${usable.length} lists · ` : ''}{fmt(total)} Pokémon found
            </p>
          ) : (
            <p className="flex gap-2 text-danger text-[14px] font-medium"><AlertCircle className="w-4 h-4 mt-0.5 flex-none" />None of the dex numbers matched a Pokémon.</p>
          )}
          {skippedNotes.map((n, i) => (
            <p key={i} className="flex gap-2 text-danger text-[13px]"><AlertCircle className="w-4 h-4 mt-0.5 flex-none" />{n}</p>
          ))}
          {usable.map((r, i) => (
            <div key={i} className="flex items-center gap-3 rounded-[12px] border border-line p-3 bg-surface">
              <span className="w-1.5 self-stretch rounded-full" style={{ background: r.spec.color || LIST_COLORS[(collections.length + i) % LIST_COLORS.length] }} />
              <span className="flex-1 min-w-0">
                <span className="block font-semibold truncate">{r.spec.name}</span>
                <span className="block text-[13px] text-ink-2">New list · {LIST_TYPE_LABELS[r.spec.trackShiny && r.spec.categoryType === 'normal' ? 'shiny' : r.spec.categoryType] || 'Normal'} · {fmt(r.pokemonIds.length)}</span>
              </span>
              <SpriteStrip pokemon={r.pokemonIds.map(id => byId.get(id)).filter(Boolean) as Pokemon[]} max={desktop ? 5 : 3} />
            </div>
          ))}
        </>
      )}

      {desktop ? (
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-outline" onClick={() => fileRef.current?.click()}><Upload className="w-4 h-4" />From file</button>
          <button type="button" className="btn btn-primary" onClick={runImport} disabled={importing || usable.length === 0}>
            {importing && <span className="spin" />}
            {usable.length > 1 ? `Import ${usable.length} lists` : `Import ${fmt(total)} Pokémon`}
          </button>
        </div>
      ) : (
        <>
          <button type="button" className="btn btn-primary w-full !h-12" onClick={runImport} disabled={importing || usable.length === 0}>
            {importing && <span className="spin" />}
            {usable.length > 1 ? `Import ${usable.length} lists` : 'Import list'}
          </button>
          <div className="flex items-center gap-3 text-[13px] text-ink-2"><span className="flex-1 h-px bg-line" />or<span className="flex-1 h-px bg-line" /></div>
          <button type="button" className="w-full h-14 rounded-[12px] border border-dashed border-line-strong flex items-center justify-center gap-2 font-medium" onClick={() => fileRef.current?.click()}>
            <Upload className="w-4 h-4" />Import list file (.json)
          </button>
          <p className="text-center text-[13px] text-ink-2">Full backups are in Settings › Data.</p>
        </>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ Page */

export const StudioView: React.FC = () => {
  const { isDesktop, studioTab, setStudioTab } = useApp();

  if (isDesktop) {
    return (
      <div className="px-8 pt-7 pb-10 max-w-[1120px]">
        <div className="cap mb-1">Collection Studio</div>
        <h1 className="dsp text-[32px] leading-[40px] font-bold mb-6">Create or import a list</h1>
        <div className="grid grid-cols-2 gap-5 items-start">
          <section className="panel p-6"><NewListForm desktop /></section>
          <section className="panel p-6"><ImportForm desktop /></section>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pt-[max(16px,env(safe-area-inset-top))] pb-6">
      <h1 className="dsp text-[28px] leading-[36px] font-bold mb-4">Studio</h1>
      <Segmented
        className="w-full mb-5"
        options={[{ value: 'new', label: 'New list' }, { value: 'import', label: 'Import' }]}
        value={studioTab}
        onChange={setStudioTab}
        ariaLabel="Studio mode"
      />
      {studioTab === 'new' ? <NewListForm desktop={false} /> : <ImportForm desktop={false} />}
    </div>
  );
};
