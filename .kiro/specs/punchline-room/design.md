# Design Document

## Overview

Punchline Room replaces the app's tab-bar navigation with a single explorable "computer room." The user pans a large notebook-styled canvas and visits flat machine illustrations ("stations"), each of which opens the controls for one existing capability. This is a navigation and presentation layer: it reuses the encoding, deck, geometry, rendering, decoding, and comparison-content logic in `src/lib` unchanged, and it reuses the Compose flow, `Card`, `Keypunch`, `BottomSheet`, and `HoleTooltip` components. The one genuinely new experience is the decode UI, which is built from scratch on top of the existing image-decoding library.

The feature adds three things that did not exist before:

1. A **Room shell** (pannable canvas + station framework + mini-map + keyboard navigation) that replaces `App.tsx`'s tab bar.
2. A **shared saved-decks store** persisted in `localStorage`, used by the card stack, tape drives, and sorter.
3. A newly built **decode station** (upload, reader animation, column-by-column reveal, warnings, then-vs-now view).

It also fixes two display bugs in the DOM card rendering and forces an always-light theme for this feature.

### Scope and non-goals

- **No change** to Hollerith encoding, the deck model, geometry constants, `render.ts` output, or `decodeImage.ts` behavior. These are the tested core and stay byte-for-byte identical. (Requirement 15)
- **No backend, no accounts.** All state lives in the browser. (Requirement 12.5)
- The card bug fixes touch only the **DOM `Card` component** (`Card.tsx`), never the canvas renderer used by the image round-trip tests. (Requirement 13, 15.5)

### Requirements traceability (section → requirements)

| Design section | Requirements |
|---|---|
| Room canvas & panning model | 1, 4 |
| Station zoom & controls | 2 |
| Mini-map | 3 |
| Keyboard navigation | 4 |
| Theme override & visual language | 5, 14.4 |
| Keypunch station | 6, 15.2 |
| Card reader station (decode) | 7, 15.3, 15.8 |
| Card stack station | 8, 15.2 |
| Tape drives station | 9, 12.1 |
| Printer station | 10 |
| Sorter station | 11 |
| Deck origin (created vs received) | 6.5, 7.13, 7.14, 7.15, 8.1, 8.8, 11.8, 12.1, 12.6 |
| Saved-decks store & persistence | 8, 9, 11, 12 |
| Card bug fixes | 13 |
| Accessibility | 14 |
| Reuse / non-regression | 15 |

## Architecture

### High-level structure

```mermaid
graph TD
  subgraph Shell
    App[App.tsx - Room shell]
    App --> Room[Room canvas]
    App --> DeckProvider[DeckStoreProvider - localStorage]
  end

  Room --> Pan[usePan hook - offset/velocity/inertia/clamp]
  Room --> MiniMap[MiniMap - jump-to menu]
  Room --> StationLayer[Station layer - positioned by direction]

  StationLayer --> Keypunch[KeypunchStation -> Compose flow]
  StationLayer --> Reader[CardReaderStation -> decode UI]
  StationLayer --> Stack[CardStackStation]
  StationLayer --> Tape[TapeDrivesStation]
  StationLayer --> Printer[PrinterStation]
  StationLayer --> Sorter[SorterStation]

  DeckProvider -. decks/addDeck/deleteDeck/sortDecks .-> Stack
  DeckProvider -. save/load spin events .-> Tape
  DeckProvider -. reorder .-> Sorter
  Keypunch -. addDeck 'created' .-> DeckProvider
  Reader -. addReceivedDeck 'received' .-> DeckProvider
  Reader -. decoded message .-> Printer

  subgraph ExistingLib[Existing src/lib - UNCHANGED]
    hollerith
    deck[deck.ts - buildDeck]
    geometry
    render[render.ts - renderDeckToBlob]
    decodeImage[decodeImage.ts - decodeImageFile]
    thenVsNow[thenVsNowContent.ts]
  end

  Keypunch --> deck
  Reader --> decodeImage
  Reader --> thenVsNow
  Stack --> render
  DeckProvider --> deck
```

### Station spatial layout

Stations are placed on the canvas by compass direction from the center title, matching the requirements' fixed placements. Positions are expressed in canvas coordinates (px) in a single layout constant so the mini-map, arrow hints, and pan clamp all derive from one source of truth.

