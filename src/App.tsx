/**
 * App.tsx — root shell.
 *
 * The app's primary navigation surface is the single explorable Room canvas
 * (Requirement 1.1), which replaces the old bottom tab bar / page routing. The
 * Room owns the always-light `.room-scope` and its own `role="application"`
 * canvas, so no extra wrapper or tab bar is needed here (5.1, 15.7, 15.8).
 *
 * The whole Room is mounted inside `DeckStoreProvider` so every station shares
 * one saved-decks store (created, received, stack, tape, sorter), and inside
 * `RoomStateProvider` for shared room state.
 */

import { useState } from 'react';
import './lib/theme.js';
import { DeckStoreProvider } from './components/DeckStoreProvider.js';
import { RoomStateProvider } from './components/RoomStateProvider.js';
import { Room } from './components/Room.js';
import { IntroSplash } from './components/IntroSplash.js';
import { SharedDeckLanding } from './components/SharedDeckLanding.js';

export function App() {
  // The opening intro animation plays over the room once per page load. The
  // intro itself wakes the machines up along the data path, so the room
  // underneath is already fully awake and simply shows as the intro fades
  // (no second wake-up).
  const [showIntro, setShowIntro] = useState(true);

  return (
    <DeckStoreProvider>
      <RoomStateProvider>
        <Room />
      </RoomStateProvider>
      {showIntro && <IntroSplash onDone={() => setShowIntro(false)} />}
      <SharedDeckLanding />
    </DeckStoreProvider>
  );
}