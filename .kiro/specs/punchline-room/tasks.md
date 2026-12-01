# Implementation Plan: Punchline Room

## Overview

This plan builds the Punchline Room navigation and presentation layer on top of the
existing, unchanged `src/lib` core (`hollerith`, `deck`, `geometry`, `render`,
`decodeImage`, `thenVsNowContent`) and the existing `Compose` flow, `Card`,
`Keypunch`, `BottomSheet`, and `HoleTooltip` components. Work is sequenced to match
the requested build order:

1. Room canvas + panning (pure `pan.ts` + tests, `usePan`, Room shell, elastic clamp,
   inertia, reduced-motion), mini-map / jump-to, keyboard arrow panning and
   Enter-to-open, always-light theme scope, and the dot-grid background.
2. Core loop: Keypunch station (wrap existing `Compose`), the shared saved-decks store
   (`savedDecks.ts` pure logic + fast-check property tests, `useDeckStore`,
   localStorage persistence with version tag and corrupt/quota fallback), and the Card
   stack station (browse/flip, select, delete, send, origin indicator).
3. Card reader station: a newly built decode UI over the existing `decodeImage.ts`.
4. Tape drives station, Printer station, and Sorter station.

The two `Card.tsx` display bug fixes are scheduled with the foundational work: the
printed-text offset fix early, and the full-card-visibility fix with the Room layout.
The existing encoding, deck model, geometry, `render.ts`, and `decodeImage.ts` behavior
and the existing automated test suite are not modified; a non-regression task runs the
full existing suite.

## Tasks

- [ ] 1. Establish Room foundation: always-light theme scope, dot-grid background, and layout constants
  - Add a `.room-scope` class in the styles that redeclares the light `--color-*` tokens and sets `color-scheme: light`, so the Room renders light regardless of the OS color-scheme preference without editing the shared dark-mode `:root` block
  - Render the Room background as a white surface with a subtle dot-grid pattern (CSS radial-gradient tile)
  - Create a single `StationDef[]` layout constant (station `id`, `label`, world-pixel `pos`, compass `dir`) as the one source of truth that the pan clamp, mini-map, and arrow hints all derive from, with the six stations placed by direction (tape=left, printer=up, stack=top-right, reader=right, keypunch=bottom-right, sorter=down) around the centered "punchline" title
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 1.1_

- [ ] 2. Fix Card.tsx printed-text overlap with Row 12 (DOM-only bug fix)
  - In `Card.tsx`, move the printed characters into the Top_Margin above Row 12 so no printed glyph overlaps a Row-12 hole, by changing the `printed.map(...)` `top` offset to a y derived from `rowY(12) - HOLE_H/2 - <text height>` while keeping the existing per-column `left: colX(col)` horizontal alignment
  - Do not change `geometry.ts`, `render.ts`, encoding, or the image format; this is a display-only offset change to the DOM `Card`
  - _Requirements: 13.1, 13.2, 15.4, 15.5_

- [ ] 3. Implement pure pan math in src/lib/pan.ts
  - [ ] 3.1 Implement clampOffset, isWithinBounds, and nearestInBounds
    - Create `src/lib/pan.ts` with `Offset`, `PanBounds`, `clampOffset(o, b, elastic)` (hard clamp when `elastic` is 0; diminishing-returns rubber-band overflow up to `elastic` px past each edge otherwise), `isWithinBounds(o, b)`, and `nearestInBounds(o, b)` (hard clamp / spring-back target)
    - Keep this module pure with no React or DOM imports
    - _Requirements: 1.8, 1.9, 1.10, 1.11_

  - [ ]* 3.2 Write property test for pan clamp bounds (pan.test.ts)
    - **Property 8: Pan clamp keeps the offset within bounds plus elastic range**
    - **Validates: Requirements 1.8, 1.9, 1.11**
    - fast-check, ≥100 runs; arbitrary offsets, bounds, and elastic ≥ 0; assert the result never exceeds a bound by more than `elastic` per axis, and that `elastic = 0` lands within the hard bounds
    - Tag with `// Feature: punchline-room, Property 8`

  - [ ]* 3.3 Write property test for clamp idempotence and nearestInBounds projection (pan.test.ts)
    - **Property 9: Clamp is idempotent at rest and nearestInBounds is a projection**
    - **Validates: Requirements 1.8, 1.10, 1.11**
    - fast-check, ≥100 runs; assert `clampOffset(o, b, elastic) == o` for in-bounds `o`, and `nearestInBounds(o, b)` is in-bounds and equals `o` when already in-bounds; include zero-size bounds and exactly-on-edge examples
    - Tag with `// Feature: punchline-room, Property 9`

