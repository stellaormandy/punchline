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
| Room canvas & panning model — bento-grid layout (tile rects, tile-derived `layoutExtent`), home-zoomed Home_View (`Fit_Scale × 1.5`), scale-aware bounds, magnetic snap, blank-click/Escape to Home | 1 (incl. 1.2, 1.4, 1.5, 1.9–1.31), 4 |
| Station zoom & controls (focus zoom, hidden Back_To_Room_Control, Escape to Home) | 2 (incl. 2.2–2.5) |
| Mini-map (bottom-right, smaller/subtler, no overlap with Card Stack tile) | 3 (incl. 3.5, 3.6) |
| Keyboard navigation | 4 |
| Theme override & visual language (bento tiles: rounded rects, soft shadow, illustration fills tile, name in corner) | 5 (incl. 5.6), 14.4 |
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

  Room --> Pan[usePan hook - offset/scale/elastic drag/snap-on-release]
  Room --> MiniMap[MiniMap - jump-to menu]
  Room --> StationLayer[Station layer - bento tiles from stations.ts rects]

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

### Station spatial layout (bento grid)

The six stations and the center title are laid out as a **bento grid**: a tightly packed arrangement of rounded-rectangle tiles of varying sizes, with small even gaps and no empty space between tiles (Requirements 1.19–1.31, 5.6). Every tile's placement is expressed in a single layout constant (`src/lib/stations.ts`) so the mini-map, arrow hints, pan clamp, home-fit scale, and home-zoom all derive from one source of truth.

**Each station tile carries a world-space rect, not just a center point.** `StationDef` is extended with a `tile: { x, y, w, h }` giving the tile's top-left corner and size in world px, and the station's `pos` (center) is **defined as the tile's center** (`pos.x = tile.x + tile.w / 2`, `pos.y = tile.y + tile.h / 2`). This keeps `stations.ts` the single source of truth while all existing center-based snap/focus math (`snapTarget`, `panTo`, mini-map centering, `nextStationInDir`) keeps working unchanged against `pos`. `layoutExtent` now spans the **tile rects** (the full bento bounding box), not just the centers, so fit/home/bounds use the true tile extents (see below). The title is also a tile (it holds the arrow hints) but is **not a `StationDef`** — it is the home/center tile with its own rect constant; dragging never "opens" the title, it only resolves to Home.

**World coordinates.** The grid is three columns (left / middle / right) by three rows (top / middle / bottom), with the title at the center cell and Tape spanning the full left column top-to-bottom. The origin `(0, 0)` is the title tile's center, so `TITLE_POS` stays `{ x: 0, y: 0 }` and the Home offset (`-TITLE_POS * homeScale`) is `{0, 0}` — trivially in bounds. Tiles are placed with a uniform `GAP` of **40** world px and tile at the plane edges with no overlaps.

Exact tile rects (top-left `x`,`y` and size `w`×`h`, world px):

| Tile | Grid position | Center (`pos`) | Tile rect `{x, y, w, h}` |
|---|---|---|---|
| Tape Drives | full left column (tall) | `(-640, 0)` | `{ x: -920, y: -660, w: 560, h: 1320 }` |
| Printer | top-middle | `(0, -440)` | `{ x: -320, y: -660, w: 640, h: 440 }` |
| Card Stack | top-right | `(640, -440)` | `{ x: 360, y: -660, w: 560, h: 440 }` |
| `punchline` title | center | `(0, 0)` | `{ x: -320, y: -180, w: 640, h: 360 }` |
| Card Reader | middle-right | `(640, 0)` | `{ x: 360, y: -180, w: 560, h: 360 }` |
| Sorter | bottom-middle | `(0, 440)` | `{ x: -320, y: 220, w: 640, h: 440 }` |
| Keypunch | bottom-right | `(640, 440)` | `{ x: 360, y: 220, w: 560, h: 440 }` |

The columns span x-ranges `[-920, -360]` (left), `[-320, 320]` (middle), `[360, 920]` (right) — a 40 px gap between each. The middle/right rows span y-ranges `[-660, -220]` (top), `[-180, 180]` (middle), `[220, 660]` (bottom) — again 40 px gaps. Tape fills the whole left column `y ∈ [-660, 660]`. There is no uncovered space inside the bounding box other than the uniform gaps (Requirements 1.20, 1.21).

The **direction assignments stay consistent** with the earlier layout so arrow hints and `nextStationInDir` behave the same: tape = `left`, printer = `up` (top-middle), stack = `top-right`, reader = `right` (middle-right), sorter = `down` (bottom-middle), keypunch = `bottom-right`.