```mermaid
graph TD
  TR[Card Stack<br/>top-right] 
  U[Printer<br/>up]
  L[Tape Drives<br/>left] --- C[punchline title<br/>center] --- R[Card Reader<br/>right]
  D[Sorter<br/>down]
  BR[Keypunch<br/>bottom-right]
  C --- U
  C --- TR
  C --- D
  C --- BR
```

| Station | Direction | Requirement |
|---|---|---|
| `punchline` title | center | 1.2 |
| Tape Drives | left | 9 |
| Printer | up | 10 |
| Card Stack | top-right | 8 |
| Card Reader | right | 7 |
| Keypunch | bottom-right | 6 |
| Sorter | down | 11 |

### Panning model

The Room is a fixed-size viewport containing an inner "world" element that is translated by a CSS `transform: translate3d(x, y, 0) scale(s)`. Panning changes `x`/`y`; station zoom changes `x`/`y`/`s` together.

Pan behavior is implemented in a `usePan` hook:

- **Input:** unified Pointer Events (`pointerdown`/`pointermove`/`pointerup`), covering mouse and touch (Requirements 1.4, 1.5). The hook uses `setPointerCapture` so a drag that leaves the element still tracks.
- **Drag:** while dragging, `offset = dragStartOffset + (pointer - dragStartPointer)`. The hook records recent pointer samples to estimate release velocity.
- **Clamp with elastic overflow (1.8, 1.9):** a pure function `clampOffset(offset, bounds, elasticLimit)` keeps the offset within the room bounds. When the raw offset exceeds a bound, the overflow is passed through a diminishing-returns function so movement past the edge shrinks the farther you drag (rubber-band). The overflow never exceeds `elasticLimit`.
- **Inertia (1.6):** on release, if reduced motion is off, a `requestAnimationFrame` loop applies the release velocity with per-frame friction (`v *= friction`) until `|v|` falls below a threshold, clamping each frame. When the loop detects the offset is out of bounds, it switches to a spring that pulls back to the nearest in-bounds position (1.10).
- **Spring-back (1.10, 1.11):** releasing out of bounds springs back when motion is allowed, or snaps instantly (`clampOffset` with zero elastic) when reduced motion is on.
- **Reduced motion (1.7, 1.11, 14.6):** inertia and spring loops are skipped; the hook snaps directly to the clamped offset on release.

The clamp and elastic math are **pure functions** extracted to `src/lib/pan.ts` so they can be property-tested without a DOM. The rAF loop, pointer wiring, and transform application live in the `usePan` hook / `Room` component (animations stay out of `src/lib`).

### Station zoom model

Selecting a station (tap, mini-map, or Enter on a focused station) transitions the Room from "overview" to "focused" state:

- Compute the target transform that centers the station in the viewport at a zoom scale (`scale > 1`), then animate `x`/`y`/`s` with a Framer Motion spring. An overlay panel mounts with the station's controls (Requirement 2.1).
- A **Back** control returns to the overview transform and unmounts the panel (2.2, 2.3).
- Under reduced motion the transform is applied instantly with no transition (2.4).
- Each station shows a short plain-language "How it really worked" note with no trademarks or company names (2.5, 2.6). These notes are authored as static strings in each station component.

The Room is a small state machine:

```mermaid
stateDiagram-v2
  [*] --> Overview
  Overview --> Panning: pointerdown / arrow key
  Panning --> Overview: release (settle)
  Overview --> Focused: tap station / miniMap select / Enter
  Focused --> Overview: Back control
```

### Mini-map

A fixed-position `MiniMap` renders a scaled-down schematic of the room with a dot per station and a rectangle showing the current viewport. It subscribes to the live pan offset so the viewport rectangle tracks during a pan (Requirement 3.3). Selecting a station dot computes the centering offset for that station and hands it to the pan controller, which eases to it (3.2).

### Keyboard navigation

- The Room world element is focusable (`tabIndex=0`). Arrow keys pan by a fixed step via the same pan controller (Requirement 4.1).
- Each station is a focusable element in a roving-tabindex group; arrow/Tab moves focus between stations (4.3). Focusing a station eases the view toward it so the focused station is visible.
- Enter on a focused station opens it (4.2), equivalent to a tap.

## Components and Interfaces

New files follow the existing convention: pure logic in `src/lib` (no React), one PascalCase component per file under `src/components`, stations under `src/components/stations`, and the shared store as a context/hook.

### New `src/lib` modules (pure, property-tested)