- [ ] 4. Implement the usePan hook (pointer wiring, inertia, spring-back, reduced motion)
  - Create a `usePan(bounds, reducedMotion)` hook returning `{ offset, scale, bind, panTo, nudge }`
  - Use unified Pointer Events (`pointerdown`/`pointermove`/`pointerup`) with `setPointerCapture` so a drag works for mouse and touch and keeps tracking when it leaves the element; drag updates `offset = dragStartOffset + (pointer - dragStartPointer)` and records recent samples to estimate release velocity
  - On release with motion allowed, run a `requestAnimationFrame` inertia loop (`v *= friction`) that clamps each frame via `clampOffset`, and switch to a spring that pulls to `nearestInBounds` when out of bounds; under reduced motion, skip inertia/spring and snap to `nearestInBounds` immediately
  - Call `clampOffset` with a positive elastic limit during drag (rubber-band) and apply the translate via `transform: translate3d(x, y, 0) scale(s)` in the consuming component
  - _Requirements: 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 14.6_

- [ ] 5. Build the Room shell, station framing, and overview arrow hints
  - [ ] 5.1 Implement the Room canvas, StationFrame, and overview↔focused state machine
    - Create `Room.tsx` (pannable viewport + inner world element) that renders all six stations from the `StationDef[]` constant on the single canvas and spreads `usePan().bind`
    - Center the initial view on the "punchline" title and show directional arrow hints toward each station while centered on the title
    - Derive the pan `PanBounds` from the station layout so the view cannot move into empty space beyond the outermost stations
    - Create `StationFrame.tsx` that shows a station illustration in overview, mounts a controls panel when focused, provides a Back control, and shows a plain-language "How it really worked" note (no trademarks or company names); add placeholder inline-SVG illustration components under `src/components/illustrations/`
    - Wire the Room overview↔focused state machine: tap/Enter opens a station and zooms via a Framer Motion spring; Back returns to overview; under reduced motion apply the transform with no transition
    - Ensure station panels that contain a card are scrollable with bottom padding including `env(safe-area-inset-bottom)`, and the card wrapper reserves room for `CARD_HEIGHT * scale` plus the top-margin text, so the full card (through Row 9) is never hidden behind on-screen navigation (full-card-visibility fix)
    - _Requirements: 1.1, 1.2, 1.3, 1.8, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 5.4, 13.3_

  - [ ]* 5.2 Write example tests for Room overview, arrow-key nudge, and open/back
    - Assert the Room renders all six stations and centers on the title initially (1.1, 1.2); an arrow-key nudge changes the offset in the expected direction (4.1); opening a station mounts its panel and Back returns to overview (2.1–2.3); reduced-motion path applies the transform without transition (2.4)
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3, 2.4, 4.1_

- [ ] 6. Add keyboard navigation for the Room and stations
  - Make the Room world element focusable (`tabIndex=0`) so arrow keys pan a fixed step via `usePan().nudge`
  - Make each station a focusable element in a roving-tabindex group so arrow/Tab moves focus between stations, easing the view toward the focused station
  - Open the focused station on Enter (equivalent to a tap)
  - _Requirements: 4.1, 4.2, 4.3, 14.3_

- [ ] 7. Build the Mini_Map and jump-to menu
  - [ ] 7.1 Implement the MiniMap schematic and jump-to behavior
    - Create `MiniMap.tsx`: a fixed-position scaled schematic with a dot per station (from the layout constant) and a rectangle showing the current viewport
    - Subscribe to the live pan offset so the viewport rectangle tracks during a pan
    - On selecting a station dot, compute its centering offset and hand it to `usePan().panTo` to move the view to that station
    - _Requirements: 3.1, 3.2, 3.3_

  - [ ]* 7.2 Write example test for mini-map jump-to
    - Assert selecting a station in the mini-map calls `panTo` with that station's centering offset
    - _Requirements: 3.2_

- [ ] 8. Replace App.tsx tab-bar navigation with the Room shell
  - Remove the bottom tab bar and page-switching state from `App.tsx` and render the Room shell (wrapped in the `.room-scope`) as the app's primary navigation surface
  - Mount the `DeckStoreProvider` (created in task 9) around the Room so stations share one store
  - _Requirements: 1.1, 5.1, 15.7, 15.8_