```mermaid
graph TD
  subgraph Bento grid
    TAPE[Tape Drives<br/>full left column] 
    PR[Printer<br/>top-middle]
    ST[Card Stack<br/>top-right]
    TITLE[punchline title<br/>center]
    RD[Card Reader<br/>middle-right]
    SO[Sorter<br/>bottom-middle]
    KP[Keypunch<br/>bottom-right]
  end
```

| Station / tile | Direction | Grid cell | Requirement |
|---|---|---|---|
| `punchline` title | center | center | 1.3, 1.25, 1.26 |
| Tape Drives | left | full left column (tall) | 1.22, 9 |
| Printer | up | top-middle | 1.23, 10 |
| Card Stack | top-right | top-right | 1.24, 8 |
| Card Reader | right | middle-right | 1.27, 7 |
| Sorter | down | bottom-middle | 1.28, 11 |
| Keypunch | bottom-right | bottom-right | 1.29, 6 |

`nextStationInDir` (arrow-key focus movement) is unaffected: it depends only on the relative direction between station `pos` values, and the centers above preserve the same relative arrangement as before.

**`layoutExtent` spans the tile rects.** `layoutExtent(stations)` returns the axis-aligned world bounding box of **every tile rect plus the title tile rect** — `min` of each tile's `x`/`y` and `max` of each tile's `x + w`/`y + h`. For the arrangement above this is `{ minX: -920, maxX: 920, minY: -660, maxY: 660 }` (1840 × 1320 world px). The home-fit scale and the pan clamp both derive from this true tile extent, so fit/home/bounds use the real edges of the outermost tiles rather than just the station centers. At a typical 1024×768 viewport the box is ≈1.8× wide and ≈1.7× tall, within the ≤2.5× budget of Requirement 1.2.

### Panning model

The Room is a fixed-size viewport containing an inner "world" element that is translated and scaled by a CSS `transform: translate3d(x, y, 0) scale(s)`. Panning changes `x`/`y`; the Home_View and station zoom change `x`/`y`/`s` together. Unlike the earlier model, **scale now varies between views**: the Home_View uses `homeScale = fitScale(...) × HOME_ZOOM` (a partially-zoomed-in view, see below), and a focused station uses a larger `focusScale`. Because scale varies, every piece of pan math that converts between world and screen space must account for the current scale.

**Scale-aware bounds.** Centering a station at world position `p` under scale `s` requires `offset = -p * s` so the station lands at the viewport center. The reachable offset range therefore depends on scale: the pan bounds for a given scale `s` are the negated, scaled layout extent,

```
boundsAt(extent, s) = {
  minX: -extent.maxX * s, maxX: -extent.minX * s,
  minY: -extent.maxY * s, maxY: -extent.minY * s,
}
```

The Room recomputes the bounds whenever the active scale changes and passes them to the pure clamp/snap helpers, so "cannot pan into empty space beyond the outermost stations" (Requirement 1.13) holds at whatever scale the view is currently at.

**Home_View fit and home zoom (Requirements 1.5, 5).** A pure helper `fitScale(extent, viewport, margin, maxScale)` (in `src/lib/pan.ts`) computes the `Fit_Scale` — the scale at which the room's full bounding box (the tile-derived `layoutExtent` grown by `margin` so the outermost tiles are not clipped) fits inside the given `viewport`, capped at `maxScale` (default `1`). **`fitScale` itself is unchanged** by this feature: it still fits the extent within the viewport and its own output is always `≤ maxScale`.

The Home_View, however, is no longer the full fit: it is a **partially-zoomed, title-centered view at ~1.5× the fit scale**, so the user drags to explore the rest of the room (Requirement 1.5, and the `Home_View`/`Home_Scale` glossary entries). The Room computes:

```
HOME_ZOOM  = 1.5                               // home-zoom factor (constant)
Fit_Scale  = fitScale(extent, viewport, margin, maxScale)   // ≤ maxScale, unchanged
homeScale  = Fit_Scale × HOME_ZOOM             // the Home_Scale; MAY exceed maxScale
homeOffset = -TITLE_POS × homeScale            // = {0, 0}, title is the origin
```

`Home_Scale = Fit_Scale × HOME_ZOOM` is a simple, **deterministic product**. The `≤ maxScale` cap is an invariant of `fitScale`'s *own output*, not of the final home scale: because `HOME_ZOOM` is applied **after** `fitScale`, `homeScale` can intentionally be `> 1` (the whole room no longer fully fits at Home by design — only the title tile and the inner portions of the adjacent tiles are visible). The cap is deliberately not a cap on `homeScale`.