```
src/lib/
  savedDecks.ts   # localStorage schema, serialize/deserialize, sort, rebuild
  pan.ts          # clampOffset, elastic overflow, bounds math
```

#### `savedDecks.ts`

```ts
/** Schema version for the persisted store; bump on breaking changes. */
export const SAVED_DECKS_VERSION = 1;

/** The canonical record we persist. We store the SOURCE MESSAGE plus
 *  metadata and rebuild cards with buildDeck() on load, so the encoding
 *  and image format are never duplicated or re-specified here. */
export interface SavedDeckRecord {
  /** Stable unique id (e.g. crypto.randomUUID()). */
  id: string;
  /** Epoch milliseconds the deck was created. */
  created: number;
  /** The sanitised source message (already uppercased/filtered). */
  message: string;
  /** Where the deck came from: 'created' when punched by the user at the
   *  Keypunch station, 'received' when decoded from a friend's image at the
   *  Card reader station. */
  origin: DeckOrigin;
}

/** The recorded source of a saved deck. */
export type DeckOrigin = 'created' | 'received';

/** The persisted envelope written to localStorage. */
export interface SavedDecksEnvelope {
  version: number;
  decks: SavedDeckRecord[];
}

/** A deck as consumed by the UI: the record plus its rebuilt cards. */
export interface SavedDeck extends SavedDeckRecord {
  cards: import('./deck.js').Card[];
}

export type SortKey = 'newest' | 'oldest' | 'az' | 'length';

/** Serialize the in-memory records to the JSON string stored in localStorage. */
export function serializeDecks(records: readonly SavedDeckRecord[]): string;

/** Parse a stored string. Returns [] on any malformed/corrupt input
 *  (never throws) so the Room can start empty and keep working.
 *  Backward compatibility: a record that parses correctly but is missing the
 *  `origin` field (written before deck origin existed) is loaded with
 *  `origin` defaulted to 'created'. */
export function deserializeDecks(raw: string | null): SavedDeckRecord[];

/** Rebuild UI decks (records + cards) from records, using buildDeck. */
export function hydrate(records: readonly SavedDeckRecord[]): SavedDeck[];

/** Return a NEW array sorted by the given key. Pure; does not mutate.
 *  'newest'/'oldest' by created; 'az' by message; 'length' by message length.
 *  Stable for equal keys. */
export function sortDecks(decks: readonly SavedDeck[], key: SortKey): SavedDeck[];
```

The LocalStorage key is a single constant, e.g. `"punchline.savedDecks.v1"`.

#### `pan.ts`

```ts
export interface Offset { x: number; y: number; }

/** Inclusive min/max the offset may take to keep the world in view. */
export interface PanBounds { minX: number; maxX: number; minY: number; maxY: number; }

/** Clamp an offset to bounds, allowing up to `elastic` px of rubber-band
 *  overflow past each edge via a diminishing-returns curve.
 *  elastic = 0 produces a hard clamp (reduced-motion / snap). */
export function clampOffset(o: Offset, b: PanBounds, elastic: number): Offset;

/** True iff the offset is strictly within bounds (no overflow). */
export function isWithinBounds(o: Offset, b: PanBounds): boolean;

/** Nearest in-bounds offset (hard clamp, no elastic); spring-back target. */
export function nearestInBounds(o: Offset, b: PanBounds): Offset;
```

### Shared store: `DeckStoreProvider` / `useDeckStore`

A React context provides the single shared store (Requirements 8.1, 9.1, 12). It owns in-memory state, performs load on mount and save on change, and emits save/load events that drive the tape-reel and sorter animations.

```ts
export interface DeckStore {
  decks: SavedDeck[];                     // current order (sort applies here)
  /** Build + prepend + persist a deck with the given origin (default 'created').
   *  (6.4, 6.5, 7.13–7.15, 8.2) */
  addDeck(message: string, origin?: DeckOrigin): SavedDeck;
  /** Convenience wrapper for addDeck(message, 'received'), used by the Card
   *  reader station's "Save to stack" control after a successful decode. */
  addReceivedDeck(message: string): SavedDeck;
  deleteDeck(id: string): void;           // remove + persist (8.4, 12.3)
  selectDeck(id: string | null): void;    // current selection for stack/send
  selectedId: string | null;
  sortDecks(key: SortKey): void;          // reorder in place + persist (11, 12.3)
  /** Monotonic counters the UI watches to trigger spin animations (9.2, 9.3). */
  lastSavedAt: number | null;
  lastLoadedAt: number | null;
}

export function useDeckStore(): DeckStore;
```