- [ ] 9. Implement the shared saved-decks store logic in src/lib/savedDecks.ts
  - [ ] 9.1 Implement serialize/deserialize, hydrate, sort, and pure reducers
    - Create `src/lib/savedDecks.ts` with `SAVED_DECKS_VERSION = 1`, the localStorage key constant `"punchline.savedDecks.v1"`, and types `DeckOrigin`, `SavedDeckRecord`, `SavedDecksEnvelope`, `SavedDeck`, `SortKey`
    - Implement `serializeDecks(records)` and `deserializeDecks(raw)` (never throws; returns `[]` on malformed JSON, wrong shape, or unknown version; a record missing `origin` loads with `origin` defaulted to `'created'`)
    - Implement `hydrate(records)` that rebuilds `cards` via the existing `buildDeck(message)` (no re-specification of encoding), and `sortDecks(decks, key)` returning a new, stably ordered permutation (`newest`/`oldest` by `created`, `az` by `message.localeCompare`, `length` by `message.length`)
    - Implement pure reducer helpers `addRecord(records, message, origin)` (prepend a new record with a generated id and `created` timestamp) and `removeRecord(records, id)` so store mutations are testable without React
    - Keep this module pure with no React imports
    - _Requirements: 8.1, 8.2, 8.4, 9.1, 11.1, 11.2, 11.3, 11.4, 11.8, 12.1, 12.3, 12.4, 12.6, 15.1_

  - [ ]* 9.2 Write property test for serialization round-trip including origin (savedDecks.test.ts)
    - **Property 1: Saved-decks serialization round-trip preserves origin**
    - **Validates: Requirements 12.1, 12.3, 12.6**
    - fast-check, ≥100 runs; arrays of records with arbitrary message/created/id and arbitrary `origin`; assert `deserializeDecks(serializeDecks(records))` equals the original records including `origin`
    - Tag with `// Feature: punchline-room, Property 1`

  - [ ]* 9.3 Write property test that deserialize never throws and rejects corrupt data (savedDecks.test.ts)
    - **Property 2: Deserialize never throws and rejects corrupt data**
    - **Validates: Requirements 12.4**
    - fast-check, ≥100 runs; arbitrary strings, malformed JSON, wrong shapes, and bad version tags; assert a `SavedDeckRecord[]` is returned without throwing, and `[]` for non-current-version envelopes; include unit examples for `null`, `""`, `"not json"`, wrong version, and missing required fields
    - Tag with `// Feature: punchline-room, Property 2`

  - [ ]* 9.4 Write property test that missing origin loads as 'created' (savedDecks.test.ts)
    - **Property 3: Missing origin loads as 'created'**
    - **Validates: Requirements 12.1, 12.6**
    - fast-check, ≥100 runs; valid envelopes with `origin` omitted from some/all records; assert omitted ones gain `origin === 'created'`, specified ones keep their value, and the envelope is not treated as corrupt
    - Tag with `// Feature: punchline-room, Property 3`

  - [ ]* 9.5 Write property test that hydration reproduces deck cards deterministically (savedDecks.test.ts)
    - **Property 4: Hydration reproduces deck cards deterministically**
    - **Validates: Requirements 6.2, 6.3, 12.1, 15.1**
    - fast-check, ≥100 runs; arbitrary sanitised messages ≤720 chars; assert `hydrate` cards equal `buildDeck(record.message)` and hydrating the same record twice gives identical cards; include the 720-char boundary example
    - Tag with `// Feature: punchline-room, Property 4`

  - [ ]* 9.6 Write property test for sort permutation, order, and stability (savedDecks.test.ts)
    - **Property 5: Sort is a correctly ordered, stable permutation**
    - **Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.8**
    - fast-check, ≥100 runs; arbitrary deck lists with mixed origins and all four sort keys; assert same multiset of ids (origin never affects ordering), non-decreasing by the key's comparator, and stability among equal keys
    - Tag with `// Feature: punchline-room, Property 5`

  - [ ]* 9.7 Write property test that addRecord grows the store and places the deck on top (savedDecks.test.ts)
    - **Property 6: Adding a deck grows the store and places it on top**
    - **Validates: Requirements 6.4, 6.5, 7.14, 7.15, 8.2, 12.6**
    - fast-check, ≥100 runs; arbitrary start state, message, and arbitrary `origin`; assert count grows by one and index 0 has that message and that origin (received prepends exactly as created)
    - Tag with `// Feature: punchline-room, Property 6`

  - [ ]* 9.8 Write property test that removeRecord removes exactly the chosen deck (savedDecks.test.ts)
    - **Property 7: Delete removes exactly the chosen deck**
    - **Validates: Requirements 8.4, 12.3**
    - fast-check, ≥100 runs; arbitrary state and a present id; assert the id is gone and remaining ids keep their relative order
    - Tag with `// Feature: punchline-room, Property 7`

