/**
 * RestartButton.tsx — "Restart" in the room's top-left corner.
 *
 * Asks first, then erases everything this browser has saved (decks and tape
 * reels) and reloads the page, so the intro plays and the room starts fresh.
 */

import { useEffect, useState } from 'react';
import { Moon, RotateCcw, Sun, Volume2, VolumeX } from 'lucide-react';
import { getTheme, onThemeChange, setTheme, THEME_KEY } from '../lib/theme.js';
import { isMuted, onMutedChange, setMuted, SOUND_KEY } from '../lib/sound.js';
import { SAVED_DECKS_KEY } from '../lib/savedDecks.js';
import { REELS_KEY } from './RoomStateProvider.js';
import { NAME_KEY } from '../lib/shareLink.js';

/** Every localStorage key Punchline writes. */
export const ALL_KEYS = [SAVED_DECKS_KEY, REELS_KEY, NAME_KEY, 'punchline.tour.v1', SOUND_KEY, THEME_KEY];

export function restartRoom(): void {
  try {
    for (const k of ALL_KEYS) globalThis.localStorage?.removeItem(k);
  } catch {
    /* storage unavailable: nothing to clear */
  }
  globalThis.location?.reload();
}

export function RestartButton({ onSkipTour }: { onSkipTour?: () => void } = {}) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="room__restart" onClick={(e) => e.stopPropagation()}>
      {!asking ? (
        <div className="room__restart-row">
          <button type="button" className="room__restart-btn" onClick={() => setAsking(true)}>
            <RotateCcw size={14} aria-hidden="true" />
            Restart
          </button>
          <SoundToggle />
          <ThemeToggle />
          {onSkipTour && (
            <button type="button" className="room__restart-btn" onClick={onSkipTour}>
              Skip tour
            </button>
          )}
        </div>
      ) : (
        <div className="room__restart-confirm" role="alertdialog" aria-label="Restart Punchline?">
          <p>Start over? This erases your decks, tape reels and name on this device.</p>
          <div className="room__restart-actions">
            <button type="button" className="room__restart-yes" onClick={restartRoom}>
              Start over
            </button>
            <button type="button" className="room__restart-no" onClick={() => setAsking(false)} autoFocus>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Sound on / off (remembered on this device). */
export function SoundToggle() {
  const [muted, setM] = useState(isMuted);
  useEffect(() => onMutedChange(setM), []);
  return (
    <button
      type="button"
      className="room__restart-btn"
      aria-pressed={!muted}
      aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
      onClick={() => setMuted(!muted)}
    >
      {muted ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
      <span className="room__btn-text--hide-sm">{muted ? 'Sound off' : 'Sound on'}</span>
    </button>
  );
}

/** Day / Night ("after hours") room. */
export function ThemeToggle() {
  const [theme, setT] = useState(getTheme);
  useEffect(() => onThemeChange(setT), []);
  const night = theme === 'night';
  return (
    <button
      type="button"
      className="room__restart-btn"
      aria-pressed={night}
      aria-label={night ? 'Switch to day' : 'Switch to night'}
      onClick={() => setTheme(night ? 'day' : 'night')}
    >
      {night ? <Sun size={14} aria-hidden="true" /> : <Moon size={14} aria-hidden="true" />}
      <span className="room__btn-text--hide-sm">{night ? 'Day' : 'Night'}</span>
    </button>
  );
}