`addDeck` sanitises nothing itself — the Compose flow already produces a sanitised message; the store persists that message string and calls `buildDeck` through `hydrate` to get cards. New decks are **prepended** so they land on top of the stack (8.2), regardless of origin. The `origin` parameter defaults to `'created'`, so the Keypunch station calls `addDeck(message)` (origin 'created', 6.5) and the Card reader station calls `addReceivedDeck(message)` (origin 'received', 7.14). Received decks are stored, prepended, sorted, and persisted through exactly the same path as created decks (11.8, 12.6).

### Room shell components

```
src/components/
  Room.tsx            # pannable canvas, state machine, keyboard, arrow hints
  MiniMap.tsx         # overview + jump-to
  StationFrame.tsx    # wraps a station: illustration (overview) + panel (focused) + Back + "How it really worked" note
  illustrations/      # inline-SVG flat machine graphics (TapeReelsSvg, ReaderSvg, PrinterSvg, SorterSvg, KeypunchSvg, CardStackSvg)
src/components/stations/
  KeypunchStation.tsx
  CardReaderStation.tsx
  CardStackStation.tsx
  TapeDrivesStation.tsx
  PrinterStation.tsx
  SorterStation.tsx
```

```ts
/** One station's placement and identity, defined once in a layout constant. */
export interface StationDef {
  id: 'keypunch' | 'reader' | 'stack' | 'tape' | 'printer' | 'sorter';
  label: string;
  /** Canvas position of the station's center, in world px. */
  pos: { x: number; y: number };
  /** Compass direction from center, used for arrow hints / mini-map. */
  dir: 'left' | 'up' | 'top-right' | 'right' | 'bottom-right' | 'down';
}

export interface StationFrameProps {
  def: StationDef;
  focused: boolean;              // this station is the zoomed one
  onOpen(): void;                // tap / Enter
  onBack(): void;                // back control
  howItWorked: string;           // plain-language note, no trademarks (2.5, 2.6)
  children: React.ReactNode;     // the station's controls panel
}

export interface RoomProps {
  stations: StationDef[];
}
```

`usePan` hook signature:

```ts
export interface UsePanResult {
  offset: Offset;                 // current translate
  scale: number;                  // current zoom (1 in overview)
  bind: React.HTMLAttributes<HTMLElement>; // pointer handlers to spread
  panTo(target: Offset, scale?: number): void; // mini-map / keyboard / focus
  nudge(dir: 'left' | 'right' | 'up' | 'down'): void; // arrow-key step
}
export function usePan(bounds: PanBounds, reducedMotion: boolean): UsePanResult;
```

### Station components

- **KeypunchStation** (6): renders the existing `Compose` flow inside the station panel. On "finished" it calls `store.addDeck(message)` (origin defaults to `'created'`) so the new deck appears on top of the stack and is persisted with a `'created'` origin (6.4, 6.5). `Compose` is lightly adapted to accept an `onDeckFinished(message)` callback; its internal build/encode/animation logic is unchanged.
- **CardReaderStation** (7): new decode UI (detailed below).
- **CardStackStation** (8): renders `SavedDeck`s as an overlapping, flippable stack using the existing `Card` renderer (8.7). Both `'created'` and `'received'` decks appear in the one stack (8.1). Each deck shows a visible **origin indicator** — a small badge/label reading e.g. "Created" vs "Received" (distinct icon + text, not colour alone, for contrast/accessibility per 14.4) — driven by `deck.origin` (8.8). Controls: flip/select, delete (8.4), send. Send uses the existing Web Share pattern from `Compose`: render the selected deck via `renderDeckToBlob`, then `navigator.canShare({files})` → `navigator.share`, else download the PNG (8.5, 8.6).
- **TapeDrivesStation** (9): an inline-SVG cabinet with two reels. It watches `store.lastSavedAt` / `store.lastLoadedAt`; a change triggers a reel-spin animation when reduced motion is off, and is a no-op visual when on (9.2–9.4).
- **PrinterStation** (10): shows the most recent decoded message on a paper strip, revealed line-by-line (Framer Motion stagger) when motion is allowed, or all at once under reduced motion (10.2, 10.3). The decoded message is passed from `CardReaderStation` through Room-level state.
- **SorterStation** (11): segmented control for `newest | oldest | az | length`. Selecting a key calls `store.sortDecks(key)`; when motion is allowed, cards animate "into bins" before the stack settles into the new order; under reduced motion the order updates with no animation (11.5–11.7).