The home offset stays `{0, 0}` (the title is the world origin), so it is trivially inside `boundsAt(extent, homeScale)` on both axes: `boundsAt` returns `minX = -maxX·s ≤ 0 ≤ -minX·s = maxX` for a tile extent that straddles the origin, and likewise for y. `snapTarget`/`clampOffset` therefore keep the home offset in bounds at the home scale with no special-casing. Because `homeScale < focusScale`, a focused station still zooms the view in further than Home.

Where `margin` is referenced below as "a station half-size," it is the `FIT_MARGIN` world-px breathing room added around the tile extent in `fitScale`; it does not change with the home zoom.

Pan behavior is implemented in a `usePan` hook:

- **Input:** unified Pointer Events (`pointerdown`/`pointermove`/`pointerup`), covering mouse and touch (Requirements 1.7, 1.8). The hook uses `setPointerCapture` so a drag that leaves the element still tracks.
- **Drag:** while dragging, `offset = dragStartOffset + (pointer - dragStartPointer)`, clamped each move with elastic overflow.
- **Clamp with elastic overflow (1.13, 1.14):** the pure function `clampOffset(offset, bounds, elasticLimit)` keeps the offset within the (scale-aware) room bounds. When the raw offset exceeds a bound, the overflow is passed through a diminishing-returns function so movement past the edge shrinks the farther you drag (rubber-band). The overflow never exceeds `elasticLimit`.
- **Magnetic snap on release (1.9–1.12, 1.15, 1.16):** on release the hook calls the pure `snapTarget(...)` selector (below) to pick the settled view — either a station-centered transform or the Home_View — and eases to it. This **replaces** the old free-inertia glide followed by spring-back-to-nearest-in-bounds: the view no longer rests wherever momentum and the clamp leave it, it is magnetically pulled to a station or home.
- **Reduced motion (1.12, 14.6):** the easing loop is skipped and the view is set directly to the `snapTarget`. Reduced motion still snaps to a `snapTarget` (a station or home), it just arrives instantly with no inertia or animation.

The clamp, elastic, fit-scale, and snap-selection math are all **pure functions** in `src/lib/pan.ts` so they can be property-tested without a DOM. The easing/spring loop, pointer wiring, and transform application live in the `usePan` hook / `Room` component (animations stay out of `src/lib`).

### Station zoom model

Selecting a station (tap, mini-map, Enter on a focused station, or a snap that resolves to a station) transitions the Room from the Home_View to a "focused" state:

- Compute the target transform that centers the station in the viewport at `focusScale` (`focusScale > homeScale`), then animate `x`/`y`/`s` with a Framer Motion spring. An overlay panel mounts with the station's controls (Requirement 2.1).
- Returning to the Home_View happens through three routes, all of which resolve to the Home_View transform (home offset + `homeScale`):
  - a **blank-canvas click/tap** where the pointer moved less than ~5 px between pointer-down and pointer-up (2 of Requirement 1.17/1.18);
  - the **Escape** key (Requirement 2.4);
  - the **visually hidden `Back_To_Room_Control`** for keyboard and screen-reader users (Requirement 2.2, 2.3).
- Under reduced motion the transform is applied instantly with no zoom transition (2.5).
- Each station shows a short plain-language "How it really worked" note with no trademarks or company names (2.6, 2.7). These notes are authored as static strings in each station component.

There is no longer a visible "Back to centre"/recenter button; the only on-screen way back to Home from a focused station is the blank-canvas click, with Escape and the hidden control as the keyboard/SR path.

The Room is a small state machine. `Home_View` is the settled, **partially-zoomed title-centered state** (at `homeScale = Fit_Scale × HOME_ZOOM ≈ 1.5× fit`, so the room does not fully fit and the user drags to explore — it is not a full-fit overview); `Panning` is an active drag; `Focused` is a station zoomed in further still:

```mermaid
stateDiagram-v2
  [*] --> Home_View
  Home_View --> Panning: pointerdown / arrow key
  Panning --> Home_View: release & snapTarget = home
  Panning --> Focused: release & snapTarget = station
  Home_View --> Focused: tap station / miniMap select / Enter
  Focused --> Home_View: blank-canvas click / Escape / Back_To_Room_Control
  Focused --> Panning: pointerdown
```

The **pointer-move threshold** (~5 px between pointer-down and pointer-up on blank canvas) is what distinguishes a click from a drag: a movement of 5 px or more is treated as a pan drag and never fires the "return to Home" click handler (Requirement 1.17, 1.18), so dragging never accidentally recenters the view.

### Mini-map

A fixed-position `MiniMap` renders a scaled-down schematic of the room with a dot per station and a rectangle showing the current viewport. It subscribes to the live pan offset and scale so the viewport rectangle tracks during a pan and resizes as the view zooms (Requirement 3.4). Selecting a station dot computes the centering offset for that station at `focusScale` and hands offset-plus-scale to the pan controller's `panTo`, which eases to it (3.3).

