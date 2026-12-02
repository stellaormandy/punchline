/**
 * theme.ts — Day / Night ("after hours") room. Stored on this device and
 * applied as <html data-theme="night"> so the intro and the room match.
 */

export const THEME_KEY = 'punchline.theme.v1';
export type Theme = 'day' | 'night';

const listeners = new Set<(t: Theme) => void>();

export function getTheme(): Theme {
  try {
    return globalThis.localStorage?.getItem(THEME_KEY) === 'night' ? 'night' : 'day';
  } catch {
    return 'day';
  }
}

function apply(t: Theme) {
  if (typeof document === 'undefined') return;
  if (t === 'night') document.documentElement.dataset.theme = 'night';
  else delete document.documentElement.dataset.theme;
}

export function setTheme(t: Theme): void {
  try {
    globalThis.localStorage?.setItem(THEME_KEY, t);
  } catch {
    /* ignore */
  }
  apply(t);
  for (const l of listeners) l(t);
}

export function onThemeChange(fn: (t: Theme) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Apply the saved theme as soon as this module loads (before first paint).
apply(getTheme());