#### CardReaderStation decode flow

```ts
type DecodeState =
  | { kind: 'idle' }
  | { kind: 'decoding' }                                   // reels spin (7.5/7.6)
  | { kind: 'revealing'; message: string; warnings: DecodeWarning[] } // col-by-col (7.7/7.8)
  | { kind: 'done'; message: string; warnings: DecodeWarning[] }
  | { kind: 'error'; message: string };                    // unreadable image (7.9)
```

- File input (7.2) and a drag-and-drop target (7.3) both feed one file to `decodeImageFile(blob)` from `decodeImage.ts` (7.4). No change to that library.
- While decoding, show `ReaderSvg` with spinning `TapeReelsSvg` (motion on) or static (motion off) (7.5, 7.6).
- On success, run a column-by-column typing reveal of the decoded message when motion is on; show it in full when motion is off (7.7, 7.8). The reveal is a component-level animation driven by a character index; `src/lib` is untouched.
- **Warnings (7.9–7.11):** `decodeImageFile` throws for an unreadable image (→ error state, 7.9) and returns `warnings: DecodeWarning[]`. The station maps warning `type` to user-facing banners: `missing-card` → "this deck is missing card(s)" (7.10); `unreadable-col`/`out-of-order` → "card N looks corrupt or out of order" (7.11). These come from the existing `DecodeWarning` shape in `deck.ts`.
- On success, render `Then_Vs_Now_View` from `thenVsNow(message)` in `thenVsNowContent.ts` (7.12). The decoded message is also lifted to Room state for the PrinterStation (10.1).
- **Save to stack (7.13–7.15):** in the `done` state the station shows a "Save to stack" control. Activating it calls `store.addReceivedDeck(message)`, which prepends the decoded deck onto the Card stack and persists it with a `'received'` origin (7.14, 7.15), using the same store path as created decks. The control is offered only after a successful decode (`done` state), not on error, and guards against duplicate saves of the same decode (e.g. disables once saved).

## Data Models

### localStorage schema

One key holds the entire store as a JSON envelope:

- **Key:** `punchline.savedDecks.v1`
- **Value:** JSON string of `SavedDecksEnvelope`:

```json
{
  "version": 1,
  "decks": [
    { "id": "f2c1…", "created": 1733270400000, "message": "HELLO WORLD", "origin": "created" },
    { "id": "a94d…", "created": 1733270300000, "message": "HI FROM A FRIEND", "origin": "received" }
  ]
}
```

Design decisions and rationale:

- **Store the source message, not the cards.** `buildDeck(message)` deterministically reproduces the exact cards (columns + `PNCH####` sequence numbers), so persisting the message plus `id` and `created` is sufficient and keeps the encoding/image format as the single source of truth in `deck.ts`. Rebuilding on load (`hydrate`) guarantees stored decks always match current encoding rules. This satisfies "store message, cards, and creation timestamp" (12.1) because the cards are a pure function of the stored message.
- **Version tag** (`version`) lets future formats migrate safely; unknown versions are treated as corrupt and reset (12.4).
- **Ordering is positional.** The array order is the stack order (top = index 0). Sorting rewrites the array order and persists it (11.7, 12.3).
- **Deck origin is a stored, persisted field.** Each record carries `origin` (`'created' | 'received'`) so the stack can show its badge and persistence treats both kinds identically (12.1, 12.6). The `version` stays `1`: adding `origin` is a backward-compatible extension because older records simply lack the field. On load, a record missing `origin` is not treated as corrupt — `deserializeDecks` defaults it to `'created'`, preserving every previously saved (pre-origin) deck. Received decks are stored, sorted, and persisted through the same code path as created decks; `origin` affects only the stack's display badge, never ordering or persistence behaviour (11.8, 12.6).

### Sort key semantics (Requirement 11)

| Key | Order | Comparator |
|---|---|---|
| `newest` | most → least recent | `b.created - a.created` |
| `oldest` | least → most recent | `a.created - b.created` |
| `az` | alphabetical by message | `a.message.localeCompare(b.message)` |
| `length` | by character count | `a.message.length - b.message.length` |

