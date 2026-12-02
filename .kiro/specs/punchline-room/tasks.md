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
3. Room layout & interaction redesign: a compact station layout, a fit-to-viewport
   Home_View, scale-aware pan bounds, and snap-on-release (magnetic snap to a station
   or home), replacing the earlier inertia-glide/spring-back model and the visible
   recenter button; this runs before the card reader station.
4. Card reader station: a newly built decode UI over the existing `decodeImage.ts`.
5. Tape drives station, Printer station, and Sorter station.

The two `Card.tsx` display bug fixes are scheduled with the foundational work: the
printed-text offset fix early, and the full-card-visibility fix with the Room layout.
The existing encoding, deck model, geometry, `render.ts`, and `decodeImage.ts` behavior
and the existing automated test suite are not modified; a non-regression task runs the
full existing suite.

## Tasks

- [x] 1. Establish Room foundation: always-light theme scope, dot-grid background, and layout constants
  - Add a `.room-scope` class in the styles that redeclares the light `--color-*` tokens and sets `color-scheme: light`, so the Room renders light regardless of the OS color-scheme preference without editing the shared dark-mode `:root` block
  - Render the Room background as a white surface with a subtle dot-grid pattern (CSS radial-gradient tile)
  - Create a single `StationDef[]` layout constant (station `id`, `label`, world-pixel `pos`, compass `dir`) as the one source of truth that the pan clamp, mini-map, and arrow hints all derive from, with the six stations placed by direction (tape=left, printer=up, stack=top-right, reader=right, keypunch=bottom-right, sorter=down) around the centered "punchline" title
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 1.1_

- [x] 2. Fix Card.tsx printed-text overlap with Row 12 (DOM-only bug fix)
  - In `Card.tsx`, move the printed characters into the Top_Margin above Row 12 so no printed glyph overlaps a Row-12 hole, by changing the `printed.map(...)` `top` offset to a y derived from `rowY(12) - HOLE_H/2 - <text height>` while keeping the existing per-column `left: colX(col)` horizontal alignment
  - Do not change `geometry.ts`, `render.ts`, encoding, or the image format; this is a display-only offset change to the DOM `Card`
  - _Requirements: 13.1, 13.2, 15.4, 15.5_

- [x] 3. Implement pure pan math in src/lib/pan.ts
  - [x] 3.1 Implement clampOffset, isWithinBounds, and nearestInBounds
    - Create `src/lib/pan.ts` with `Offset`, `PanBounds`, `clampOffset(o, b, elastic)` (hard clamp when `elastic` is 0; diminishing-returns rubber-band overflow up to `elastic` px past each edge otherwise), `isWithinBounds(o, b)`, and `nearestInBounds(o, b)` (hard clamp / spring-back target)
    - Keep this module pure with no React or DOM imports
    - _Requirements: 1.8, 1.9, 1.10, 1.11_

  - [x]* 3.2 Write property test for pan clamp bounds (pan.test.ts)
    - **Property 8: Pan clamp keeps the offset within bounds plus elastic range**
    - **Validates: Requirements 1.8, 1.9, 1.11**
    - fast-check, ≥100 runs; arbitrary offsets, bounds, and elastic ≥ 0; assert the result never exceeds a bound by more than `elastic` per axis, and that `elastic = 0` lands within the hard bounds
    - Tag with `// Feature: punchline-room, Property 8`

  - [x]* 3.3 Write property test for clamp idempotence and nearestInBounds projection (pan.test.ts)
    - **Property 9: Clamp is idempotent at rest and nearestInBounds is a projection**
    - **Validates: Requirements 1.8, 1.10, 1.11**
    - fast-check, ≥100 runs; assert `clampOffset(o, b, elastic) == o` for in-bounds `o`, and `nearestInBounds(o, b)` is in-bounds and equals `o` when already in-bounds; include zero-size bounds and exactly-on-edge examples
    - Tag with `// Feature: punchline-room, Property 9`

- [x] 4. Implement the usePan hook (pointer wiring, inertia, spring-back, reduced motion)
  - Create a `usePan(bounds, reducedMotion)` hook returning `{ offset, scale, bind, panTo, nudge }`
  - Use unified Pointer Events (`pointerdown`/`pointermove`/`pointerup`) with `setPointerCapture` so a drag works for mouse and touch and keeps tracking when it leaves the element; drag updates `offset = dragStartOffset + (pointer - dragStartPointer)` and records recent samples to estimate release velocity
  - On release with motion allowed, run a `requestAnimationFrame` inertia loop (`v *= friction`) that clamps each frame via `clampOffset`, and switch to a spring that pulls to `nearestInBounds` when out of bounds; under reduced motion, skip inertia/spring and snap to `nearestInBounds` immediately
  - Call `clampOffset` with a positive elastic limit during drag (rubber-band) and apply the translate via `transform: translate3d(x, y, 0) scale(s)` in the consuming component
  - _Requirements: 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 14.6_

- [x] 5. Build the Room shell, station framing, and overview arrow hints
  - [x] 5.1 Implement the Room canvas, StationFrame, and overview↔focused state machine
    - Create `Room.tsx` (pannable viewport + inner world element) that renders all six stations from the `StationDef[]` constant on the single canvas and spreads `usePan().bind`
    - Center the initial view on the "punchline" title and show directional arrow hints toward each station while centered on the title
    - Derive the pan `PanBounds` from the station layout so the view cannot move into empty space beyond the outermost stations
    - Create `StationFrame.tsx` that shows a station illustration in overview, mounts a controls panel when focused, provides a Back control, and shows a plain-language "How it really worked" note (no trademarks or company names); add placeholder inline-SVG illustration components under `src/components/illustrations/`
    - Wire the Room overview↔focused state machine: tap/Enter opens a station and zooms via a Framer Motion spring; Back returns to overview; under reduced motion apply the transform with no transition
    - Ensure station panels that contain a card are scrollable with bottom padding including `env(safe-area-inset-bottom)`, and the card wrapper reserves room for `CARD_HEIGHT * scale` plus the top-margin text, so the full card (through Row 9) is never hidden behind on-screen navigation (full-card-visibility fix)
    - _Requirements: 1.1, 1.2, 1.3, 1.8, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 5.4, 13.3_

  - [x]* 5.2 Write example tests for Room overview, arrow-key nudge, and open/back
    - Assert the Room renders all six stations and centers on the title initially (1.1, 1.2); an arrow-key nudge changes the offset in the expected direction (4.1); opening a station mounts its panel and Back returns to overview (2.1–2.3); reduced-motion path applies the transform without transition (2.4)
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3, 2.4, 4.1_

- [x] 6. Add keyboard navigation for the Room and stations
  - Make the Room world element focusable (`tabIndex=0`) so arrow keys pan a fixed step via `usePan().nudge`
  - Make each station a focusable element in a roving-tabindex group so arrow/Tab moves focus between stations, easing the view toward the focused station
  - Open the focused station on Enter (equivalent to a tap)
  - _Requirements: 4.1, 4.2, 4.3, 14.3_