- [ ] 10. Implement the DeckStoreProvider / useDeckStore hook with persistence
  - Create a React context/provider exposing `DeckStore` (`decks`, `addDeck(message, origin?)`, `addReceivedDeck(message)`, `deleteDeck(id)`, `selectDeck(id)`, `selectedId`, `sortDecks(key)`, `lastSavedAt`, `lastLoadedAt`) that wraps the pure reducers and `hydrate` from `savedDecks.ts`
  - Load records on mount (`deserializeDecks` from localStorage), hydrate them, set `lastLoadedAt`; persist with `serializeDecks` on every add/delete/reorder and set `lastSavedAt`
  - Wrap writes in try/catch so quota/private-mode failures keep in-memory state, show a non-blocking notice, and produce no uncaught exception or console error; fall back to in-memory only when localStorage is unavailable
  - `addDeck` defaults `origin` to `'created'`; `addReceivedDeck` is `addDeck(message, 'received')`; new decks are prepended regardless of origin
  - _Requirements: 6.4, 6.5, 7.14, 7.15, 8.1, 8.2, 9.1, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 14.7_

- [ ] 11. Checkpoint - foundation and store
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 12. Build the Keypunch station (wrap existing Compose)
  - Create `src/components/stations/KeypunchStation.tsx` that renders the existing `Compose` flow inside the station panel, with a short no-trademark "How it really worked" note
  - Adapt `Compose` only to accept an `onDeckFinished(message)` callback (leave its build/encode/animation logic unchanged); on finish, call `store.addDeck(message)` so the new deck is persisted with `origin` `'created'` and prepended on top of the stack
  - Produce decks via the existing deck rules (columns 1–72 text, 73–80 sequence) with the existing 10-card / 720-char limits — no change to `deck.ts`
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 15.2_

- [ ] 13. Build the Card stack station (browse, flip, select, delete, send, origin indicator)
  - [ ] 13.1 Implement the Card stack station UI and controls
    - Create `src/components/stations/CardStackStation.tsx` that renders `store.decks` (both `'created'` and `'received'`) as an overlapping, flippable stack using the existing `Card` renderer, placing newly added decks on top
    - Support flipping through the stack and selecting any deck (`store.selectDeck`); delete the selected deck via `store.deleteDeck`
    - Send the selected deck using the existing `Compose` Web Share pattern: render via `renderDeckToBlob`, then `navigator.canShare({ files })` → `navigator.share`, else download the PNG
    - Show a visible origin indicator on each deck (distinct icon + text, e.g. "Created" vs "Received", not color alone) driven by `deck.origin`
    - Keep the existing `HoleTooltip` tap-to-learn wired for cards shown here; provide alt text via the existing `Card` `aria-label`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 14.1, 14.2, 14.5_

  - [ ]* 13.2 Write example tests for Card stack send fallback and origin indicator
    - Assert `navigator.canShare` true → `share` called with a file; false → download path (8.5, 8.6); and a stack mixing `'created'` and `'received'` decks renders both with the matching origin badge/label (distinct icon + text, not color-only) (8.1, 8.8)
    - _Requirements: 8.1, 8.5, 8.6, 8.8_

- [ ] 14. Build the Card reader station decode flow (upload, drag-drop, decode)
  - Create `src/components/stations/CardReaderStation.tsx` with a `DecodeState` machine (`idle` → `decoding` → `revealing`/`done`, or `error`), a file input control, and a drag-and-drop target that both feed one file to the existing `decodeImageFile(blob)` from `decodeImage.ts` (no change to that library), with a no-trademark "How it really worked" note
  - While decoding, show the `ReaderSvg` illustration with `TapeReelsSvg` spinning when motion is allowed and static under reduced motion
  - On success, reveal decoded characters one column at a time when motion is allowed (component-level animation driven by a character index; `src/lib` untouched) and show the full message at once under reduced motion
  - Map decode results to warnings: thrown unreadable image → error banner (7.9); `missing-card` warning → incomplete-deck banner (7.10); `unreadable-col`/`out-of-order` → per-card "card N looks corrupt" banner (7.11)
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 15.3, 15.8_

