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
import { DeckStoreProvider } from './components/DeckStoreProvider.js';
import { RoomStateProvider } from './components/RoomStateProvider.js';
import { Room } from './components/Room.js';
import { IntroSplash } from './components/IntroSplash.js';
import { SharedDeckLanding } from './components/SharedDeckLanding.js';

export function App() {
  // The opening tape animation plays over the room once per page load.
  const [showIntro, setShowIntro] = useState(true);
  // The title's letters pop in as the intro fades into the room.
  const [titleReady, setTitleReady] = useState(false);
  return (
    <DeckStoreProvider>
      <RoomStateProvider>
        <Room titleReady={titleReady} />
      </RoomStateProvider>
      {showIntro && (
        <IntroSplash
          onFadeStart={() => setTitleReady(true)}
          onDone={() => {
            setTitleReady(true);
            setShowIntro(false);
          }}
        />
      )}
      <SharedDeckLanding />
    </DeckStoreProvider>
  );
}