**Placement and prominence (Requirements 3.5, 3.6).** The mini-map is pinned to the **bottom-right corner** of the viewport and rendered **smaller and more subtly** than before, so it no longer overlaps the top-right Card Stack tile. Concretely, its schematic dimensions shrink (roughly 96 × 76 CSS px, down from 140 × 110) and its surface is lower-contrast (reduced opacity / lighter border and shadow) so it reads as a quiet overlay rather than a competing panel. Its **function is unchanged**: it still shows the station schematic, the live viewport rectangle, and jump-to-station on select. The world↔mini-map projection, the dots, and the `onJump` contract are all the same; only its pinned corner, size, and visual weight change (these are presentation concerns in `MiniMap.tsx` and `app.css`).

### Keyboard navigation

- The Room world element is focusable (`tabIndex=0`). Arrow keys pan by a fixed step via the pan controller's `nudge` (Requirement 4.1). A nudge moves the offset one step; the view then settles on its `snapTarget` so keyboard panning lands on a station or home exactly as pointer panning does. (Arrow-key behaviour is kept consistent with Requirement 4: a nudge pans a step rather than jumping focus between stations, and focus movement between stations is a separate roving-tabindex concern below.)
- Each station is a focusable element in a roving-tabindex group; arrow/Tab moves focus between stations via `nextStationInDir` (4.3). Focusing a station eases the view toward it so the focused station is visible.
- Enter on a focused station opens it (4.2), equivalent to a tap.
- Escape returns a focused station to the Home_View (2.4), and the visually hidden `Back_To_Room_Control` does the same for assistive technology (2.2, 2.3).

## Components and Interfaces

New files follow the existing convention: pure logic in `src/lib` (no React), one PascalCase component per file under `src/components`, stations under `src/components/stations`, and the shared store as a context/hook.

### New `src/lib` modules (pure, property-tested)

```
src/lib/
  savedDecks.ts   # localStorage schema, serialize/deserialize, sort, rebuild
  stations.ts     # compact layout constant, layoutExtent, nextStationInDir
  pan.ts          # clampOffset, elastic overflow, bounds math, fitScale, snapTarget
```

`stations.ts` keeps all layout as pure data: the `STATIONS` constant now carries a `tile` on each entry (with `pos` derived from it), plus the `TITLE_TILE` rect. No animation or CSS lives here (those are Room/StationFrame/app.css concerns, below).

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

/** A viewport size in screen px. */
export interface Viewport { width: number; height: number; }

/** The axis-aligned world bounding box of the layout (from stations.ts). */
export interface LayoutExtent { minX: number; maxX: number; minY: number; maxY: number; }

/** A settled view: where to translate, at what scale, and which station (if
 *  any) is focused. A `null` focus means the Home_View. */
export interface ViewTarget {
  offset: Offset;
  scale: number;
  focusedId: StationId | null;
}

/** Clamp an offset to bounds, allowing up to `elastic` px of rubber-band
 *  overflow past each edge via a diminishing-returns curve.
 *  elastic = 0 produces a hard clamp (reduced-motion / snap). */
export function clampOffset(o: Offset, b: PanBounds, elastic: number): Offset;

/** True iff the offset is within bounds on both axes (no overflow). */
export function isWithinBounds(o: Offset, b: PanBounds): boolean;

/** Nearest in-bounds offset (hard clamp, no elastic); snap/settle target. */
export function nearestInBounds(o: Offset, b: PanBounds): Offset;

/** Pan bounds for a given scale: the negated, scaled layout extent. Used so
 *  the clamp and snap stay correct as the view zooms (home vs focus scale). */
export function boundsAt(extent: LayoutExtent, scale: number): PanBounds;

/** Scale at which the room's bounding box (extent grown by `margin` px of
 *  world-space breathing room, e.g. a station half-size) fits inside
 *  `viewport`. Capped at `maxScale` (default 1) so the home view never zooms
 *  in past 1:1. Pure geometry; returns a positive finite scale. */
export function fitScale(
  extent: LayoutExtent,
  viewport: Viewport,
  margin: number,
  maxScale?: number,
): number;

/** Choose the settled view when a drag ends: a magnetic snap.
 *
 *  Maps the current view-center (the world point under the viewport center,
 *  derived from `offset` and `scale`) to the nearest station center. If the
 *  nearest attractor is the title/home region (within `homeThreshold` world px
 *  of TITLE_POS), returns the Home_View (offset centered on the title at
 *  `homeScale`, focusedId = null). Otherwise returns that station centered at
 *  `focusScale` with its id as `focusedId`.
 *
 *  The returned offset is always produced through `boundsAt(extent, scale)` +
 *  `nearestInBounds`, so it is guaranteed to lie within the room bounds for the
 *  returned scale. Pure and deterministic: no DOM, no animation. */