All comparators are stable (ties keep prior relative order) so sorting is a deterministic permutation.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The new **pure logic** (`savedDecks.ts`, `pan.ts`) is well-suited to property-based testing: `serialize`/`deserialize` is a round-trip, sorting has invariants (permutation + ordering + stability), rebuilding via `buildDeck` is deterministic, and the pan clamp has bound invariants. The UI stations (panning animation, SVG illustrations, zoom transitions, reveal animations) are tested with example/snapshot tests instead (see Testing Strategy). The existing encode/decode and image round-trip properties are **not re-specified or modified** here; they continue to live in the existing test suite and must keep passing (15.6).

### Property 1: Saved-decks serialization round-trip preserves origin

*For any* list of valid `SavedDeckRecord`s (each carrying an arbitrary `origin` of `'created'` or `'received'`), `deserializeDecks(serializeDecks(records))` returns a list equal to the original records, including each record's `origin`.

**Validates: Requirements 12.1, 12.3, 12.6**

### Property 2: Deserialize never throws and rejects corrupt data

*For any* string input (including malformed JSON, wrong shape, or an unknown version tag), `deserializeDecks` returns a `SavedDeckRecord[]` without throwing, yielding `[]` when the input is not a valid current-version envelope.

**Validates: Requirements 12.4**

### Property 3: Missing origin loads as 'created'

*For any* otherwise-valid persisted envelope whose records omit the `origin` field (data written before deck origin existed), `deserializeDecks` returns those records unchanged except that each gains `origin === 'created'`; records that already specify an `origin` keep it. The envelope is not treated as corrupt.

**Validates: Requirements 12.1, 12.6**

### Property 4: Hydration reproduces deck cards deterministically

*For any* `SavedDeckRecord`, the `cards` produced by `hydrate` equal `buildDeck(record.message)`, and hydrating the same record twice produces identical cards.

**Validates: Requirements 6.2, 6.3, 12.1, 15.1**

### Property 5: Sort is a correctly ordered, stable permutation

*For any* list of `SavedDeck`s (with arbitrary mixed `origin` values) and any sort key, `sortDecks` returns a list that (a) is a permutation of the input (same multiset of ids, and thus the same mix of origins — ordering never depends on `origin`), (b) is ordered non-decreasingly by that key's comparator, and (c) preserves the input order among elements with equal keys (stability).

**Validates: Requirements 11.1, 11.2, 11.3, 11.4, 11.8**

### Property 6: Adding a deck grows the store and places it on top

*For any* store state, any valid message, and any `origin` (`'created'` or `'received'`), `addDeck(message, origin)` yields a store whose deck count is one greater and whose top (index 0) deck has that message and that `origin`. Adding a received deck prepends exactly as adding a created deck does.

**Validates: Requirements 6.4, 6.5, 7.14, 7.15, 8.2, 12.6**

### Property 7: Delete removes exactly the chosen deck

*For any* store state and any id present in it, `deleteDeck(id)` yields a store that no longer contains that id and is otherwise unchanged (same remaining ids in the same relative order).

**Validates: Requirements 8.4, 12.3**

### Property 8: Pan clamp keeps the offset within bounds plus elastic range

*For any* offset, bounds, and non-negative elastic limit, `clampOffset` returns an offset that never exceeds the corresponding bound by more than `elastic` on any axis; and when `elastic` is 0 the result lies within the hard bounds.

**Validates: Requirements 1.8, 1.9, 1.11**

### Property 9: Clamp is idempotent at rest and nearestInBounds is a projection

*For any* offset already within bounds, `clampOffset(o, b, elastic) == o`; and *for any* offset, `nearestInBounds(o, b)` is within bounds and equals `o` when `o` was already within bounds.

**Validates: Requirements 1.8, 1.10, 1.11**

## Error Handling

