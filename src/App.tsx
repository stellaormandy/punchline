/**
 * App.tsx — root shell.
 *
 * The app's primary navigation surface is the single explorable Room canvas
 * (Requirement 1.1), which replaces the old bottom tab bar / page routing. The
 * Room owns the always-light `.room-scope` and its own pannable `role="application"`
 * canvas, so no extra wrapper or tab bar is needed here (5.1, 15.7, 15.8).
 *
 * The whole Room is mounted inside `DeckStoreProvider` so every station shares
 * one saved-decks store (created, received, stack, tape, sorter).
 */

import { DeckStoreProvider } from './components/DeckStoreProvider.js';
import { RoomStateProvider } from './components/RoomStateProvider.js';
import { Room } from './components/Room.js';

export function App() {
  return (
    <DeckStoreProvider>
      <RoomStateProvider>
        <Room />
      </RoomStateProvider>
    </DeckStoreProvider>
  );
}
