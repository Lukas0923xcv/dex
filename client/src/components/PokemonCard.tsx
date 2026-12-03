import React, { useEffect, useState } from 'react';
import { Check, Flame, Info, Sparkles } from 'lucide-react';
import { Pokemon } from '../types';
import { getEffectiveSprite } from '../utils/typeColors';
import { dexNo, typeClass, TypeBadges, typeVars } from './ui';

export type CardState = 'none' | 'caught' | 'shiny';

/** "Pikachu (Party Hat)" → ["Pikachu", "Party Hat"] */
export function splitName(name: string): [string, string | null] {
  const m = name.match(/^(.*?)\s*\((.+)\)\s*$/);
  return m ? [m[1], m[2]] : [name, null];
}

export function spriteCandidates(p: Pokemon, shiny: boolean): string[] {
  return [
    getEffectiveSprite(p, shiny),
    shiny ? p.fallbackShinyUrl : p.fallbackSpriteUrl,
    p.officialArtworkUrl,
  ].filter(Boolean) as string[];
}

/** Sprite that walks through the fallbacks (GO icon → HOME render → artwork) on load errors */
export const Sprite: React.FC<{ pokemon: Pokemon; shiny: boolean; className?: string; size?: number }> = ({ pokemon, shiny, className, size }) => {
  const [idx, setIdx] = useState(0);
  useEffect(() => setIdx(0), [pokemon.id, shiny]);
  const list = spriteCandidates(pokemon, shiny);
  return (
    <img
      src={list[idx] || list[0] || ''}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      width={size}
      height={size}
      className={className}
      onError={() => setIdx(i => (i < list.length - 1 ? i + 1 : i))}
    />
  );
};

interface PokemonCardProps {
  pokemon: Pokemon;
  state: CardState;
  shadow: boolean;
  large: boolean;
  shinySprite: boolean;
}

/**
 * Plain card: no listeners of its own. The grid handles tap (toggle), long-press /
 * right-click (details) and the hover info button through one delegated handler.
 */
export const PokemonCard: React.FC<PokemonCardProps> = React.memo(({ pokemon: p, state, shadow, large, shinySprite }) => {
  const [name, form] = splitName(p.name);
  const stateText = state === 'shiny' ? 'shiny caught' : state === 'caught' ? 'caught' : 'not caught';
  const cls = `pcard ${large ? 'lg' : ''} ${state === 'caught' ? 'is-c' : state === 'shiny' ? 'is-s' : ''} ${shadow ? 'is-sh' : ''}`;
  return (
    <div
      role="button"
      tabIndex={0}
      data-id={p.id}
      aria-pressed={state !== 'none'}
      aria-label={`${dexNo(p.dexNr)} ${p.name}, ${stateText}${shadow ? ', shadow caught' : ''}`}
      className={cls}
      style={typeVars(p.type1, p.type2)}
    >
      <span className="cn">{dexNo(p.dexNr)}</span>
      <span className="cb" aria-hidden="true">
        {state === 'shiny' ? <Sparkles className="w-3 h-3" strokeWidth={2.6} /> : <Check className="w-3 h-3" strokeWidth={3} />}
      </span>
      <span className="well">
        <Sprite pokemon={p} shiny={shinySprite} className="sprite" />
      </span>
      <span className="nm" title={p.name}>{name}</span>
      {form && <span className="fm" title={form}>{form}</span>}
      {large ? (
        <TypeBadges type1={p.type1} type2={p.type2} className="tys" />
      ) : (
        <span className="pips" aria-hidden="true">
          <i className={`pip ${typeClass(p.type1)}`} />
          {p.type2 && <i className={`pip ${typeClass(p.type2)}`} />}
        </span>
      )}
      <span className="sh" aria-hidden="true"><Flame className="w-3 h-3" /></span>
      <button type="button" className="info" data-action="info" tabIndex={-1} aria-label={`Details for ${p.name}`}>
        <Info className="w-3.5 h-3.5" />
      </button>
    </div>
  );
});
PokemonCard.displayName = 'PokemonCard';