| Condition | Handling | Requirement |
|---|---|---|
| Corrupt / unparseable localStorage, or unknown `version` | `deserializeDecks` catches and returns `[]`; the Room starts with an empty store and continues. No throw reaches the UI. | 12.4 |
| `localStorage` write fails (quota exceeded, private mode) | `save` is wrapped in try/catch; on failure the in-memory state is kept, a non-blocking notice is shown, and no exception propagates (no console error — logged via a guarded warning only in dev). | 12.5, 14.7 |
| `localStorage` unavailable entirely (disabled) | Store falls back to in-memory only; all operations still work for the session. | 12.5 |
| Uploaded image not a Punchline deck (bad fiducials / version) | `decodeImageFile` throws `InvalidDeckError` / newer-version error; the station enters `error` state and shows "couldn't read this image." | 7.9 |
| Decoded deck missing cards | `decodeImageFile` returns a `missing-card` warning; station shows an "incomplete deck" banner but still displays what decoded. | 7.10 |
| Corrupt / out-of-order card in a deck | `unreadable-col` / `out-of-order` warnings → per-card "card N looks corrupt" banner. | 7.11 |
| Pan offset driven out of range by rapid input | `clampOffset` bounds it every frame; spring/snap returns it in-bounds on release. | 1.8–1.11 |
| `navigator.share` unsupported or rejected | Fall back to PNG download (existing Compose pattern). | 8.6 |

The store must not emit uncaught exceptions or console errors during normal operation (Requirement 14.7).

## Card rendering bug fixes (Requirement 13)

Both fixes are **DOM-only** and confined to display; they do not touch `geometry.ts`, `render.ts`, encoding, or the image format, so the image round-trip tests are unaffected (15.4, 15.5, 15.6).

### Bug 1 — printed text overlaps Row 12 holes (13.1, 13.2)

In `Card.tsx` the printed characters are positioned at `top: (rowY(12) - 30) * scale`. `rowY(12)` is 50 px, so text sits around y≈20 px while the Row-12 hole spans ~37.5–62.5 px (center 50, height `HOLE_H`=25) — the glyphs collide with the top row of holes.