- [x] 7. Build the Mini_Map and jump-to menu
  - [x] 7.1 Implement the MiniMap schematic and jump-to behavior
    - Create `MiniMap.tsx`: a fixed-position scaled schematic with a dot per station (from the layout constant) and a rectangle showing the current viewport
    - Subscribe to the live pan offset so the viewport rectangle tracks during a pan
    - On selecting a station dot, compute its centering offset and hand it to `usePan().panTo` to move the view to that station
    - _Requirements: 3.1, 3.2, 3.3_

  - [x]* 7.2 Write example test for mini-map jump-to
    - Assert selecting a station in the mini-map calls `panTo` with that station's centering offset
    - _Requirements: 3.2_

- [x] 8. Replace App.tsx tab-bar navigation with the Room shell
  - Remove the bottom tab bar and page-switching state from `App.tsx` and render the Room shell (wrapped in the `.room-scope`) as the app's primary navigation surface
  - Mount the `DeckStoreProvider` (created in task 9) around the Room so stations share one store
  - _Requirements: 1.1, 5.1, 15.7, 15.8_

- [x] 9. Implement the shared saved-decks store logic in src/lib/savedDecks.ts
  - [x] 9.1 Implement serialize/deserialize, hydrate, sort, and pure reducers
    - Create `src/lib/savedDecks.ts` with `SAVED_DECKS_VERSION = 1`, the localStorage key constant `"punchline.savedDecks.v1"`, and types `DeckOrigin`, `SavedDeckRecord`, `SavedDecksEnvelope`, `SavedDeck`, `SortKey`
    - Implement `serializeDecks(records)` and `deserializeDecks(raw)` (never throws; returns `[]` on malformed JSON, wrong shape, or unknown version; a record missing `origin` loads with `origin` defaulted to `'created'`)
    - Implement `hydrate(records)` that rebuilds `cards` via the existing `buildDeck(message)` (no re-specification of encoding), and `sortDecks(decks, key)` returning a new, stably ordered permutation (`newest`/`oldest` by `created`, `az` by `message.localeCompare`, `length` by `message.length`)
    - Implement pure reducer helpers `addRecord(records, message, origin)` (prepend a new record with a generated id and `created` timestamp) and `removeRecord(records, id)` so store mutations are testable without React
    - Keep this module pure with no React imports
    - _Requirements: 8.1, 8.2, 8.4, 9.1, 11.1, 11.2, 11.3, 11.4, 11.8, 12.1, 12.3, 12.4, 12.6, 15.1_

  - [x]* 9.2 Write property test for serialization round-trip including origin (savedDecks.test.ts)
    - **Property 1: Saved-decks serialization round-trip preserves origin**
    - **Validates: Requirements 12.1, 12.3, 12.6**
    - fast-check, ≥100 runs; arrays of records with arbitrary message/created/id and arbitrary `origin`; assert `deserializeDecks(serializeDecks(records))` equals the original records including `origin`
    - Tag with `// Feature: punchline-room, Property 1`

  - [x]* 9.3 Write property test that deserialize never throws and rejects corrupt data (savedDecks.test.ts)
    - **Property 2: Deserialize never throws and rejects corrupt data**
    - **Validates: Requirements 12.4**
    - fast-check, ≥100 runs; arbitrary strings, malformed JSON, wrong shapes, and bad version tags; assert a `SavedDeckRecord[]` is returned without throwing, and `[]` for non-current-version envelopes; include unit examples for `null`, `""`, `"not json"`, wrong version, and missing required fields
    - Tag with `// Feature: punchline-room, Property 2`

  - [x]* 9.4 Write property test that missing origin loads as 'created' (savedDecks.test.ts)
    - **Property 3: Missing origin loads as 'created'**
    - **Validates: Requirements 12.1, 12.6**
    - fast-check, ≥100 runs; valid envelopes with `origin` omitted from some/all records; assert omitted ones gain `origin === 'created'`, specified ones keep their value, and the envelope is not treated as corrupt
    - Tag with `// Feature: punchline-room, Property 3`

  - [x]* 9.5 Write property test that hydration reproduces deck cards deterministically (savedDecks.test.ts)
    - **Property 4: Hydration reproduces deck cards deterministically**
    - **Validates: Requirements 6.2, 6.3, 12.1, 15.1**
    - fast-check, ≥100 runs; arbitrary sanitised messages ≤720 chars; assert `hydrate` cards equal `buildDeck(record.message)` and hydrating the same record twice gives identical cards; include the 720-char boundary example
    - Tag with `// Feature: punchline-room, Property 4`

  - [x]* 9.6 Write property test for sort permutation, order, and stability (savedDecks.test.ts)
    - **Property 5: Sort is a correctly ordered, stable permutation**
    - **Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.8**
    - fast-check, ≥100 runs; arbitrary deck lists with mixed origins and all four sort keys; assert same multiset of ids (origin never affects ordering), non-decreasing by the key's comparator, and stability among equal keys
    - Tag with `// Feature: punchline-room, Property 5`

  - [x]* 9.7 Write property test that addRecord grows the store and places the deck on top (savedDecks.test.ts)
    - **Property 6: Adding a deck grows the store and places it on top**
    - **Validates: Requirements 6.4, 6.5, 7.14, 7.15, 8.2, 12.6**
    - fast-check, ≥100 runs; arbitrary start state, message, and arbitrary `origin`; assert count grows by one and index 0 has that message and that origin (received prepends exactly as created)
    - Tag with `// Feature: punchline-room, Property 6`

  - [x]* 9.8 Write property test that removeRecord removes exactly the chosen deck (savedDecks.test.ts)
    - **Property 7: Delete removes exactly the chosen deck**
    - **Validates: Requirements 8.4, 12.3**
    - fast-check, ≥100 runs; arbitrary state and a present id; assert the id is gone and remaining ids keep their relative order
    - Tag with `// Feature: punchline-room, Property 7`

- [x] 10. Implement the DeckStoreProvider / useDeckStore hook with persistence
  - Create a React context/provider exposing `DeckStore` (`decks`, `addDeck(message, origin?)`, `addReceivedDeck(message)`, `deleteDeck(id)`, `selectDeck(id)`, `selectedId`, `sortDecks(key)`, `lastSavedAt`, `lastLoadedAt`) that wraps the pure reducers and `hydrate` from `savedDecks.ts`
  - Load records on mount (`deserializeDecks` from localStorage), hydrate them, set `lastLoadedAt`; persist with `serializeDecks` on every add/delete/reorder and set `lastSavedAt`
  - Wrap writes in try/catch so quota/private-mode failures keep in-memory state, show a non-blocking notice, and produce no uncaught exception or console error; fall back to in-memory only when localStorage is unavailable
  - `addDeck` defaults `origin` to `'created'`; `addReceivedDeck` is `addDeck(message, 'received')`; new decks are prepended regardless of origin
  - _Requirements: 6.4, 6.5, 7.14, 7.15, 8.1, 8.2, 9.1, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 14.7_

- [x] 11. Checkpoint - foundation and store
  - Ensure all tests pass, ask the user if questions arise.

- [x] 12. Build the Keypunch station (wrap existing Compose)
  - Create `src/components/stations/KeypunchStation.tsx` that renders the existing `Compose` flow inside the station panel, with a short no-trademark "How it really worked" note
  - Adapt `Compose` only to accept an `onDeckFinished(message)` callback (leave its build/encode/animation logic unchanged); on finish, call `store.addDeck(message)` so the new deck is persisted with `origin` `'created'` and prepended on top of the stack
  - Produce decks via the existing deck rules (columns 1–72 text, 73–80 sequence) with the existing 10-card / 720-char limits — no change to `deck.ts`
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 15.2_