- [ ] 15. Wire Then vs Now view and Save-to-stack (received) into the Card reader station
  - [ ] 15.1 Implement Then vs Now view, decoded-message lift, and Save-to-stack
    - On a successful decode, render the Then_Vs_Now_View from the existing `thenVsNow(message)` in `thenVsNowContent.ts` (no change to that content)
    - Lift the decoded message to Room-level state so the Printer station can show it
    - In the `done` state only (not on error), show a "Save to stack" control that calls `store.addReceivedDeck(message)` once (guard against duplicate saves), prepending the decoded deck onto the stack and persisting it with `origin` `'received'`
    - _Requirements: 7.12, 7.13, 7.14, 7.15_

  - [ ]* 15.2 Write example tests for the Card reader decode UI
    - With a mocked `decodeImageFile`: success shows the message and then-vs-now panel and feeds the printer; a thrown error shows the unreadable banner; `missing-card`/`unreadable-col` warnings show the right banner; the "Save to stack" control appears only in `done` and calls `store.addReceivedDeck(message)` once
    - _Requirements: 7.9, 7.10, 7.11, 7.12, 7.13, 7.14, 7.15_

- [ ] 16. Checkpoint - core loop (keypunch, stack, reader)
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 17. Build the Tape drives station
  - Create `src/components/stations/TapeDrivesStation.tsx`: an inline-SVG cabinet with two reels that reads/writes the same shared store, with a no-trademark "How it really worked" note
  - Watch `store.lastSavedAt` and `store.lastLoadedAt`; animate the two reels spinning on a change when motion is allowed, and render a no-op visual under reduced motion
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

- [ ] 18. Build the Printer station
  - Create `src/components/stations/PrinterStation.tsx` that shows the most recent decoded message (from Room-level state set by the Card reader station) on a paper strip
  - Reveal the message one line at a time (Framer Motion stagger) when motion is allowed, and show it all at once under reduced motion
  - _Requirements: 10.1, 10.2, 10.3_

- [ ] 19. Build the Sorter station
  - Create `src/components/stations/SorterStation.tsx`: a segmented control for `newest | oldest | az | length` that calls `store.sortDecks(key)`, with a no-trademark "How it really worked" note
  - Animate cards "flying into bins" before the stack settles into the new order when motion is allowed, and apply the ordering with no animation under reduced motion
  - Ensure the Card stack reflects the new order and that `'received'` decks are ordered together with `'created'` decks under the same criterion
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8_

- [ ] 20. Verify no regressions against the existing test suite
  - Run the full existing suite (`hollerith`, `deck`, `geometry`, `render`, `decodeImage`, `imageRoundTrip`, `thenVsNowContent`, `explainCol`, `setup`) with `vitest --run` and confirm it passes unmodified, preserving the Hollerith encoding (80 columns, 12 rows), the shared deck image format (geometry + corner fiducials), and image round-trip behavior
  - Do not edit any existing test; this task only runs them and confirms the new/bug-fix code is additive
  - _Requirements: 15.4, 15.5, 15.6_

- [ ] 21. Final checkpoint - full experience
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP; all are property-based or example/integration tests.
- Property-based test sub-tasks (3.2, 3.3, 9.2–9.8) use fast-check at ≥100 runs, live under `tests/` mirroring `src/lib`, and each references a specific design property and the requirements clause it validates.
- Pure logic stays in `src/lib` (`pan.ts`, `savedDecks.ts`) with no React; animations live in components only.
- The encoding, deck model, geometry, `render.ts`, and `decodeImage.ts` behavior, the shared image format, and the existing test suite are not changed; task 20 confirms non-regression.
- The printed-text bug fix (task 2) is scheduled early alongside foundational work; the full-card-visibility fix is folded into the Room layout (task 5); task 8 removes the old tab-bar navigation.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2", "3.1"] },
    { "id": 1, "tasks": ["3.2", "3.3", "4"] },
    { "id": 2, "tasks": ["5.1"] },
    { "id": 3, "tasks": ["5.2", "6", "7.1"] },
    { "id": 4, "tasks": ["7.2", "9.1"] },
    { "id": 5, "tasks": ["9.2", "9.3", "9.4", "9.5", "9.6", "9.7", "9.8", "10"] },
    { "id": 6, "tasks": ["8"] },
    { "id": 7, "tasks": ["11"] },
    { "id": 8, "tasks": ["12", "13.1"] },
    { "id": 9, "tasks": ["13.2", "14"] },
    { "id": 10, "tasks": ["15.1"] },
    { "id": 11, "tasks": ["15.2"] },
    { "id": 12, "tasks": ["16"] },
    { "id": 13, "tasks": ["17", "18", "19"] },
    { "id": 14, "tasks": ["20"] },
    { "id": 15, "tasks": ["21"] }
  ]
}
```
