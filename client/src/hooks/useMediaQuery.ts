import { useEffect, useState } from 'react';

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [query]);
  return matches;
}

/** Sidebar layout, centred modals, right-side filter panel (pointer input). */
export const useIsDesktop = () => useMediaQuery('(min-width: 1024px)');
/** Large cards with full type badges (tablet and up). */
export const useIsWide = () => useMediaQuery('(min-width: 640px)');
