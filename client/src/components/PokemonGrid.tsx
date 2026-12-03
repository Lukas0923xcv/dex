import React, { useCallback, useMemo, useRef } from 'react';
import { Pokemon } from '../types';
import { useApp } from '../context/AppContext';
import { CardState, PokemonCard } from './PokemonCard';
import { LogoMark } from './Logo';

const LONG_PRESS_MS = 450;

/** Decides how a card looks in the current view */
export function useCardStateFn() {
  const { mode, activeCollection, filters, isCaughtInView } = useApp();
  const shinyView = mode === 'shiny' || Boolean(mode === 'custom' && activeCollection?.trackShiny) || Boolean(filters.shinyOnly);
  const shadowView = mode === 'shadow' || Boolean(mode === 'custom' && activeCollection?.categoryType === 'shadow');
  return useMemo(() => ({
    shinyView,
    stateOf: (p: Pokemon): CardState => (isCaughtInView(p) ? (shinyView ? 'shiny' : 'caught') : 'none'),
    shadowOf: (p: Pokemon) => Boolean(p.shadowCaught) && !shadowView,
  }), [shinyView, shadowView, isCaughtInView]);
}

/**
 * Delegated pointer / keyboard handling for a container of cards (`[data-id]`):
 * tap toggles, long-press or right-click opens details, the info button opens details.
 */
export function useCardEvents(byId: Map<string, Pokemon>) {
  const { tapPokemon, openDetail } = useApp();
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const suppressClickUntil = useRef(0);

  const find = (target: EventTarget | null) => {
    const el = (target as HTMLElement | null)?.closest?.('[data-id]') as HTMLElement | null;
    return el ? byId.get(el.dataset.id || '') : undefined;
  };
  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  };

  return {
    onClick: useCallback((e: React.MouseEvent) => {
      const p = find(e.target);
      if (!p) return;
      if (Date.now() < suppressClickUntil.current) return;
      if ((e.target as HTMLElement).closest('[data-action="info"]')) {
        openDetail(p);
        return;
      }
      tapPokemon(p);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [byId, tapPokemon, openDetail]),
    onContextMenu: useCallback((e: React.MouseEvent) => {
      const p = find(e.target);
      if (!p) return;
      e.preventDefault();
      clear();
      suppressClickUntil.current = Date.now() + 600;
      openDetail(p);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [byId, openDetail]),
    onPointerDown: useCallback((e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      const p = find(e.target);
      if (!p) return;
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = window.setTimeout(() => {
        timer.current = null;
        suppressClickUntil.current = Date.now() + 800;
        navigator.vibrate?.(8);
        openDetail(p);
      }, LONG_PRESS_MS);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [byId, openDetail]),
    onPointerMove: useCallback((e: React.PointerEvent) => {
      if (!start.current) return;
      if (Math.abs(e.clientX - start.current.x) > 10 || Math.abs(e.clientY - start.current.y) > 10) clear();
    }, []),
    onPointerUp: useCallback(() => clear(), []),
    onPointerCancel: useCallback(() => clear(), []),
    onKeyDown: useCallback((e: React.KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (!el.dataset?.id) return;
      const p = byId.get(el.dataset.id);
      if (!p) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        tapPokemon(p);
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        openDetail(p);
      }
    }, [byId, tapPokemon, openDetail]),
  };
}

export const PokemonGrid: React.FC<{ pokemonList: Pokemon[] }> = ({ pokemonList }) => {
  const { isWide, cardSize } = useApp();
  const { stateOf, shadowOf, shinyView } = useCardStateFn();
  const byId = useMemo(() => new Map(pokemonList.map(p => [p.id, p])), [pokemonList]);
  const events = useCardEvents(byId);
  const large = isWide && cardSize === 'large';

  return (
    <div
      className={`grid gap-1.5 sm:gap-2 ${large ? 'grid-cols-[repeat(auto-fill,minmax(128px,1fr))]' : 'grid-cols-4 sm:grid-cols-[repeat(auto-fill,minmax(92px,1fr))]'}`}
      {...events}
    >
      {pokemonList.map(p => (
        <PokemonCard
          key={p.id}
          pokemon={p}
          state={stateOf(p)}
          shadow={shadowOf(p)}
          large={large}
          shinySprite={shinyView}
        />
      ))}
    </div>
  );
};

export const SkeletonGrid: React.FC<{ count?: number; large?: boolean }> = ({ count = 14, large = true }) => (
  <div className={`grid gap-1.5 sm:gap-2 ${large ? 'grid-cols-4 sm:grid-cols-[repeat(auto-fill,minmax(128px,1fr))]' : 'grid-cols-4'}`} aria-hidden="true">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="rounded-[14px] border border-line flex flex-col items-center gap-2 pt-5 pb-3 px-2 sk-anim">
        <div className="sk !rounded-full w-[60px] h-[60px] sm:w-[84px] sm:h-[84px]" />
        <div className="sk h-2.5 w-3/5" />
        <div className="sk h-2.5 w-2/5" />
      </div>
    ))}
  </div>
);

/** First load: app shell with skeleton cards, never a blocking spinner */
export const LoadingScreen: React.FC = () => (
  <div className="min-h-screen px-4 lg:px-8 pt-6" aria-busy="true" aria-label="Loading the dex">
    <div className="flex items-center gap-2.5 mb-6">
      <LogoMark />
      <span className="dsp text-[17px] font-bold">GO Dex Tracker</span>
    </div>
    <div className="sk h-7 w-48 mb-3" />
    <div className="sk h-1.5 w-full max-w-[420px] mb-6" />
    <SkeletonGrid count={16} />
  </div>
);