export function snapTarget(args: {
  offset: Offset;
  scale: number;
  stations: readonly StationDef[];
  titlePos: Offset;
  extent: LayoutExtent;
  viewport: Viewport;
  homeScale: number;
  focusScale: number;
  homeThreshold: number;
}): ViewTarget;
```

`fitScale` and `snapTarget` are pure selection/geometry math (no React, no animation); the easing that moves the live view to a `snapTarget` lives in `usePan`. `StationDef`/`StationId` are imported from `stations.ts`; `boundsAt` is the single place the scale-aware bounds are computed so `Room`, `usePan`, and `snapTarget` agree.

**Home zoom lives in the Room, not in `fitScale`.** `fitScale` keeps its exact current signature and behavior (fit the extent within the viewport, output `≤ maxScale`). The `× HOME_ZOOM` factor is applied in `Room` when it derives `homeScale`, so the pure fit geometry stays unchanged and independently property-tested. The `homeScale` and `focusScale` passed into `snapTarget`/`usePan` are just numbers; `snapTarget` already centers the title at whatever `homeScale` it is given and clamps through `boundsAt(extent, homeScale)`, so it keeps working when `homeScale = fitScale × 1.5` with no change to its contract. Because `homeScale = fitScale × HOME_ZOOM` is a one-line deterministic product rather than its own geometry, a dedicated pure `homeScaleFrom(...)` helper in `pan.ts` is **not** added; the relationship is covered by Property 11 (for `fitScale`) plus a Room-level example test asserting `homeScale === fitScale(...) * HOME_ZOOM`.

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
  Room.tsx            # pannable canvas, state machine, keyboard, arrow hints, blank-click/Escape-to-Home, hidden Back_To_Room_Control
  MiniMap.tsx         # overview + jump-to
  StationFrame.tsx    # wraps a station: illustration (home) + panel (focused) + visually-hidden Back_To_Room_Control + "How it really worked" note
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
/** A rounded-rectangle station tile in world px: top-left corner + size. */
export interface TileRect {
  x: number; // left edge (world px)
  y: number; // top edge (world px)
  w: number; // width (world px)
  h: number; // height (world px)
}

/** One station's placement and identity, defined once in a layout constant. */
export interface StationDef {
  id: 'keypunch' | 'reader' | 'stack' | 'tape' | 'printer' | 'sorter';
  label: string;
  /**
   * The station's bento tile in world px (position + size). This is the single
   * source of truth; `pos` is derived as the tile's center so all existing
   * center-based snap/focus math keeps working.
   */
  tile: TileRect;
  /** Canvas position of the station's center, in world px (= tile center). */
  pos: { x: number; y: number };
  /** Compass direction from center, used for arrow hints / mini-map. */
  dir: 'left' | 'up' | 'top-right' | 'right' | 'bottom-right' | 'down';
}
```

Each `StationDef.pos` is `{ x: tile.x + tile.w / 2, y: tile.y + tile.h / 2 }`. The title tile is a separate `TITLE_TILE: TileRect` constant (not a `StationDef`), and `TITLE_POS` is its center `{0, 0}`. `layoutExtent` is redefined to span the tile rects:

```ts
/** AABB over every station tile rect AND the title tile rect (world px). */
export function layoutExtent(
  stations?: readonly StationDef[],
): LayoutExtent; // { minX, maxX, minY, maxY } over tile edges, not just centers

export interface StationFrameProps {
  def: StationDef;
  focused: boolean;              // this station is the zoomed one
  onOpen(): void;                // tap / Enter
  /** Return to the Home_View. Rendered as a VISUALLY HIDDEN control
   *  (class .sr-only / visually-hidden) so keyboard and screen-reader users
   *  have a reachable "Back to room" button, while pointer users return via a
   *  blank-canvas click or Escape (2.2, 2.3). */
  onBack(): void;
  howItWorked: string;           // plain-language note, no trademarks (2.6, 2.7)
  children: React.ReactNode;     // the station's controls panel
}

export interface RoomProps {
  stations: StationDef[];
}
```

**Room interaction model.** The Room owns the focused-station state and wires the pan controller to the compact layout:

- It derives `Fit_Scale = fitScale(layoutExtent(stations), viewport, FIT_MARGIN, HOME_MAX_SCALE)` and then `homeScale = Fit_Scale × HOME_ZOOM` (`HOME_ZOOM ≈ 1.5`, so `homeScale` MAY exceed 1 — this is intentional; the room no longer fully fits at Home). It keeps a fixed `focusScale > homeScale`, builds the Home_View transform (`offset = -titlePos * homeScale = {0,0}`, `scale = homeScale`), and passes `{ stations, titlePos, extent, viewport, homeScale, focusScale, homeThreshold, reducedMotion, onSnap }` to `usePan`. `layoutExtent` here spans the tile rects, so fit/bounds use the true outer-tile edges.
- **Opening a station** (tap / Enter / mini-map / a release that snaps to a station) sets the focused id and drives the view to that station via `snapTarget`/`panTo` at `focusScale` (Requirement 2.1).
- **Returning to Home** has three routes, all easing to the Home_View transform:
  - *Blank-canvas click/tap* — a pointer down-then-up on a blank part of the canvas (not a station illustration or control) where the pointer moved **less than 5 px** is treated as a click and returns to Home (1.17); a movement of 5 px or more is a drag and is ignored by the click handler (1.18). The Room tracks pointer-down position and the total movement to make this decision, so a drag can never register as a recenter click.
  - *Escape key* — returns to Home from a focused station (2.4).
  - *Visually hidden `Back_To_Room_Control`* — a `.sr-only`/`visually-hidden` button inside the focused `StationFrame`, so keyboard and screen-reader users can return to Home even though there is no visible recenter button (2.2, 2.3).
- The previously visible "Back to centre"/recenter button is **removed**; there is no visible recenter affordance.
- The mini-map jump and arrow-key panning continue to work (3, 4), and reduced motion still applies (snaps instantly, 14.6).

`usePan` hook signature:

```ts
export interface UsePanResult {
  offset: Offset;                 // current translate
  scale: number;                  // current zoom (homeScale at home, focusScale when focused)
  bind: React.HTMLAttributes<HTMLElement>; // pointer handlers to spread
  /** Ease the view to a target offset and optional scale: mini-map / keyboard
   *  focus / programmatic Home or station transforms. */
  panTo(target: Offset, scale?: number): void;
  /** Pan one fixed step in a compass direction, then settle on the snapTarget. */
  nudge(dir: 'left' | 'right' | 'up' | 'down'): void;
}

/** What usePan needs to compute the snapTarget on release. The hook owns no
 *  layout knowledge itself; the Room passes the layout + scales + viewport in.
 *  `onSnap` lets the Room learn which station (or home) the view settled on so
 *  it can mount/unmount the focused panel. */
export interface UsePanConfig {
  stations: readonly StationDef[];
  titlePos: Offset;
  extent: LayoutExtent;
  viewport: Viewport;
  homeScale: number;
  focusScale: number;
  homeThreshold: number;
  reducedMotion: boolean;
  /** Called after a release settles, with the resolved focus (null = home). */
  onSnap(focusedId: StationId | null): void;
}

export function usePan(config: UsePanConfig): UsePanResult;
```

On release `usePan` computes `snapTarget(...)` from the config, eases `offset` + `scale` to it (spring when motion is allowed, instant set under reduced motion), and calls `onSnap(target.focusedId)` so the Room can open the focused station's panel or return to Home. During a drag the hook still pans with the elastic clamp against `boundsAt(extent, currentScale)`. `panTo(target, scale?)` eases to an arbitrary transform (used by the mini-map jump, keyboard focus, Escape/blank-click Home, and programmatic station open) and can now change scale as well as offset. `nudge` pans one step and then triggers the same snap settle. The old inertia-glide + spring-back-to-nearest-in-bounds path and its velocity sampling are removed.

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

The new **pure logic** (`savedDecks.ts`, `pan.ts`) is well-suited to property-based testing: `serialize`/`deserialize` is a round-trip, sorting has invariants (permutation + ordering + stability), rebuilding via `buildDeck` is deterministic, the pan clamp has bound invariants, the magnetic `snapTarget` must always land on a station-or-home within bounds (now with `extent` derived from the bento tile rects and a `homeScale` that may be `fitScale × 1.5 > 1`), and `fitScale` must always fit the extent within the viewport. The `homeScale = fitScale × HOME_ZOOM` relationship is a deterministic product covered by Property 11 plus a Room-level example (no separate pure property). The UI stations (panning animation, SVG illustrations, zoom transitions, reveal animations) are tested with example/snapshot tests instead (see Testing Strategy). The existing encode/decode and image round-trip properties are **not re-specified or modified** here; they continue to live in the existing test suite and must keep passing (15.6).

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

**Validates: Requirements 1.13, 1.14**

### Property 9: Clamp is idempotent at rest and nearestInBounds is a projection

*For any* offset already within bounds, `clampOffset(o, b, elastic) == o`; and *for any* offset, `nearestInBounds(o, b)` is within bounds and equals `o` when `o` was already within bounds.