- [x] 13. Build the Card stack station (browse, flip, select, delete, send, origin indicator)
  - [x] 13.1 Implement the Card stack station UI and controls
    - Create `src/components/stations/CardStackStation.tsx` that renders `store.decks` (both `'created'` and `'received'`) as an overlapping, flippable stack using the existing `Card` renderer, placing newly added decks on top
    - Support flipping through the stack and selecting any deck (`store.selectDeck`); delete the selected deck via `store.deleteDeck`
    - Send the selected deck using the existing `Compose` Web Share pattern: render via `renderDeckToBlob`, then `navigator.canShare({ files })` → `navigator.share`, else download the PNG
    - Show a visible origin indicator on each deck (distinct icon + text, e.g. "Created" vs "Received", not color alone) driven by `deck.origin`
    - Keep the existing `HoleTooltip` tap-to-learn wired for cards shown here; provide alt text via the existing `Card` `aria-label`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 14.1, 14.2, 14.5_

  - [x]* 13.2 Write example tests for Card stack send fallback and origin indicator
    - Assert `navigator.canShare` true → `share` called with a file; false → download path (8.5, 8.6); and a stack mixing `'created'` and `'received'` decks renders both with the matching origin badge/label (distinct icon + text, not color-only) (8.1, 8.8)
    - _Requirements: 8.1, 8.5, 8.6, 8.8_