**Fix:** move the printed text into the **Top_Margin above Row 12**, i.e. position it so the character baseline sits above the top edge of the Row-12 hole rectangle. Concretely, place the printed row at a y derived from `rowY(12) - HOLE_H/2 - <text height>` (text fully above the hole's top edge), keeping the existing per-column `left: colX(col)` so horizontal alignment is unchanged. This is a pure layout offset change in the `printed.map(...)` style; hole positions (`holeRect`/`colX`/`rowY`) and the canvas renderer stay exactly as they are.

**Constraint:** the canvas `drawCard` in `render.ts` already prints text at `rowY(12) - 20` within the cream face and is validated by image round-trip tests; it is **not changed**. Only the DOM `Card` component's printed-text offset moves. The two renderers may now differ slightly in where the printed label sits; this is acceptable because the image format is defined by hole positions and fiducials, not the printed label, and only the DOM card had the visible overlap bug.

### Bug 2 — bottom rows hidden behind navigation (13.3)

Previously the bottom tab bar overlapped the lower rows of a card. With the tab bar removed and cards shown inside station panels, ensure the full card (through Row 9) is always visible:

- Station panels that contain a card are scrollable and have bottom padding including `env(safe-area-inset-bottom)`.
- The card wrapper gets enough vertical room for `CARD_HEIGHT * scale` plus the top-margin text; no fixed overlay covers the panel's content region.

## Visual language & theme override (Requirement 5)

### Always-light theme

The global stylesheet defines light tokens on `:root` and overrides them in `@media (prefers-color-scheme: dark)`. To force light within this feature **without editing the shared dark-mode rule** (which other/earlier surfaces may rely on), the Room shell sets an explicit light scope:

- The Room root element carries a class (e.g. `.room-scope`) that **redeclares the light token values** for all `--color-*` variables, so they win over the inherited dark-mode `:root` values regardless of OS preference (5.1, 5.2).
- Set `color-scheme: light` on that scope so form controls and scrollbars render light.

This keeps the override local to the feature and leaves `global.css`'s dark-mode block intact.

### Surfaces and motion

- Background: white with a subtle **dot-grid** pattern (CSS radial-gradient tile) (5.3).
- Stations: flat, minimal **inline-SVG** illustrations with rounded shapes and soft shadows (5.4). SVGs are React components under `components/illustrations`, keeping them stylable and accessible.
- Motion: Framer Motion springs for zoom and station entrance; all animation respects `prefers-reduced-motion` (14.6). No animation logic is added to `src/lib`.

## Accessibility (Requirement 14)

- All interactive controls have text labels / `aria-label` (14.1); the `Card` already provides `aria-label` alt text for the card image (14.2).
- Stations and their controls are keyboard operable via the roving-tabindex station group and Enter-to-open (14.3, 4.x).
- The light theme must meet contrast on text and controls (14.4); token values are the existing audited light tokens.
- The existing `HoleTooltip` tap-to-learn remains wired in the stations that show cards (14.5).
- Reduced motion disables inertia pan and zoom animation (14.6).
- No console errors in normal operation (14.7).

## Testing Strategy

### Preserve existing tests (Requirement 15.6)

The existing suite under `tests/` (`hollerith`, `deck`, `geometry`, `render`, `decodeImage`, `imageRoundTrip`, `thenVsNowContent`, `explainCol`, `setup`) must pass **unmodified**. The bug fixes and new code are additive; because Bug 1 only changes the DOM `Card` offset and leaves `render.ts` untouched, `imageRoundTrip.test.ts` and `render.test.ts` continue to hold.

### New property-based tests (fast-check, ≥100 runs)

Located under `tests/` mirroring `src/lib`: `savedDecks.test.ts`, `pan.test.ts`. Each property test is tagged with a comment referencing its design property, e.g. `// Feature: punchline-room, Property 1: Saved-decks serialization round-trip`. Each runs a minimum of 100 generated cases.

| Property | Test file | Generators |
|---|---|---|
| 1 Serialization round-trip (incl. origin) | `savedDecks.test.ts` | arrays of records with arbitrary message/created/id and arbitrary origin ('created'/'received') |
| 2 Deserialize never throws / rejects corrupt | `savedDecks.test.ts` | arbitrary strings, malformed JSON, wrong shapes, bad version |
| 3 Missing origin defaults to 'created' | `savedDecks.test.ts` | valid envelopes with the `origin` field omitted from some/all records |
| 4 Hydration determinism vs buildDeck | `savedDecks.test.ts` | arbitrary sanitised messages ≤720 chars |
| 5 Sort permutation + order + stability | `savedDecks.test.ts` | arbitrary deck lists with mixed origins, all four sort keys |
| 6 addDeck grows + top (any origin) | `savedDecks.test.ts` (pure reducer form) | arbitrary start state + message + arbitrary origin |
| 7 deleteDeck removes exactly one | `savedDecks.test.ts` (pure reducer form) | arbitrary state + present id |
| 8 clampOffset within bounds+elastic | `pan.test.ts` | arbitrary offsets, bounds, elastic ≥ 0 |
| 9 clamp idempotence / projection | `pan.test.ts` | arbitrary offsets and bounds |

Store mutations (`addDeck`/`deleteDeck`) are implemented as **pure reducer functions** in `savedDecks.ts` (e.g. `addRecord`, `removeRecord`) so Properties 5–6 can be tested without React; the `useDeckStore` hook wraps those reducers and adds persistence.

### Unit / example tests

- `savedDecks.ts`: explicit examples for the empty store, a single deck, the 720-char boundary, a legacy record missing `origin` (loads as `'created'`), and each corrupt-input shape (null, `""`, `"not json"`, wrong version, missing required fields).
- `pan.ts`: specific bound/elastic examples including zero-size bounds and exactly-on-edge offsets.

### UI tests (example / integration — PBT not applicable)

Panning animation, SVG rendering, zoom transitions, and reveal animations are UI behavior where behavior does not vary meaningfully with generated inputs, so they use example-based tests rather than properties:

- Room renders all six stations and centers on the title initially (1.1, 1.2); arrow-key nudge changes offset in the expected direction (4.1).
- Station open/back toggles the focused panel (2.1–2.3); reduced-motion path applies the transform without transition (2.4).
- CardReaderStation: a mocked `decodeImageFile` success shows the message, then-vs-now panel, and (mocked) feeds the printer; thrown error shows the unreadable banner; a `missing-card`/`unreadable-col` warning shows the right banner (7.9–7.12). The "Save to stack" control appears only in the `done` state (not on error), and activating it calls `store.addReceivedDeck(message)` once (7.13–7.15).
- CardStackStation send: `navigator.canShare` true → `share` called with a file; false → download path (8.5, 8.6).
- CardStackStation origin indicator: a stack mixing `'created'` and `'received'` decks renders both, and each deck shows the matching origin badge/label (distinct icon + text, not colour-only) (8.1, 8.8).
- Mini-map select calls `panTo` with the station's centering offset (3.2).

### Manual / non-automated checks

- Reduced-motion behavior across pan/zoom/reveal (visual).
- Contrast audit of the forced-light theme (14.4).
- No console errors during a full compose→save→decode→print session (14.7).
