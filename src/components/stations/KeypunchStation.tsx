/**
 * KeypunchStation.tsx — the Keypunch station's controls (Requirement 6).
 *
 * Renders the existing `Compose` flow unchanged inside the station panel so the
 * user types a message and punches a Deck using the existing deck rules
 * (columns 1–72 message text, columns 73–80 sequence number) and the existing
 * 10-card / 720-character limits (6.1, 6.2, 6.3, 15.2). When a deck is finished
 * (punched), `Compose` calls `onDeckFinished(message)`; this station forwards
 * the sanitised message to `store.addDeck(message)`, which prepends the new
 * deck on top of the stack and persists it with a `'created'` origin (6.4, 6.5).
 *
 * The build/encode/animation logic stays entirely inside `Compose`; this
 * component only wires the finish callback to the shared saved-decks store.
 */

import { Compose } from '../../pages/Compose.js';
import { useDeckStore } from '../DeckStoreProvider.js';

export function KeypunchStation() {
  const store = useDeckStore();

  return (
    <div className="keypunch-station">
      <Compose onDeckFinished={(message) => store.addDeck(message)} />
    </div>
  );
}