- [x] 14. Room layout & interaction redesign (compact layout, fit-to-viewport Home_View, snap-on-release)
  - [x] 14.1 Compact the station layout in src/lib/stations.ts
    - Shrink `SPREAD_X` / `SPREAD_Y` so the station ring is packed closely and the Room's overall bounding box stays compact (no more than ~2.5× the viewport on each axis), while keeping the same direction assignments (tape=left, printer=up, stack=top-right, reader=right, keypunch=bottom-right, sorter=down) and the "punchline" title at the layout center
    - Keep `layoutExtent` and `nextStationInDir` behavior unchanged (the compaction only changes absolute spacing, not relative directions)
    - _Requirements: 1.2, 1.3, 1.4, 5.5_

  - [x] 14.2 Extend src/lib/pan.ts with scale-aware bounds, fit scale, and the magnetic snap selector
    - Add the `Viewport` type and `ViewTarget` type (`{ offset, scale, focusedId }`) matching the design signatures
    - Implement `boundsAt(extent, scale)` returning the negated, scaled layout extent as scale-aware `PanBounds`
    - Implement `fitScale(extent, viewport, margin, maxScale?)` that returns a positive finite scale (default `maxScale` 1) at which the extent grown by `margin` fits inside the viewport on both axes (Home_View fit-to-viewport scale)
    - Implement `snapTarget(args)` that maps the current view-center (from `offset`/`scale`) to the nearest station center or, within `homeThreshold` of `titlePos`, to the Home_View, always returning a station-centered transform at `focusScale` or the Home_View transform at `homeScale`, with its `offset` produced through `boundsAt(extent, scale)` + `nearestInBounds` so it is always within bounds; pure and deterministic
    - Keep `clampOffset`, `isWithinBounds`, and `nearestInBounds` unchanged; keep this module pure with no React or DOM imports
    - _Requirements: 1.5, 1.9, 1.10, 1.11, 1.12, 1.15, 1.16_

  - [x]* 14.3 Write property test that snapTarget lands on a station-or-home within bounds (pan.test.ts)
    - **Property 10: Snap always lands on a station-or-home within bounds**
    - **Validates: Requirements 1.12, 1.15, 1.16**
    - fast-check, ≥100 runs; arbitrary offsets/scales in the configured ranges, compact station layouts, and home/focus scales; assert the returned `focusedId` is `null` or a valid station id, and the returned `offset` lies within `boundsAt(extent, target.scale)`; assert determinism for identical inputs
    - Tag with `// Feature: punchline-room, Property 10`

  - [x]* 14.4 Write property test that fitScale fits the extent within the viewport (pan.test.ts)
    - **Property 11: Fit scale fits the extent within the viewport**
    - **Validates: Requirements 1.5**
    - fast-check, ≥100 runs; arbitrary non-empty extents, positive viewports, and margins ≥ 0; assert the result is positive and ≤ `maxScale` (default 1) and that the extent grown by `margin` and scaled by the result fits within the viewport on both axes (up to floating-point tolerance)
    - Tag with `// Feature: punchline-room, Property 11`

  - [x] 14.5 Rework usePan to snap-on-release using the new pan helpers
    - Replace the inertia-glide + spring-back-to-nearest-in-bounds model with snap-on-release: on pointer release compute `snapTarget(...)` and ease the view (offset + scale) to it with a spring when motion is allowed, or set it instantly under reduced motion (still landing on a `snapTarget`)
    - Make `panTo(target, scale?)` able to change scale as well as offset, and keep the drag-time elastic clamp against `boundsAt(extent, currentScale)`
    - Expose the resolved focus to the Room (e.g. an `onSnap(focusedId)` callback and/or returned `focusedId`) and remove the old velocity sampling / inertia loop; keep all pan math in `src/lib/pan.ts`
    - _Requirements: 1.5, 1.9, 1.10, 1.11, 1.12, 14.6_

  - [x] 14.6 Rework Room.tsx for the compact Home_View and snap-on-release interactions
    - Compute `Home_View` as the fit-to-viewport scale (`fitScale(layoutExtent, viewport, stationHalfSize)`) with the offset centered on the "punchline" title, and use it as the initial and home transform
    - Remove the visible "Back to centre"/recenter button; add blank-canvas click-to-home with a <5px pointer-move threshold (so a drag of ≥5px is treated as a pan and never recenters), add Escape-to-home, and add a visually hidden "Back to room" button for keyboard/screen-reader users
    - Keep opening a station (zoom to focus via `snapTarget`/`panTo` at `focusScale`), the mini-map jump, arrow-key panning, and reduced-motion behavior working
    - Ensure the larger station illustrations and panels render correctly at the compact layout (each machine occupies at least a third of the viewport's smaller dimension at the Home_View scale, with most of every station visible at once)
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.9, 1.17, 1.18, 2.2, 2.3, 2.4, 3.1, 4.1, 5.5, 14.3, 14.6_

  - [x]* 14.7 Update example tests for the compact Home_View and snap-on-release interactions (Room.test.tsx)
    - Assert the Home_View applies the fit-to-viewport scale so the room fits the viewport (1.5); a blank-space click with pointer move <5px returns to Home while a drag ≥5px does not (1.17, 1.18); Escape returns to Home (2.4); the visually hidden "Back to room" control exists and returns to Home (2.2, 2.3); opening a station still zooms to and mounts that station panel (2.1)
    - _Requirements: 1.5, 1.17, 1.18, 2.2, 2.3, 2.4_

  - [x] 14.8 Checkpoint - layout & interaction redesign
    - Run the full test suite plus `tsc` and the production build, and confirm no regressions before continuing to the card reader station. Ensure all tests pass, ask the user if questions arise.

- [x] 15. Bento grid layout, home zoom, and mini-map placement
  - [x] 15.1 Add bento tile rects to src/lib/stations.ts
    - Add a `TileRect` type `{ x, y, w, h }` (top-left corner + size, world px) and a `tile: TileRect` field on each `StationDef`; derive `pos` as the tile center (`pos.x = tile.x + tile.w / 2`, `pos.y = tile.y + tile.h / 2`) so all existing center-based snap/focus math keeps working against `pos`
    - Place the exact bento rects from the design (origin at the title center, `GAP = 40` world px): Tape `{ x: -920, y: -660, w: 560, h: 1320 }` (center `-640, 0`); Printer `{ x: -320, y: -660, w: 640, h: 440 }` (center `0, -440`); Card Stack `{ x: 360, y: -660, w: 560, h: 440 }` (center `640, -440`); Card Reader `{ x: 360, y: -180, w: 560, h: 360 }` (center `640, 0`); Sorter `{ x: -320, y: 220, w: 640, h: 440 }` (center `0, 440`); Keypunch `{ x: 360, y: 220, w: 560, h: 440 }` (center `640, 440`); and a `TITLE_TILE: TileRect` `{ x: -320, y: -180, w: 640, h: 360 }` (center `0, 0`) for the center/home tile (not a `StationDef`)
    - Redefine `layoutExtent` to span the tile RECTS (min of each tile's `x`/`y`, max of each tile's `x + w`/`y + h`, including `TITLE_TILE`) → `{ minX: -920, maxX: 920, minY: -660, maxY: 660 }`, not just the centers
    - Keep `nextStationInDir` behavior unchanged (it uses `pos`); keep `StationId`, `STATIONS`, `TITLE_POS`, and the direction assignments stable (extending `StationDef` with `tile` is additive)
    - _Requirements: 1.19, 1.20, 1.21, 1.22, 1.23, 1.24, 1.25, 1.27, 1.28, 1.29_

  - [x]* 15.2 Write/adjust example tests for the tile-based layout math (stations + pan tests)
    - Assert the concrete tile extent is `{ minX: -920, maxX: 920, minY: -660, maxY: 660 }` and that the `STATIONS` tile rects plus `TITLE_TILE` tile the plane with `GAP = 40`: adjacent tiles are separated by the gap, no two tiles overlap, and the union bounding box equals `layoutExtent(STATIONS)`
    - Re-verify Property 10 (`snapTarget`) and Property 11 (`fitScale`) still hold with the new extent, since both take the extent generically (no code change expected, only the extent value differs)
    - _Requirements: 1.20, 1.21, 1.26 (design Properties 10, 11)_

  - [x] 15.3 Update Room.tsx for the bento grid and home zoom
    - Render each station (and the title) as an absolutely-positioned world-space TILE using its `tile` rect (`left`/`top`/`width`/`height` in world px) instead of a center point with `translate(-50%, -50%)`; the machine illustration fills most of the tile and the station name sits in a tile corner
    - Compute `homeScale = fitScale(extent, viewport, margin, maxScale) * HOME_ZOOM` with `HOME_ZOOM ≈ 1.5` so the home view is ~1.5× the fit scale, centered on the title tile (home offset stays `-TITLE_POS * homeScale ≈ {0, 0}`)
    - Derive `focusScale` so a focused station still fills the screen (from tile size vs viewport); keep snap-to-station, blank-canvas click-to-home (<5px), Escape-to-home, the visually hidden Back-to-room control, arrow-key panning, and reduced-motion behavior working
    - _Requirements: 1.5, 1.19, 1.22, 1.23, 1.24, 1.25, 1.27, 1.28, 1.29, 1.30, 1.31, 2.2, 2.3, 2.4_

  - [x] 15.4 Add bento tile CSS to src/styles/app.css (and StationFrame/illustration CSS as needed)
    - Style the world-space tiles as rounded rectangles with a generous corner radius, soft shadow, and white/very-light surface on the dot-grid background; pack tightly with small even gaps and no empty space; the illustration fills most of the tile; the station name is pinned in a corner
    - Keep the always-light `.room-scope` theme scope intact
    - _Requirements: 1.19, 1.20, 1.30, 1.31, 5.6_

  - [x] 15.5 Make the Mini_Map smaller, subtler, and bottom-right (MiniMap.tsx + app.css)
    - Shrink the mini-map schematic (e.g. ~96×76 CSS px) in `MiniMap.tsx` and pin it to the bottom-right corner in `app.css`, lowering its visual prominence (reduced opacity / lighter border and shadow) so it no longer overlaps the top-right Card Stack tile
    - Keep the schematic + viewport rectangle + jump-to behavior; update `tests/MiniMap.test.tsx` only if sizing constants it asserts changed
    - _Requirements: 3.5, 3.6_

  - [x]* 15.6 Update example tests for the bento Home_View (Room.test.tsx)
    - Assert `homeScale === fitScale(layoutExtent(STATIONS), viewport, margin, maxScale) * HOME_ZOOM` (home loads at ~1.5× fit) and that tiles render at their world rects; keep the existing blank-click / Escape / hidden-back / open-station assertions passing with the new tile layout (mini-map non-overlap is a visual concern — skip if not unit-testable)
    - _Requirements: 1.5, 1.19_

  - [x] 15.7 Checkpoint - bento layout, home zoom, and mini-map
    - Run the full test suite plus `tsc` and the production build, and confirm no regressions before continuing to the card reader station. Ensure all tests pass, ask the user if questions arise.

- [x] 16. Fractional layout, data-flow arrows, and machine illustrations
  - [x] 16.1 Rewrite the station layout in src/lib/stations.ts for the fractional nine-tile Room
    - Extend `StationId` with `'cpu'`, `'cardOutput'`, and `'tapeStorage'` (`cpu` is both the center/home tile AND an openable station); keep the existing ids stable so other modules keep compiling
    - Author the nine fractional `Station_Rect`s `(fx, fy, fw, fh)` exactly as the design table (tape `.07,.28,.29,.48`; tapeStorage `.05,.80,.31,.17`; printer `.41,.03,.19,.29`; cpu `.40,.38,.22,.15`; cardOutput `.64,.16,.12,.15`; stack `.80,.07,.12,.29`; reader `.66,.38,.22,.15`; keypunch `.40,.55,.19,.33`; sorter `.66,.59,.22,.21`), convert each to raw world px with `ROOM_W = 1840` / `ROOM_H = 1160`, then subtract `TRANSLATE = { x: 938.4, y: 527.8 }` (the CPU tile center) so the world origin is the CPU tile center — document this single CPU-centered translation in a comment
    - Derive each `StationDef.tile: TileRect` and `pos` (tile center = `{ x: tile.x + tile.w/2, y: tile.y + tile.h/2 }`, so `cpu.pos === { x: 0, y: 0 }`); export `CPU_POS = cpu.pos` and remove the old `TITLE_TILE`/`TITLE_POS` constants (home position is now `CPU_POS`)
    - Redefine `layoutExtent` to span all nine tile rects → `{ minX: -846, maxX: 754, minY: -493, maxY: 597 }`; keep `nextStationInDir` (nearest station on the pressed side by `pos`) and the stable exports (`STATIONS`, `layoutExtent`) so keyboard nav and snap math keep working across all nine tiles
    - _Requirements: 1.3, 1.4, 1.20, 1.21, 1.22, 1.24, 3.1, 4.3_

  - [x] 16.2 Add the data-flow arrow graph as pure data in src/lib/stations.ts
    - Add `interface FlowArrow { from: StationId; to: StationId; bidirectional: boolean; dotted: boolean }` and the `FLOW_ARROWS` constant with exactly: tape↔cpu (bidirectional), tape↔tapeStorage (bidirectional), cpu→printer, cpu↔reader (bidirectional), reader→cardOutput, cardOutput→stack, stack→reader (dotted), keypunch→sorter, sorter→reader
    - Add the pure helper `arrowsForStation(id)` returning every `FLOW_ARROWS` entry whose `from` or `to` equals `id`; keep this module pure (no React/SVG/animation) — same file as 16.1, so sequence after it
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8, 16.9, 16.11_

  - [x] 16.3 Add frameScale to src/lib/pan.ts for CPU-centered home framing
    - Implement `frameScale(frame, viewport, margin?)` (pure geometry): `margin * min(viewport.w / frame.w, viewport.h / frame.h)`, default margin ≈ 0.92, returns a positive finite scale (degenerate inputs fall back to 1), with NO `maxScale` cap so the Home_View may zoom past 1:1 to fill the viewport with the framing rect
    - Keep `fitScale`, `boundsAt`, `snapTarget`, `clampOffset`, `isWithinBounds`, and `nearestInBounds` unchanged; keep the module pure (no React/DOM)
    - _Requirements: 1.5_

  - [x]* 16.4 Update pure/property tests for the new layout and arrow graph (stations.test.ts + pan.test.ts)
    - Update the synthetic `StationDef` generators in `pan.test.ts` for the new `StationId` union and the added `tile` field so Property 8/9/10/11 still compile and pass
    - Assert: no two of the nine tile rects overlap; all nine tiles lie within the Room box (`0..ROOM_W`, `0..ROOM_H` before translation); the derived world rects and `layoutExtent` equal the design constants (`{ minX: -846, maxX: 754, minY: -493, maxY: 597 }`, `cpu.pos === {0,0}`); every `FLOW_ARROWS` entry references two existing station ids
    - **Property 10: Snap always lands on a station-or-home within bounds** (re-verify with the nine-station layout) — **Validates: Requirements 1.12, 1.15, 1.16**
    - **Property 11: Fit scale fits the extent within the viewport** plus a `frameScale` example/property that the framing rect scaled by the result fits the viewport — **Validates: Requirements 1.5**
    - Tag property tests with `// Feature: punchline-room, Property 10` / `Property 11`
    - _Requirements: 1.5, 1.21, 1.22, 16.10_

  - [x] 16.5 Author the nine hand-authored machine SVG components in src/components/illustrations/
    - Create `CpuSvg`, `CardReaderSvg`, `CardOutputSvg`, `PrinterSvg`, `TapeDriveSvg`, `TapeStorageSvg`, `KeypunchSvg`, `SorterSvg`, `CardStackSvg` as inline-SVG React components that recreate ONLY the flat shapes/proportions/palette of the user's flat tape-drive drawing and the illustration sheet (table of machines): flat fills, no gradients, no fine detail, palette `#CAD1D8`, `#F8F7F2`, `#545454`, `#1B1A18`, `#E4CFB4`, `#B4B4B4`, `#1D49A7` (cards stay tan/cream); NO trademarks, brand names, or model numbers
    - Do NOT copy any detail, text, or logo from the photo of real tape drives (background inspiration only); do NOT add callout boxes or leader lines (those belong to the later station focus-mode step — this task is layout, style, and art only)
    - Expose stable named animatable groups (via `data-anim` or a stable class) for each machine's moving parts: CPU lights, printer paper, tape-drive reels + vacuum-column tape, tape-storage rack reels, keypunch card, sorter pockets, card-stack top card
    - Update `src/components/illustrations/index.ts` to map every `StationId` (including the new `cpu`, `cardOutput`, `tapeStorage`) to its component, replacing the placeholder art
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 5.6_

  - [x] 16.6 Build the FlowArrows overlay component (src/components/FlowArrows.tsx)
    - Render `FLOW_ARROWS` as rounded grey connectors in world space between the two endpoints' tile rects (elbow path with rounded corners/caps and an arrowhead marker; both ends for bidirectional; `stroke-dasharray` for the dotted stack→reader link)
    - Hidden by default (opacity 0); on a focused/hovered station, fade in only `arrowsForStation(focusedId)` with a gentle flow animation (animated `stroke-dashoffset`); under reduced motion show the connected arrows statically (immediate, full opacity, no fade/flow)
    - Receive `{ focusedId, reducedMotion }` plus the station layout; keep the graph data in `src/lib` (depends on 16.2)
    - _Requirements: 16.11, 16.12, 16.13, 16.14_

  - [x] 16.7 Update Room.tsx for the nine tiles, CPU home framing, and the arrow overlay
    - Render the nine stations as absolutely-positioned world-space tiles sized strictly from each `tile` rect (`left`/`top`/`width`/`height`), with `box-sizing: border-box`, `overflow: hidden`, and clipped content so tile content never spills (fixes the overflow bug); mount the correct machine SVG per station
    - Render the "punchline" wordmark and a "CPU" label inside the CPU tile's own box; treat a snap to the home region as `focusedId = null` while an explicit tap/Enter on the CPU tile opens the CPU panel (`focusedId = 'cpu'`)
    - Compute `homeScale = frameScale(Home_Framing_Rect, viewport, FRAME_MARGIN)` with `Home_Framing_Rect = { x: -423, y: -238, w: 865, h: 534 }`, home offset `{ x: -CPU_POS.x * homeScale, y: -CPU_POS.y * homeScale } = {0,0}` centered on the CPU tile (supersedes the old ×1.5 home zoom); mount `FlowArrows` keyed to the focused/hovered station
    - Keep drag-to-snap, blank-canvas click-to-home (<5px), Escape-to-home, the visually hidden Back-to-room control, arrow-key panning, the mini-map, and reduced-motion behavior working (depends on 16.1, 16.3, 16.5, 16.6)
    - _Requirements: 1.5, 1.17, 1.18, 1.23, 1.24, 1.25, 1.26, 2.2, 2.3, 2.4, 3.1, 16.12, 16.13, 17.8_

  - [x] 16.8 Add tile/arrow/CPU CSS to src/styles/app.css
    - Style the world-space tiles so the surface fills the rect with `overflow: hidden` (rounded rectangle, soft shadow, white/very-light surface on the always-light dot-grid), add the arrow overlay layer styling, and place the CPU wordmark + "CPU" label inside the CPU tile
    - Keep the always-light `.room-scope` theme scope and dot-grid intact; this is the sole `app.css`-editing task in its wave (depends on 16.7)
    - _Requirements: 1.19, 1.23, 1.25, 1.26, 5.6, 16.11_

  - [x]* 16.9 Update example tests for the nine-tile layout (Room.test.tsx + MiniMap.test.tsx)
    - Assert the Home_View centers on the CPU tile and frames the sub-rect (`homeScale === frameScale(Home_Framing_Rect, viewport, FRAME_MARGIN)`, offset ≈ `{0,0}`); tiles render at their world rects with `overflow: hidden`; the mini-map shows nine markers; `FlowArrows` reveals the arrows connected to the focused station (static under reduced motion)
    - Keep the existing interaction assertions (blank-click/Escape/hidden-back/open-station) green (depends on 16.7)
    - _Requirements: 1.5, 1.23, 3.1, 16.12, 16.13_

  - [x] 16.10 Checkpoint - UI verification (fractional layout, arrows, machine art)
    - Run the full test suite plus `tsc` and the production build; then, with the dev server running, open http://localhost:5173 in the Playwright browser and screenshot desktop (1440×900) and mobile (390×844); check for overlapping tiles, cut-off content, and console errors and fix before marking done. Ensure all tests pass, ask the user if questions arise.

- [ ] 17. Rendering fixes (boxless tiles, no CPU labels, focus art, arrow geometry) and E2E layout checks
  - [x] 17.1 Remove tile boxes, scope the focus ring to keyboard, drop CPU direction labels, and keep focused art intact
    - In `src/components/StationFrame.tsx`, keep the hit/focus area equal to the tile rect and the visually hidden `Back_To_Room_Control`; add the stable component selector hooks the E2E harness targets: `data-station="{id}"` and `data-testid="station-{id}"` on each station tile, `data-role="machine"` on each illustration root, `data-testid="station-label-{id}"` on each station name label, and `data-testid="back-to-room"` on the hidden Back-to-room button
    - In `src/components/Room.tsx`, stop rendering the `.room__hints` / `.room__hint` directional arrow-hint labels and remove the now-unused `DIR_ARROW` import so no directional hint labels appear within the CPU tile or elsewhere
    - In `src/styles/app.css`, remove the station and CPU tile box surfaces (border, background, card surface, rounded radius) and their hover/active shadows; remove the `.room__hints` / `.room__hint` CSS; show the focus ring only under `:focus-visible` (no ring on mouse hover or click); neutralize the `.station-frame.is-focused` fixed full-screen scrolling panel so the focused state keeps the enlarged machine illustration and name label visible with no scrollbar on any label element (the illustration is never swapped for a shrunken scrolling text box)
    - _Requirements: 1.6, 1.19, 1.23, 1.24, 1.25, 1.26, 1.27, 1.28, 1.29, 2.8, 2.9, 2.10, 2.11, 5.4, 5.6_

  - [x] 17.2 Refine the data-flow arrow geometry in src/components/FlowArrows.tsx
    - Draw each connector with a thinner stroke (~3 world px) and proportionally smaller arrowheads attached to the line ends via SVG `marker` elements (`markerUnits="userSpaceOnUse"`, `refX`/`refY` at the arrowhead tip, `orient="auto"`) so each head's tip sits exactly on the path endpoint with no gap between head and line
    - Compute each endpoint from the two stations' tile rects: offset the endpoint a small gap (~8–16 world px) outward from each tile's facing edge so the arrow starts and ends just outside the connected tiles, never overlapping a tile rect and never floating in empty space; a bidirectional arrow sets a head at both ends (`marker-start` + `marker-end`), a one-way arrow sets only `marker-end` at the destination
    - Keep the hidden-by-default, reveal-on-focus fade/flow animation, the reduced-motion static behavior, and the dotted stack→reader style; expose `data-arrow="{from}->{to}"` on each connector path/group for the E2E test
    - _Requirements: 16.11, 16.12, 16.13, 16.14, 16.15, 16.16, 16.17, 16.18_

  - [x] 17.3 Add the Playwright E2E harness separate from the Vitest suite
    - Add `@playwright/test` as a dev dependency and a `test:e2e` script to `package.json`
    - Create `playwright.config.ts` with `testDir: 'tests/e2e'`, a `webServer` that runs `npm run dev` at `http://localhost:5173`, and a matching `baseURL`
    - Exclude `tests/e2e/**` from the Vitest config so the unit/property suite never attempts to run the E2E specs
    - _Requirements: 18.1_

  - [x] 17.4 Write the E2E layout spec tests/e2e/room-layout.spec.ts (the E2E_Layout_Check)
    - Load the app and, at the Home_View and at each focused station, read the real on-screen bounding boxes via Playwright using the `data-role="machine"`, `data-testid="station-label-{id}"`, and `data-arrow="{from}->{to}"` hooks from 17.1/17.2
    - Assert (a) no two machine or label bounding boxes overlap (pairwise box intersection is empty), (b) every machine and label is visible (non-zero width and height), and (c) every revealed data-flow arrow's endpoints are adjacent to the tile rects of its two connected stations within a fixed pixel tolerance
    - Depends on 17.1, 17.2, 17.3
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6_

  - [ ] 17.5 Checkpoint - UI verification (boxless tiles, arrows, E2E layout)
    - Run the unit/property suite (`vitest --run`), `tsc`, and the production build; run the Playwright E2E (`npm run test:e2e`); then, with the dev server running, open http://localhost:5173 in the Playwright browser and screenshot desktop (1440×900) and mobile (390×844), verifying at the Home_View and at each focused station that no machines or labels overlap and nothing is cut off, with no console errors. Fix any issue before marking done. Ensure all tests pass, ask the user if questions arise.
    - _Requirements: 18.7_

  - [x] 17.6 Delete the pan/mini-map system and trim stations.ts to top-left world coords
    - Delete `src/lib/pan.ts`, `src/components/usePan.ts`, `src/components/MiniMap.tsx`, `tests/pan.test.ts`, and `tests/MiniMap.test.tsx`
    - In `src/lib/stations.ts`, drop the CPU-centered `TRANSLATE` so tiles live in natural top-left world coords `[0..ROOM_W]×[0..ROOM_H]`, with `layoutExtent = { minX: 92, maxX: 1692.8, minY: 34.8, maxY: 1125.2 }` and `pos = tile center`; keep `ROOM_W`/`ROOM_H`, `STATIONS`, `CPU_POS`, `FLOW_ARROWS`, `arrowsForStation`; remove `nextStationInDir` (no caller after pan removal)
    - _Requirements: 1.6, 3.1_

  - [x] 17.7 Rewrite FlowArrows.tsx as a static always-visible arrow layer inside the scene
    - Rewrite `src/components/FlowArrows.tsx` to render every `FLOW_ARROWS` entry as a static `<path>` inside the Home_Scene SVG world space: rect-edge to rect-edge with a small outward gap, thin light-grey stroke, straight or single-elbow, small attached arrowheads (markers at both ends for bidirectional, `marker-end` only one-way, `stroke-dasharray` for the dotted stack→reader link), `data-arrow="{from}->{to}"` on each path/group
    - Remove the `focusedId`/reveal/fade/flow animation and the hidden-by-default state; arrows are always visible (depends on 17.6 for the top-left layout)
    - _Requirements: 15.1, 15.12, 15.13, 15.14, 15.15, 15.16, 15.17_

  - [x] 17.8 Rewrite Room.tsx as the fixed fit-to-screen Home_Scene + Focus_Mode
    - Rewrite `src/components/Room.tsx` as one inline `<svg>` with `viewBox` = padded `layoutExtent` (+ `SCENE_PAD`), `preserveAspectRatio="xMidYMid meet"`, sized `width:100%;height:100%` to fit the viewport and center, on the dot-grid background; no pan/drag/snap/mini-map
    - Draw the static `FlowArrows` `<path>` layer first (behind), then nine `<foreignObject>` tiles at each station's world `tile` rect, each hosting the machine illustration + name label + a focusable boxless button carrying the `data-station`/`data-testid`/`data-role` hooks sized to the full rect
    - Keep the Room state machine: click or Enter on a station zooms into Focus_Mode via a scene transform (Framer Motion spring, instant under reduced motion); click empty space or Escape returns to Home; stations reachable via Tab in DOM order; keep `StationFrame` focused behavior (art + label, hidden Back-to-room, no-scroll label) and the `DeckStoreProvider` wrapper (mounts `FlowArrows` from 17.7)
    - _Requirements: 1.1, 1.4, 1.5, 1.6, 1.7, 2.1, 2.3, 2.4, 2.7, 3.1, 3.2, 4.1, 13.3_

  - [ ]* 17.9 Update unit and E2E layout tests for the fixed scene and top-left layout
    - In `tests/stations.test.ts`, assert the top-left world rects and `layoutExtent = { minX: 92, maxX: 1692.8, minY: 34.8, maxY: 1125.2 }`, no two tiles overlap, every `FLOW_ARROWS` entry references two existing station ids; remove any CPU-centered/`TRANSLATE` and pan assertions
    - In `tests/Room.test.tsx`, remove pan/home-scale/mini-map assertions; keep station rendering, open-station/Focus_Mode, blank-click/Escape-to-home, and hidden Back-to-room checks for the new scene
    - In `tests/e2e/room-layout.spec.ts`, assert at the Home_View every machine + label is visible and no two overlap, and each arrow starts/ends within 20px of its two machines; keep the focused-station checks
    - _Requirements: 1.11, 1.13, 15.13, 18.2, 18.3, 18.4_

  - [ ] 17.10 Checkpoint - fixed fit-to-screen scene
    - Run `tsc`, the unit/property suite (`vitest --run`), the production build, and the Playwright E2E (`npx playwright test`) once from the terminal and confirm all green. Do NOT take Playwright-browser screenshots (the Playwright browser tool is disabled; terminal E2E only). Ensure all tests pass, ask the user if questions arise.
    - _Requirements: 18.7_

- [ ] 18. Build the Card reader station decode flow (upload, drag-drop, decode)
  - Create `src/components/stations/CardReaderStation.tsx` with a `DecodeState` machine (`idle` → `decoding` → `revealing`/`done`, or `error`), a file input control, and a drag-and-drop target that both feed one file to the existing `decodeImageFile(blob)` from `decodeImage.ts` (no change to that library), with a no-trademark "How it really worked" note
  - While decoding, show the `ReaderSvg` illustration with `TapeReelsSvg` spinning when motion is allowed and static under reduced motion
  - On success, reveal decoded characters one column at a time when motion is allowed (component-level animation driven by a character index; `src/lib` untouched) and show the full message at once under reduced motion
  - Map decode results to warnings: thrown unreadable image → error banner (7.9); `missing-card` warning → incomplete-deck banner (7.10); `unreadable-col`/`out-of-order` → per-card "card N looks corrupt" banner (7.11)
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 15.3, 15.8_

- [ ] 19. Wire Then vs Now view and Save-to-stack (received) into the Card reader station
  - [ ] 19.1 Implement Then vs Now view, decoded-message lift, and Save-to-stack
    - On a successful decode, render the Then_Vs_Now_View from the existing `thenVsNow(message)` in `thenVsNowContent.ts` (no change to that content)
    - Lift the decoded message to Room-level state so the Printer station can show it
    - In the `done` state only (not on error), show a "Save to stack" control that calls `store.addReceivedDeck(message)` once (guard against duplicate saves), prepending the decoded deck onto the stack and persisting it with `origin` `'received'`
    - _Requirements: 7.12, 7.13, 7.14, 7.15_

  - [ ]* 19.2 Write example tests for the Card reader decode UI
    - With a mocked `decodeImageFile`: success shows the message and then-vs-now panel and feeds the printer; a thrown error shows the unreadable banner; `missing-card`/`unreadable-col` warnings show the right banner; the "Save to stack" control appears only in `done` and calls `store.addReceivedDeck(message)` once
    - _Requirements: 7.9, 7.10, 7.11, 7.12, 7.13, 7.14, 7.15_

- [ ] 20. Checkpoint - core loop (keypunch, stack, reader)
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 21. Build the Tape drives station
  - Create `src/components/stations/TapeDrivesStation.tsx`: an inline-SVG cabinet with two reels that reads/writes the same shared store, with a no-trademark "How it really worked" note
  - Watch `store.lastSavedAt` and `store.lastLoadedAt`; animate the two reels spinning on a change when motion is allowed, and render a no-op visual under reduced motion
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

- [ ] 22. Build the Printer station
  - Create `src/components/stations/PrinterStation.tsx` that shows the most recent decoded message (from Room-level state set by the Card reader station) on a paper strip
  - Reveal the message one line at a time (Framer Motion stagger) when motion is allowed, and show it all at once under reduced motion
  - _Requirements: 10.1, 10.2, 10.3_

- [ ] 23. Build the Sorter station
  - Create `src/components/stations/SorterStation.tsx`: a segmented control for `newest | oldest | az | length` that calls `store.sortDecks(key)`, with a no-trademark "How it really worked" note
  - Animate cards "flying into bins" before the stack settles into the new order when motion is allowed, and apply the ordering with no animation under reduced motion
  - Ensure the Card stack reflects the new order and that `'received'` decks are ordered together with `'created'` decks under the same criterion
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8_

- [ ] 24. Verify no regressions against the existing test suite
  - Run the full existing suite (`hollerith`, `deck`, `geometry`, `render`, `decodeImage`, `imageRoundTrip`, `thenVsNowContent`, `explainCol`, `setup`) with `vitest --run` and confirm it passes unmodified, preserving the Hollerith encoding (80 columns, 12 rows), the shared deck image format (geometry + corner fiducials), and image round-trip behavior
  - Do not edit any existing test; this task only runs them and confirms the new/bug-fix code is additive
  - _Requirements: 15.4, 15.5, 15.6_

- [ ] 25. Final checkpoint - full experience
  - Ensure all tests pass, ask the user if questions arise.

- [x] 26. Station focus content: callouts, panel copy, and the core data-flow loop (Requirements 18, 19)
  - [x] 26.1 Build `src/content/stations.ts` verbatim from `docs/station-content.md` (role, callouts with anchor point + side, how-it-worked, fun fact, CHM link, interaction); add callout geometry to `src/lib/sceneLayout.ts` (`anchorToWorld`, `layoutCallouts` placing non-overlapping label boxes). Keep the single-SVG scene, viewBox camera, and info panel as-is.
  - [x] 26.2 Render callouts in the scene SVG on focus (thin grey leader line + light label box), fading in (static under reduced motion), readable by screen readers; show how-it-worked + fun fact + CHM "Learn more" link (new tab) above the station controls in the info panel.
  - [x] 26.3 Add `RoomStateProvider` (session state: decoded message, loaded deck, wound tape, stored reels) and build the core flow: `CardReaderStation` (upload / drag-drop / insert saved deck, column-by-column read, warnings, Then vs Now, save as 'received'), `TapeDriveStation` ("Wind to tape": burst reels, vacuum loop, 7-track dot strip), `TapeStorageStation` (drag reel to rack or "Store"; tap a stored reel to load it back). Every drag has a button alternative; reduced motion shows end states.
  - [x] 26.4 Extend `tests/sceneLayout.test.ts` (callout placement) and `tests/e2e/room-layout.spec.ts` (focus-mode callouts don't overlap the machine or each other). Run the unit suite once.
  - [ ] 26.5 (deferred) Printer, Sorter, CPU "what's in memory", and remaining station interactions.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP; all are property-based or example/integration tests.
- Property-based test sub-tasks (3.2, 3.3, 9.2–9.8, 14.3, 14.4, 16.4) use fast-check at ≥100 runs, live under `tests/` mirroring `src/lib`, and each references a specific design property and the requirements clause it validates.
- Task 14 is the layout & interaction redesign (compact layout, fit-to-viewport Home_View, snap-on-release). It was inserted before the card reader station. Properties 10 and 11 cover the `snapTarget` and `fitScale` logic.
- Task 15 is the bento-grid / home-zoom / mini-map-placement pass (tile rects in `stations.ts`, tile-derived `layoutExtent`, `homeScale = fitScale × HOME_ZOOM ≈ 1.5`, bento tile CSS, and the smaller bottom-right mini-map). It was inserted before the card reader station; the previous tasks 15–22 are now 16–23. Tasks 1–14 keep their numbering. Task 15 reuses Properties 10 and 11 (no new properties: the extent is tile-derived but both selectors take the extent generically).
- Task 16 is the fractional-layout / data-flow-arrows / machine-illustration overhaul (supersedes the task-15 bento grid): the fractional nine-tile layout in `stations.ts` (CPU-centered origin, `ROOM_W=1840`/`ROOM_H=1160`, nine `Station_Rect`s → world `TileRect`s, `layoutExtent = { minX: -846, maxX: 754, minY: -493, maxY: 597 }`), the `FLOW_ARROWS` graph + `arrowsForStation`, `frameScale` + the CPU-centered Home_View framing the `Home_Framing_Rect = { x: -423, y: -238, w: 865, h: 534 }`, the nine hand-authored machine SVGs, the `FlowArrows` overlay, the tile-overflow fix, and the tile/arrow/CPU CSS. It was inserted BEFORE the card reader station; the previous tasks 16–23 are now 17–24. Tasks 1–15 keep their numbering. Task 16 reuses Properties 10 and 11 and adds a `frameScale` example/property (no new numbered property). The ART references are only the user's flat tape-drive drawing and the illustration sheet; the real-tape-drive photo is background inspiration only and must not be copied; callouts/leader-lines are deferred to a later station focus-mode step.
- Task 17 is the rendering-bug-fix + E2E-layout pass (boxless tiles with a `:focus-visible`-only ring, no CPU direction labels, a focused state that keeps the enlarged machine art + label with no scrollbar, refined data-flow arrow geometry, and the Playwright E2E layout harness with its `data-*` selector hooks). It was inserted BEFORE the card reader station; the previous tasks 17–24 are now 18–25. Tasks 1–16 keep their numbering. Task 17 adds no new numbered property; its E2E layout check (Requirement 18) runs in the Playwright harness, kept separate from the Vitest suite. The boxless tiles (17.1), the Playwright harness (17.3), and the E2E spec (17.4) were done; they carry into block 17A.
- Sub-tasks 17.6–17.10 simplify the Home_View to a single fit-to-screen inline-SVG scene (one `<svg>`, `viewBox` = padded `layoutExtent`, `preserveAspectRatio="xMidYMid meet"`, no pan/drag/snap/mini-map). They extend block 17 (before the card reader station; tasks 18–25 keep their numbering). They delete the whole pan/mini-map system (`pan.ts`, `usePan.ts`, `MiniMap.tsx`, and their tests), move `stations.ts` to top-left world coords with `layoutExtent = { minX: 92, maxX: 1692.8, minY: 34.8, maxY: 1125.2 }` (no `TRANSLATE`), rewrite `FlowArrows.tsx` as a static always-visible arrow layer and `Room.tsx` as the fixed scene + Focus_Mode (mounting `FlowArrows`), and update the unit + E2E tests. The 17.10 checkpoint runs the terminal E2E only (no Playwright-browser screenshots). Encoding/deck/store/decode logic is untouched.
- SUPERSEDED by 17.6–17.10 (no longer needed): the dynamic reveal-on-focus / fade / flow arrow behavior from 16.6 and 17.2, the pan-driven overlap/`snapTarget`/`fitScale`/`frameScale` work (3.x, 14.2–14.5, 16.3) as it applies to the Home_View, the mini-map (7.x, 15.5), `usePan`, and `nextStationInDir`. The static arrow geometry (rect-edge endpoints, attached heads, `data-arrow` hooks) and the `data-*` selector hooks from 17.1/17.2 are kept and reused by the static layer.
- Pure logic stays in `src/lib` (`pan.ts`, `savedDecks.ts`, `stations.ts`) with no React; animations and CSS live in components/styles only.
- The encoding, deck model, geometry, `render.ts`, and `decodeImage.ts` behavior, the shared image format, and the existing test suite are not changed; task 24 confirms non-regression.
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
    { "id": 9, "tasks": ["13.2", "14.1"] },
    { "id": 10, "tasks": ["14.2"] },
    { "id": 11, "tasks": ["14.3", "14.4", "14.5"] },
    { "id": 12, "tasks": ["14.6"] },
    { "id": 13, "tasks": ["14.7"] },
    { "id": 14, "tasks": ["14.8"] },
    { "id": 15, "tasks": ["15.1"] },
    { "id": 16, "tasks": ["15.2", "15.3"] },
    { "id": 17, "tasks": ["15.4"] },
    { "id": 18, "tasks": ["15.5", "15.6"] },
    { "id": 19, "tasks": ["15.7"] },
    { "id": 20, "tasks": ["16.1", "16.3", "16.5"] },
    { "id": 21, "tasks": ["16.2"] },
    { "id": 22, "tasks": ["16.4", "16.6"] },
    { "id": 23, "tasks": ["16.7"] },
    { "id": 24, "tasks": ["16.8", "16.9"] },
    { "id": 25, "tasks": ["16.10"] },
    { "id": 26, "tasks": ["17.1", "17.2", "17.3"] },
    { "id": 27, "tasks": ["17.4"] },
    { "id": 28, "tasks": ["17.5"] },
    { "id": 29, "tasks": ["17.6"] },
    { "id": 30, "tasks": ["17.7"] },
    { "id": 31, "tasks": ["17.8"] },
    { "id": 32, "tasks": ["17.9"] },
    { "id": 33, "tasks": ["17.10"] },
    { "id": 34, "tasks": ["18"] },
    { "id": 35, "tasks": ["19.1"] },
    { "id": 36, "tasks": ["19.2"] },
    { "id": 37, "tasks": ["20"] },
    { "id": 38, "tasks": ["21", "22", "23"] },
    { "id": 39, "tasks": ["24"] },
    { "id": 40, "tasks": ["25"] }
  ]
}
```