**Validates: Requirements 1.13, 1.14**

### Property 10: Snap always lands on a station-or-home within bounds

*For any* offset and scale drawn from the configured ranges, any bento station layout (with `extent` derived from the station **tile rects**), and any `homeScale`/`focusScale` — including a `homeScale = fitScale × HOME_ZOOM` that may exceed 1 — `snapTarget(...)` returns a `ViewTarget` whose `focusedId` is either `null` (the Home_View, centered on the title at `homeScale`) or the id of one of the provided stations (centered at `focusScale`), and whose `offset` lies within `boundsAt(extent, target.scale)` — never between a station and home and never outside the room bounds. The result is deterministic for identical inputs. The station/home centering offsets are tile-center-based (`-pos · scale`) and the bounds are the tile-extent-based `boundsAt`, so the in-bounds guarantee holds regardless of how large `homeScale` is relative to 1.

**Validates: Requirements 1.9, 1.10, 1.12, 1.15, 1.16**

### Property 11: Fit scale fits the extent within the viewport

*For any* non-empty layout extent, any positive viewport, and any non-negative margin, `fitScale(extent, viewport, margin, maxScale)` returns a positive, finite scale no greater than `maxScale` (default `1`) such that the extent grown by `margin` on each side, scaled by the result, fits within the viewport on both axes (its scaled width ≤ viewport width and scaled height ≤ viewport height, up to floating-point tolerance), with equality on at least the binding axis whenever that scale is below `maxScale`.

**Validates: Requirements 1.5**

## Error Handling

| Condition | Handling | Requirement |
|---|---|---|
| Corrupt / unparseable localStorage, or unknown `version` | `deserializeDecks` catches and returns `[]`; the Room starts with an empty store and continues. No throw reaches the UI. | 12.4 |
| `localStorage` write fails (quota exceeded, private mode) | `save` is wrapped in try/catch; on failure the in-memory state is kept, a non-blocking notice is shown, and no exception propagates (no console error — logged via a guarded warning only in dev). | 12.5, 14.7 |
| `localStorage` unavailable entirely (disabled) | Store falls back to in-memory only; all operations still work for the session. | 12.5 |
| Uploaded image not a Punchline deck (bad fiducials / version) | `decodeImageFile` throws `InvalidDeckError` / newer-version error; the station enters `error` state and shows "couldn't read this image." | 7.9 |
| Decoded deck missing cards | `decodeImageFile` returns a `missing-card` warning; station shows an "incomplete deck" banner but still displays what decoded. | 7.10 |
| Corrupt / out-of-order card in a deck | `unreadable-col` / `out-of-order` warnings → per-card "card N looks corrupt" banner. | 7.11 |
| Pan offset driven out of range by rapid input | `clampOffset` bounds it every frame against the scale-aware bounds; the magnetic `snapTarget` returns it onto a station or home, in-bounds, on release. | 1.13, 1.14, 1.9, 1.10, 1.16 |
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
- **Bento tiles (Requirements 1.19–1.31, 5.6).** Each station — and the center title — renders inside its own **rounded-rectangle tile**: a generous corner radius, a soft shadow, and a white / very-light surface sitting on the dot-grid background. The tiles are sized and positioned from each `StationDef.tile` rect (and the `TITLE_TILE` rect) in world px: the world element is absolutely positioned per tile (`left: tile.x`, `top: tile.y`, `width: tile.w`, `height: tile.h`), so the bento grid packs tightly with the uniform 40 px gaps and no empty space (1.20) and the tiles are deliberately **unequal** in size (Tape is a tall full-column tile; the others vary, 1.21). Within each tile the **illustration fills most of the tile area** (1.30, 5.5) and the **station name sits in a corner** of the tile, not centered (1.31). These are CSS concerns in `Room.tsx` / `StationFrame.tsx` / `app.css`; no layout math or animation is added to `src/lib` (the rects come from the `stations.ts` data only).
- Stations: flat, minimal **inline-SVG** illustrations with rounded shapes and soft shadows (5.4). SVGs are React components under `components/illustrations`, keeping them stylable and accessible.
- **Mini-map (Requirements 3.5, 3.6).** Pinned to the **bottom-right** corner of the viewport, rendered **smaller and more subtly** than the station tiles (reduced dimensions, lower-contrast surface/border/shadow) so it never overlaps the top-right Card Stack tile. Purely CSS/positioning in `MiniMap.tsx` / `app.css`; its schematic/jump behavior is unchanged.
- Motion: Framer Motion springs for zoom and station entrance; all animation respects `prefers-reduced-motion` (14.6). No animation logic is added to `src/lib`.

## Accessibility (Requirement 14)

