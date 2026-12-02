/**
 * KeypunchStation.tsx — the Keypunch station's controls (Requirement 6).
 *
 * Renders the existing `Compose` flow inside the station panel. When the user
 * punches a deck, the keypunch in the room animates (card steps along the
 * track, keys flash) and the finished deck goes straight onto the Card stack:
 * the keypunch worked on its own, not through the computer.
 */

import { useEffect, useRef } from 'react';
import { Compose } from '../../pages/Compose.js';
import { useDeckStore } from '../DeckStoreProvider.js';
import { useOptionalRoomState } from '../RoomStateProvider.js';

const PUNCH_MS = 2600;

export function KeypunchStation() {
  const store = useDeckStore();
  const room = useOptionalRoomState();
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  return (
    <div className="keypunch-station">
      <Compose
        onDeckFinished={(message, from) => {
          store.addDeck(message, 'created', from);
          if (!room) return;
          room.pulse('keypunch', 'punch', PUNCH_MS);
          room.addLog(`Keypunch → Card stack: punched "${message.length > 24 ? `${message.slice(0, 23)}…` : message}"`);
          if (timer.current !== null) window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => room.pulse('stack', 'add', 900), PUNCH_MS - 300);
        }}
      />
    </div>
  );
}
