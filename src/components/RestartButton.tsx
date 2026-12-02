/**
 * RestartButton.tsx — "Restart" in the room's top-left corner.
 *
 * Asks first, then erases everything this browser has saved (decks and tape
 * reels) and reloads the page, so the intro plays and the room starts fresh.
 */

import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { SAVED_DECKS_KEY } from '../lib/savedDecks.js';
import { REELS_KEY } from './RoomStateProvider.js';

export function restartRoom(): void {
  try {
    globalThis.localStorage?.removeItem(SAVED_DECKS_KEY);
    globalThis.localStorage?.removeItem(REELS_KEY);
  } catch {
    /* storage unavailable: nothing to clear */
  }
  globalThis.location?.reload();
}

export function RestartButton() {
  const [asking, setAsking] = useState(false);
  return (
    <div className="room__restart" onClick={(e) => e.stopPropagation()}>
      {!asking ? (
        <button type="button" className="room__restart-btn" onClick={() => setAsking(true)}>
          <RotateCcw size={14} aria-hidden="true" />
          Restart
        </button>
      ) : (
        <div className="room__restart-confirm" role="alertdialog" aria-label="Restart Punchline?">
          <p>Start over? This erases your decks and tape reels on this device.</p>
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