- All interactive controls have text labels / `aria-label` (14.1); the `Card` already provides `aria-label` alt text for the card image (14.2).
- Stations and their controls are keyboard operable via the roving-tabindex station group and Enter-to-open (14.3, 4.x).
- The light theme must meet contrast on text and controls (14.4); token values are the existing audited light tokens.
- The existing `HoleTooltip` tap-to-learn remains wired in the stations that show cards (14.5).
- Reduced motion disables the snap easing and zoom animation: releases and view changes jump straight to the `snapTarget`/Home/station transform with no inertia or animation (14.6).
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
| 10 snapTarget lands on station-or-home within bounds | `pan.test.ts` | arbitrary offsets/scales in range, bento station layouts (tile-derived extents), home/focus scales including `homeScale` drawn with values `> 1` (fit × ~1.5) |
| 11 fitScale fits extent within viewport (≤ maxScale) | `pan.test.ts` | arbitrary non-empty extents, positive viewports, margins ≥ 0 |

Store mutations (`addDeck`/`deleteDeck`) are implemented as **pure reducer functions** in `savedDecks.ts` (e.g. `addRecord`, `removeRecord`) so Properties 5–6 can be tested without React; the `useDeckStore` hook wraps those reducers and adds persistence.

### Unit / example tests

- `savedDecks.ts`: explicit examples for the empty store, a single deck, the 720-char boundary, a legacy record missing `origin` (loads as `'created'`), and each corrupt-input shape (null, `""`, `"not json"`, wrong version, missing required fields).
- `pan.ts`: specific bound/elastic examples including zero-size bounds and exactly-on-edge offsets; a `fitScale` example where the extent is larger than the viewport (scale `< 1`) and one where it is smaller (scale capped at `1`); a `snapTarget` example at the title region (resolves to home) and one near a station center (resolves to that station), each verified in-bounds, including a case where the passed `homeScale` is `fitScale × 1.5 > 1` to confirm the home offset `{0,0}` stays in bounds.
- `stations.ts`: an example asserting each `StationDef.pos` equals its `tile` center, that `layoutExtent` equals the tile-edge bounding box `{ -920, 920, -660, 660 }`, that the tiles tile the plane with uniform 40 px gaps and no overlaps, and that Tape's tile spans the full left-column height.
- `Room` (example): `homeScale === fitScale(extent, viewport, FIT_MARGIN, HOME_MAX_SCALE) * HOME_ZOOM`, confirming the Home_Scale is the deterministic `Fit_Scale × 1.5` product (and may exceed 1).

### UI tests (example / integration — PBT not applicable)

Panning animation, SVG rendering, zoom transitions, and reveal animations are UI behavior where behavior does not vary meaningfully with generated inputs, so they use example-based tests rather than properties:

- Room renders all six stations as bento tiles and opens at the Home_View: a partially-zoomed, title-centered view at `homeScale = Fit_Scale × HOME_ZOOM (≈1.5×)` so the title tile and the inner portions of adjacent tiles are visible while the rest needs dragging (1.1, 1.2, 1.5, 1.19–1.31); arrow-key nudge changes offset in the expected direction (4.1).
- Station open sets the focused panel and zooms to `focusScale` (2.1); returning to Home works via a blank-canvas click under the 5 px move threshold (1.17), via Escape (2.4), and via the visually hidden `Back_To_Room_Control` (2.2, 2.3); a blank-canvas pointer gesture that moves ≥ 5 px does not recenter (1.18). Reduced-motion path applies the transform without transition (2.5).
- `snapTarget` on release settles the view on a station or the Home_View and never between them or out of bounds (1.9, 1.10, 1.15, 1.16), instantly under reduced motion (1.12).
- CardReaderStation: a mocked `decodeImageFile` success shows the message, then-vs-now panel, and (mocked) feeds the printer; thrown error shows the unreadable banner; a `missing-card`/`unreadable-col` warning shows the right banner (7.9–7.12). The "Save to stack" control appears only in the `done` state (not on error), and activating it calls `store.addReceivedDeck(message)` once (7.13–7.15).
- CardStackStation send: `navigator.canShare` true → `share` called with a file; false → download path (8.5, 8.6).
- CardStackStation origin indicator: a stack mixing `'created'` and `'received'` decks renders both, and each deck shows the matching origin badge/label (distinct icon + text, not colour-only) (8.1, 8.8).
- Mini-map select calls `panTo` with the station's centering offset (3.3); the mini-map is pinned bottom-right at a reduced size and does not overlap the Card Stack tile (3.5, 3.6).

### Manual / non-automated checks

- Reduced-motion behavior across pan/zoom/reveal (visual).
- Contrast audit of the forced-light theme (14.4).
- No console errors during a full compose→save→decode→print session (14.7).
