/**
 * usePrefersReducedMotion.ts — reactive `prefers-reduced-motion` check.
 *
 * Mirrors the one-off check used in Keypunch.tsx, but as a hook that updates
 * if the OS setting changes mid-session, so the Room, its pan controller, and
 * the zoom transitions can all honour Reduced_Motion_Mode (Requirements 1.7,
 * 2.4, 14.6). SSR-safe: returns false when `window` is unavailable.
 */

import { useEffect, useState } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

function readPreference(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(QUERY).matches;
}

/** True when the browser reports `prefers-reduced-motion: reduce`. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(readPreference);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia(QUERY);
    const onChange = () => setReduced(mql.matches);
    onChange();
    // addEventListener is the modern API; guard for older Safari's addListener.
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, []);

  return reduced;
}
