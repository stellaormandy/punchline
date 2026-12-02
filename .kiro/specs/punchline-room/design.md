# Design Document

## Overview

Punchline Room replaces the app's tab-bar navigation with a single "computer room" scene that scales to fit the screen. Nine flat machine illustrations ("stations") are laid out by fractional rectangles; clicking a machine zooms into that station's controls. This is a navigation and presentation layer: it reuses the encoding, deck, geometry, rendering, decoding, and comparison-content logic in `src/lib` unchanged, and reuses the Compose flow, `Card`, `Keypunch`, `BottomSheet`, and `HoleTooltip` components. The one genuinely new experience is the decode UI, built on top of the existing image-decoding library.

The feature adds:

1. A **Room shell** — one fit-to-screen inline-SVG Home_Scene plus a Focus_Mode zoom — that replaces `App.tsx`'s tab bar.
2. A **shared saved-decks store** persisted in `localStorage`, used by the card stack and tape drives.
3. A newly built **decode station** (upload, reader animation, column-by-column reveal, warnings, then-vs-now view).
4. A **fractional nine-tile layout** with two new stations (Tape storage, Card output) and the former center "title" promoted to a real **CPU station**.
5. A **static data-flow arrow layer** inside the Home_Scene, always visible.
6. **Hand-authored machine SVGs**, one per station.
7. **Boxless station tiles** — no station draws a visible box in either state; each illustration sits on the dot-grid with its name below it.
8. A **Playwright end-to-end layout harness** (separate from Vitest) that asserts, from real on-screen boxes, that machines/labels never overlap, every machine + label is visible, and each arrow's endpoints sit adjacent to its two connected tiles.

It also fixes two display bugs in the DOM card rendering and forces an always-light theme for this feature.

### Scope and non-goals

- **No change** to Hollerith encoding, the deck model, geometry constants, `render.ts`, or `decodeImage.ts`. These stay byte-for-byte identical. (Requirement 14)
- **No backend, no accounts.** All state lives in the browser. (Requirement 11.5)
- **No panning, no zooming the Home_View, no mini-map.** The Home_View is one SVG scene that only fits to the available space (Requirements 1.5, 1.6). The earlier pan/drag/elastic/magnetic-snap/mini-map model is removed (see "Deleted modules").
- The card bug fixes touch only the **DOM `Card` component**, never the canvas renderer used by the image round-trip tests. (Requirement 12, 14.6)
- Arrow geometry and all SVG markup live in the **component layer**; `src/lib` stays pure layout data (fractional rects, tile math, the arrow graph as data). (Requirements 15, 16; steering: "animations live in components, never in `src/lib`")
- The **E2E layout harness** (Playwright) runs against the live dev server and is kept **separate from the Vitest suite**. It depends on stable `data-*` selector hooks. (Requirement 17)

### Deleted modules (removed by this simplification)

The pan/zoom/mini-map architecture is gone. These files are **deleted**:

- `src/lib/pan.ts` (and `tests/pan.test.ts`) — `clampOffset`, `isWithinBounds`, `nearestInBounds`, `boundsAt`, `fitScale`, `frameScale`, `snapTarget`.
- `src/components/usePan.ts` — the pan hook (pointer drag, elastic overflow, snap easing).
- `src/components/MiniMap.tsx` (and `tests/MiniMap.test.tsx`) — the nine-marker overview.

`src/lib/stations.ts` is **kept** and continues to export the fractional `StationRect`/`TileRect`, `STATIONS`, `layoutExtent`, `FLOW_ARROWS`, and `arrowsForStation`. **`nextStationInDir` is dropped**: directional keyboard panning no longer exists, and native Tab order (DOM order of the station buttons) now provides keyboard movement (Requirement 3.1), so the directional-neighbor helper has no caller.

### Requirements traceability (section → requirements)

| Design section | Requirements |
|---|---|
| Room scene & Home_Scene (one fixed-viewBox SVG = `layoutExtent`, `preserveAspectRatio="xMidYMid meet"`, fit-to-screen, no pan/zoom, dot-grid) | 1 (incl. 1.1–1.15) |
| Boxless station tiles (no border/background/shadow/radius; illustration on dot-grid; name below; hit area = rect; `:focus-visible` ring only) | 1.9–1.17, 4.4, 4.6, 13.4 |
| Data-flow arrow layer (`FLOW_ARROWS` pure data, `arrowsForStation`, static `<path>` in the Home_Scene; thin light-grey, attached heads, outward-gap endpoints, always visible) | 15 (incl. 15.1–15.17) |
| Focus_Mode (click/Enter to zoom into a station; blank-click/Escape/Back_To_Room to return; art + label stay visible; hidden Back_To_Room_Control; no full-screen takeover) | 2 (incl. 2.1–2.13) |
| Keyboard navigation (Tab between stations, Enter to open) | 3 |
| Theme override & visual language | 4 (incl. 4.4, 4.6), 1.9, 1.13, 1.14, 1.16, 1.17, 13.4 |
| Machine illustrations (hand-authored inline SVG per station, palette, animatable groups) | 16 |
| CPU station (center tile, "punchline" wordmark + "CPU" label only, no direction hints, "what's in memory" panel) | 1.8, 16.2, 16.8 |
| End-to-end layout checks (Playwright: non-overlap, visibility, arrow adjacency at Home + each focused station; selector hooks) | 17 (incl. 17.1–17.8) |
| Keypunch station | 5, 14.2 |
| Card reader station (decode) | 6, 14.3, 14.8 |
| Card output station | 6, 16.2 |
| Card stack station | 7, 14.2 |
| Tape drive station | 8, 11.1 |
| Tape storage station | 11, 16.2, 16.8 |
| Printer station | 9 |
| Sorter station | 10 |
| Deck origin (created vs received) | 5.5, 6.13, 6.14, 6.15, 7.1, 7.8, 10.8, 11.1, 11.6 |
| Saved-decks store & persistence | 7, 8, 10, 11 |
| Card bug fixes | 12 |
| Accessibility | 13 |
| Reuse / non-regression | 14 |

## Architecture

### High-level structure

```mermaid
graph TD
  subgraph Shell
    App[App.tsx - Room shell]
    App --> Room[Room - Home_Scene + Focus_Mode]
    App --> DeckProvider[DeckStoreProvider - localStorage]
  end

  Room --> Scene[Home_Scene - one inline SVG, fixed viewBox = layoutExtent]
  Scene --> Flow[FlowArrows - static SVG paths behind machines]
  Scene --> StationLayer[Station layer - nine tiles from stations.ts rects]

  StationLayer --> Cpu[CpuStation -> what's in memory]
  StationLayer --> Keypunch[KeypunchStation -> Compose flow]
  StationLayer --> Reader[CardReaderStation -> decode UI]
  StationLayer --> Output[CardOutputStation]
  StationLayer --> Stack[CardStackStation]
  StationLayer --> Tape[TapeDriveStation]
  StationLayer --> Storage[TapeStorageStation]
  StationLayer --> Printer[PrinterStation]
  StationLayer --> Sorter[SorterStation]

  DeckProvider -. decks/addDeck/deleteDeck/sortDecks .-> Stack
  DeckProvider -. save/load spin events .-> Tape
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

### Station spatial layout (fractional nine-tile Room)

The nine stations are laid out as a **free fractional arrangement**, replacing the earlier equal-gap bento grid (Requirements 1.2, 1.3, 1.10). Every tile's placement is a single layout constant in `src/lib/stations.ts` so the arrow layer, the Home_Scene viewBox, and the focus zoom all derive from one source of truth.

#### Room world size and fractional rects

The Room world size is **`ROOM_W = 1840` × `ROOM_H = 1160`** world px. Each station's placement is a **`StationRect`** — four fractions `(fx, fy, fw, fh)` in `0..1` (Requirement 1.3). A fractional rect becomes a world-px `TileRect` by:

```
TileRect = { x: fx*ROOM_W, y: fy*ROOM_H, w: fw*ROOM_W, h: fh*ROOM_H }
```

The nine fractional `StationRect`s are exactly the Requirement 1.3 values:

| Station | `StationRect` (fx, fy, fw, fh) |
|---|---|
| Tape drive (`tape`) | `.07, .28, .29, .48` |
| Tape storage (`tapeStorage`) | `.05, .80, .31, .17` |
| Printer (`printer`) | `.41, .03, .19, .29` |
| CPU (`cpu`) | `.40, .38, .22, .15` |
| Card output (`cardOutput`) | `.64, .16, .12, .15` |
| Card stack (`stack`) | `.80, .07, .12, .29` |
| Card reader (`reader`) | `.66, .38, .22, .15` |
| Keypunch (`keypunch`) | `.40, .55, .19, .33` |
| Sorter (`sorter`) | `.66, .59, .22, .21` |

#### Coordinate space (no translation)

Because the Home_View no longer pans or zooms about a center, there is **no CPU-centered origin and no translation**. Tiles live in the natural Room coordinate space `[0..ROOM_W] × [0..ROOM_H]`, top-left origin, so the fractions map directly to world px. `pos` is the tile center `{ x: tile.x + tile.w/2, y: tile.y + tile.h/2 }`, used by the focus zoom and for routing arrows.

#### Resulting world-px tile rects

| Station | World `TileRect {x, y, w, h}` | Center `pos (x, y)` |
|---|---|---|
| `tape` | `{ 128.8, 324.8, 533.6, 556.8 }` | `(395.6, 603.2)` |
| `tapeStorage` | `{ 92, 928, 570.4, 197.2 }` | `(377.2, 1026.6)` |
| `printer` | `{ 754.4, 34.8, 349.6, 336.4 }` | `(929.2, 203)` |
| `cpu` | `{ 736, 440.8, 404.8, 174 }` | `(938.4, 527.8)` |
| `cardOutput` | `{ 1177.6, 185.6, 220.8, 174 }` | `(1288, 272.6)` |
| `stack` | `{ 1472, 81.2, 220.8, 336.4 }` | `(1582.4, 249.4)` |
| `reader` | `{ 1214.4, 440.8, 404.8, 174 }` | `(1416.8, 527.8)` |
| `keypunch` | `{ 736, 638, 349.6, 382.8 }` | `(910.8, 829.4)` |
| `sorter` | `{ 1214.4, 684.4, 404.8, 243.6 }` | `(1416.8, 806.2)` |

The implementation computes these from the fractions at module load (not hard-coded); the table is the derived result for tasks/tests to assert against. **No two tiles overlap and every tile lies within the Room box** (Requirements 1.11, 1.12): pairwise axis-aligned overlap is false for all 36 pairs, and each fractional rect satisfies `fx ≥ 0`, `fy ≥ 0`, `fx+fw ≤ 1`, `fy+fh ≤ 1`.

#### `StationId` and the CPU station

```ts
export type StationId =
  | 'cpu' | 'keypunch' | 'reader' | 'cardOutput' | 'stack'
  | 'tape' | 'tapeStorage' | 'printer' | 'sorter';
```

**CPU is a real `StationDef`.** Tapping the CPU opens a "what's in memory" panel (the current message as characters), so it is a genuine openable station. It carries the "punchline" wordmark and the "CPU" label only — **no directional arrow hint labels** (Requirements 1.8, 16.2). There is no separate title/home constant: the CPU is a station in `STATIONS` like the others.

#### `layoutExtent` and the Home_Scene viewBox

**`layoutExtent` spans all nine tile rects plus the arrows' outward gap.** For the rects above the tile AABB is `{ minX: 92, maxX: 1692.8, minY: 34.8, maxY: 1125.2 }`. The Home_Scene's SVG `viewBox` is this extent padded by a small margin (`SCENE_PAD`, ~24 world px, enough to contain the arrows' outward endpoints and head geometry so nothing is clipped), so `viewBox = "minX-PAD minY-PAD width+2PAD height+2PAD"`. `layoutExtent(stations)` is pure and lives in `stations.ts`; the padding constant lives with the Home_Scene rendering.

```mermaid
graph TD
  subgraph Fractional nine-tile Room
    PR[Printer<br/>.41,.03]
    ST[Card stack<br/>.80,.07]
    CO[Card output<br/>.64,.16]
    TD[Tape drive<br/>.07,.28]
    CPU[CPU<br/>.40,.38]
    RD[Card reader<br/>.66,.38]
    KP[Keypunch<br/>.40,.55]
    SO[Sorter<br/>.66,.59]
    TS[Tape storage<br/>.05,.80]
  end
```

### Home_Scene rendering model (chosen approach)

The Home_View is **one inline `<svg>` element** ("Home_Scene") with a **fixed `viewBox`** equal to the padded `layoutExtent` and **`preserveAspectRatio="xMidYMid meet"`** (Requirements 1.1, 1.5). The SVG is styled `width: 100%; height: 100%` within the Room viewport, so the browser scales the whole scene uniformly to fit and centers it; nothing drifts because machines, labels, and arrows all live in the same SVG user space. The scene sits on the white dot-grid background (Requirement 1.7). It does not pan or zoom (Requirement 1.6).

**Chosen content approach: SVG with `<foreignObject>` per tile.** Inside the Home_Scene, in painting order:

1. A **static `FlowArrows` layer** — plain SVG `<path>` + `<marker>` elements drawn first so arrows sit **behind** the machines (Requirement 15.1).
2. **Nine `<foreignObject>` elements**, one per station, each positioned at its world-px `TileRect` (`x=tile.x`, `y=tile.y`, `width=tile.w`, `height=tile.h`). Each `<foreignObject>` hosts the station's HTML subtree: the `Machine_Illustration` (itself an inline SVG) filling the tile, the station name label below it, and the focusable button that is the station's hit area.

**Why `<foreignObject>` over HTML-absolutely-positioned-over-SVG:** keeping the machines inside the same SVG user space means the single `viewBox` + `preserveAspectRatio` transform scales the arrows **and** the machines together with one browser-computed transform. There is no second JS transform to keep in sync, so machines, labels, and arrows provably share one scaling scene and cannot drift (the core requirement). `<foreignObject>` is well supported in current evergreen browsers (the only deploy target), lets each machine stay ordinary HTML/CSS/React (buttons, `:focus-visible`, labels, bottom sheets), and gives each tile a clean world-space rect for hit-testing and for the E2E box checks. An HTML-over-SVG overlay would require recomputing and applying the fit transform to the HTML layer in JS on every resize and risks sub-pixel drift against the SVG arrows; `<foreignObject>` avoids that entirely.

**Hit areas and focus.** Each `<foreignObject>` contains one focusable `<button>` (or `role="button"` element) sized to fill the foreignObject (`width:100%; height:100%`), carrying the station hooks (`data-station`/`data-testid="station-{id}"`), so the **click/tap/keyboard-focus hit area equals the Station_Rect** (Requirement 1.15). The button is boxless; the `Focus_Ring` shows only under `:focus-visible` (Requirements 1.16, 1.17). Native DOM/Tab order of the nine buttons provides keyboard movement (Requirement 3.1); Enter activates the focused button to open the station (Requirements 2.2, 3.2).

### Data-flow arrow graph

A pure data structure in `src/lib/stations.ts` lists how data moves between stations (Requirement 15). Each arrow references **two existing `StationId`s** and carries its direction and line style:

```ts
/** One connector in the data-flow graph between two existing stations.
 *  `from`/`to` MUST both be ids in STATIONS (asserted by an example test). */
export interface FlowArrow {
  from: StationId;
  to: StationId;
  /** Drawn double-headed (data moves both ways). */
  bidirectional: boolean;
  /** Drawn dotted (a secondary / optional path). */
  dotted: boolean;
}

export const FLOW_ARROWS: readonly FlowArrow[];
/** Every FLOW_ARROWS entry whose `from` or `to` equals `id`. Pure. */
export function arrowsForStation(id: StationId): FlowArrow[];
```

The exact graph (Requirements 15.2–15.10), each entry referencing two of the nine station ids:

| Arrow | `from` → `to` | bidirectional | dotted | Requirement |
|---|---|---|---|---|
| tape ↔ cpu | `tape` → `cpu` | true | false | 15.2 |
| tape ↔ tapeStorage | `tape` → `tapeStorage` | true | false | 15.3 |
| cpu → printer | `cpu` → `printer` | false | false | 15.4 |
| cpu ↔ reader | `cpu` → `reader` | true | false | 15.5 |
| reader → cardOutput | `reader` → `cardOutput` | false | false | 15.6 |
| cardOutput → stack | `cardOutput` → `stack` | false | false | 15.7 |
| stack → reader (dotted) | `stack` → `reader` | false | true | 15.8 |
| keypunch → sorter | `keypunch` → `sorter` | false | false | 15.9 |
| sorter → reader | `sorter` → `reader` | false | false | 15.10 |

`arrowsForStation` is retained (it can still drive incidental hover affordances), but reveal-on-focus is gone: **all arrows are drawn statically and remain visible at all times** (Requirement 15.17).

**Rendering lives in the component layer, not `src/lib`.** `FlowArrows.tsx` renders the whole graph as static SVG inside the Home_Scene, in the scene's world space:

- Each arrow is a **thin, light-grey line with `stroke-linecap="round"`/`stroke-linejoin="round"`**, drawn as a **straight line or a single-elbow** path between the two tiles (Requirement 15.12).
- **Endpoints sit a small gap OUTSIDE each tile's facing edge** (Requirement 15.13). `facingEdge(fromTile, toTile)` picks the edges facing each other by comparing centers along the dominant axis; the endpoint is the facing-edge midpoint pushed outward by `ARROW_GAP` (~8–16 world px) along the outward normal. `elbowPath(start, end)` draws a straight or single-elbow path between the two gapped endpoints, so an arrow never overlaps a tile rect and never floats in empty space (Requirement 15.13).
- **Arrowheads are attached to the line ends** (Requirements 15.14–15.16) as SVG `marker` elements referenced by `marker-start`/`marker-end`, with `markerUnits="userSpaceOnUse"` (fixed small world size, head ~12–16 world px), `refX`/`refY` at the head tip and `orient="auto"` so the tip sits exactly on the endpoint with no gap. A **bidirectional** arrow sets both markers (15.15); a **one-way** arrow sets only `marker-end` at the destination (15.16). Dotted arrows use `stroke-dasharray` (15.8).
- **Always visible** — no default-hidden state, no fade, no flow animation, no per-station reveal (Requirement 15.17).
- **Test hook:** each rendered arrow exposes **`data-arrow="{from}->{to}"`** on its `path` (or wrapping `<g>`) so the E2E harness can read a specific connector's endpoint box.

`FlowArrows` receives `{ stations }`; the geometry math (`facingEdge` with the outward gap, `elbowPath`, marker placement) is a component concern, while the **graph itself (the pairs) is the pure `FLOW_ARROWS` data** in `src/lib`, testable without a DOM.

### Focus_Mode (station zoom model)

Selecting a station (click, or Enter on the focused station button) transitions the Room from the Home_View to **Focus_Mode** for that station; clicking empty space, Escape, or the Back_To_Room_Control returns to the Home_View (Requirements 2.1–2.7).

**Zoom mechanism.** The Room keeps a `focusedId: StationId | null`. Focus is expressed as a **CSS transform on the Home_Scene wrapper** (or on an outer `<g>`-equivalent): the scene is `scale`d and `translate`d so the focused tile's rect fills the viewport, animated with a Framer Motion spring. Returning sets the transform back to identity (the plain fit-to-screen scene). Because the whole scene transforms as one unit, the focused machine keeps the exact illustration + label the Home_View shows (Requirements 2.10, 2.11) — Focus_Mode does not mount a separate surface or swap in a text-only panel. Under `prefers-reduced-motion: reduce` the transform is applied **instantly** with no animation (Requirement 2.7). An alternative (mounting the focused station's richer controls in an overlay anchored to the tile) is used only for controls that need scroll space (e.g. the decode panel); those controls attach **in place** beside/below the zoomed machine and never become a full-screen panel that hides it (Requirement 2.13).

Returning to the Home_View has three routes, all resetting `focusedId` to `null`:

- a **blank-area click/tap** on the scene outside any station (Requirement 2.3);
- the **Escape** key (Requirement 2.4);
- the **visually hidden `Back_To_Room_Control`** for keyboard/screen-reader users, reachable while focused (Requirements 2.5, 2.6, 2.13).

Each station shows a short plain-language "How it really worked" note with no trademarks/company names (Requirements 2.8, 2.9), authored as static strings (sourced from `docs/station-content.md`).

The Room is a small state machine:

```mermaid
stateDiagram-v2
  [*] --> Home_View
  Home_View --> Focus_Mode: click station / Enter on focused button
  Focus_Mode --> Home_View: blank-area click / Escape / Back_To_Room_Control
```

### Keyboard navigation

- The nine station buttons are in **natural DOM/Tab order**; Tab/Shift-Tab moves focus between stations (Requirement 3.1). No arrow-key panning, no roving tabindex, no `nextStationInDir`.
- **Enter** on the focused station button opens it into Focus_Mode (Requirements 3.2, 2.2).
- **Escape** returns a focused station to the Home_View (Requirement 2.4); the visually hidden `Back_To_Room_Control` does the same for assistive tech (Requirements 2.5, 2.6).

## Components and Interfaces

New files follow the existing convention: pure logic in `src/lib` (no React), one PascalCase component per file under `src/components`, stations under `src/components/stations`, and the shared store as a context/hook.

### New / changed `src/lib` modules (pure, tested)

```
src/lib/
  savedDecks.ts   # localStorage schema, serialize/deserialize, sort, rebuild (property-tested)
  stations.ts     # fractional layout + world rects, layoutExtent, FLOW_ARROWS graph (example-tested)
```

`pan.ts` is **deleted**. `stations.ts` keeps all layout as pure data: the fractional `StationRect`s, `ROOM_W`/`ROOM_H`, the derived `STATIONS` (each entry carrying a world `tile` and its center `pos`), `CPU_POS` (the cpu tile center, for the focus zoom), `layoutExtent`, the `FLOW_ARROWS` graph, and `arrowsForStation`. No animation, SVG, CSS, pan math, or `nextStationInDir` lives here.

#### `savedDecks.ts`

```ts
/** Schema version for the persisted store; bump on breaking changes. */
export const SAVED_DECKS_VERSION = 1;

/** The canonical record we persist. We store the SOURCE MESSAGE plus
 *  metadata and rebuild cards with buildDeck() on load, so the encoding
 *  and image format are never duplicated here. */
export interface SavedDeckRecord {
  id: string;            // stable unique id (e.g. crypto.randomUUID())
  created: number;       // epoch ms
  message: string;       // sanitised source message (uppercased/filtered)
  origin: DeckOrigin;    // 'created' (Keypunch) or 'received' (Card reader)
}

export type DeckOrigin = 'created' | 'received';

export interface SavedDecksEnvelope { version: number; decks: SavedDeckRecord[]; }

/** A deck as consumed by the UI: the record plus its rebuilt cards. */
export interface SavedDeck extends SavedDeckRecord {
  cards: import('./deck.js').Card[];
}

export type SortKey = 'newest' | 'oldest' | 'az' | 'length';

export function serializeDecks(records: readonly SavedDeckRecord[]): string;

/** Parse a stored string. Returns [] on any malformed/corrupt input (never
 *  throws). A record missing `origin` (written before deck origin existed)
 *  loads with `origin` defaulted to 'created'. */
export function deserializeDecks(raw: string | null): SavedDeckRecord[];

/** Rebuild UI decks (records + cards) from records, using buildDeck. */
export function hydrate(records: readonly SavedDeckRecord[]): SavedDeck[];

/** NEW array sorted by key. Pure, stable, does not mutate. */
export function sortDecks(decks: readonly SavedDeck[], key: SortKey): SavedDeck[];
```

The LocalStorage key is a single constant, e.g. `"punchline.savedDecks.v1"`.

#### `stations.ts` (layout + arrow graph)

```ts
export const ROOM_W = 1840;
export const ROOM_H = 1160;

export type StationId =
  | 'cpu' | 'keypunch' | 'reader' | 'cardOutput' | 'stack'
  | 'tape' | 'tapeStorage' | 'printer' | 'sorter';

/** Fractional rect: top-left + size as fractions (0..1) of the Room. */
export interface StationRect { fx: number; fy: number; fw: number; fh: number; }

/** World-px tile rect: top-left corner + size, natural Room coords. */
export interface TileRect { x: number; y: number; w: number; h: number; }

export interface StationDef {
  id: StationId;
  label: string;
  rect: StationRect;              // authored fractional rect (Requirement 1.3)
  tile: TileRect;                 // world-px tile derived from rect × ROOM
  pos: { x: number; y: number };  // tile center (used by the focus zoom)
}

/** CPU tile center (used as the focus-zoom target for the CPU). */
export const CPU_POS: { x: number; y: number };

/** All nine stations, world rects derived from fractions. */
export const STATIONS: readonly StationDef[];

export interface LayoutExtent { minX: number; maxX: number; minY: number; maxY: number; }

/** AABB spanning all nine tile rects (world px). Drives the Home_Scene viewBox. */
export function layoutExtent(stations?: readonly StationDef[]): LayoutExtent;

export interface FlowArrow { from: StationId; to: StationId; bidirectional: boolean; dotted: boolean; }
export const FLOW_ARROWS: readonly FlowArrow[];
export function arrowsForStation(id: StationId): FlowArrow[];
```

`STATIONS` is built by mapping each authored `{ id, label, rect }` through `rectToTile(rect)` (multiply by `ROOM_W`/`ROOM_H`), then `pos = tileCenter(tile)`. There is no translation and no title constant.

### Shared store: `DeckStoreProvider` / `useDeckStore`

A React context provides the single shared store (Requirements 7.1, 8.1, 11), owns in-memory state, loads on mount, saves on change, and emits save/load events for the tape animations.

```ts
export interface DeckStore {
  decks: SavedDeck[];
  addDeck(message: string, origin?: DeckOrigin): SavedDeck;   // default 'created'
  addReceivedDeck(message: string): SavedDeck;                // origin 'received'
  deleteDeck(id: string): void;
  selectDeck(id: string | null): void;
  selectedId: string | null;
  sortDecks(key: SortKey): void;
  lastSavedAt: number | null;
  lastLoadedAt: number | null;
}

export function useDeckStore(): DeckStore;
```

New decks are **prepended** so they land on top of the stack (Requirement 7.2), regardless of origin; Keypunch calls `addDeck(message)` ('created', 5.5) and the Card reader calls `addReceivedDeck(message)` ('received', 6.14). Received decks are stored, prepended, sorted, and persisted through exactly the same path as created decks (10.8, 11.6).

### Room shell components

```
src/components/
  Room.tsx            # Home_Scene (one fit-to-screen SVG, fixed viewBox), Focus_Mode state, keyboard, boxless tiles, blank-click/Escape-to-Home, hidden Back_To_Room_Control
  FlowArrows.tsx      # static SVG arrows inside the Home_Scene (always visible)
  StationFrame.tsx    # wraps a station: SAME illustration + name label in both states + visually-hidden Back_To_Room_Control + "How it really worked" note; later controls attach in place, never full-screen
  illustrations/      # hand-authored inline-SVG machine graphics
src/components/stations/
  CpuStation.tsx
  KeypunchStation.tsx
  CardReaderStation.tsx
  CardOutputStation.tsx
  CardStackStation.tsx
  TapeDriveStation.tsx
  TapeStorageStation.tsx
  PrinterStation.tsx
  SorterStation.tsx
```

`MiniMap.tsx` and `usePan.ts` are **deleted**.

```ts
export interface StationFrameProps {
  def: StationDef;
  focused: boolean;              // this station is the zoomed one
  onOpen(): void;                // click / Enter
  /** Return to the Home_View. Rendered VISUALLY HIDDEN so keyboard and
   *  screen-reader users have a reachable "Back to room" control, while
   *  pointer users return via a blank-area click or Escape. Reachable while
   *  focused (2.5, 2.6, 2.13). */
  onBack(): void;
  howItWorked: string;           // plain-language note, no trademarks (2.8, 2.9)
  /** The station's controls, attached in place beside/below the zoomed
   *  illustration. NEVER a full-screen panel that hides the illustration
   *  (2.11, 2.13). May be empty for presentational stations. */
  children?: React.ReactNode;
}

export interface FlowArrowsProps {
  /** The station layout, so the overlay can route each arrow between tiles. */
  stations?: readonly StationDef[];
}

export interface RoomProps {
  stations?: readonly StationDef[];
}
```

**StationFrame render contract (boxless, focus = zoom).** `StationFrame` renders **one and the same subtree** for both states: the `Machine_Illustration` (`data-role="machine"`, decorative/`aria-hidden`) sitting directly on the dot-grid with **no box of its own**, and the station **name label below it** (`data-testid="station-label-{id}"`, no scrollbar). The outer focusable element carries the station hooks (`data-station="{id}"`/`data-testid="station-{id}"`) at the **full tile-rect size** so it is the invisible hit/focus target (Requirement 1.15) and shows the `Focus_Ring` **only on `:focus-visible`** (1.16, 1.17).

- Overview and focused branches render the SAME art + label; `focused` only changes which controls (if any) attach in place and that the `Back_To_Room_Control` is active. The focused branch MUST NOT swap to a text-only panel or a `position: fixed` full-screen takeover that hides the illustration (2.10, 2.11, 2.13).
- The label element is never `overflow: auto`/scrollable (2.12).
- The visually hidden `Back_To_Room_Control` (`data-testid="back-to-room"`) is in the DOM while focused so assistive tech can return to Home (2.5, 2.6, 2.13).

**Room rendering (Home_Scene; boxless tiles; fixes the overflow bug).** `Room.tsx` renders the single Home_Scene `<svg>` (fixed `viewBox = layoutExtent + SCENE_PAD`, `preserveAspectRatio="xMidYMid meet"`) on the dot-grid, containing the static `FlowArrows` layer (drawn first, behind) and the nine `<foreignObject>` tiles from `STATIONS`. Each `<foreignObject>` is positioned from its `tile` rect; its hosted button/content uses **`box-sizing: border-box`** and **`overflow: hidden`**, so a tile's rendered size comes **strictly from its rect** and content is clipped — content can never grow the tile past its rect (Requirement 1.13; fixes the earlier overflow bug). Each tile is **boxless** (no border/background/shadow/radius, 1.9). The CPU tile renders the **"punchline" wordmark + "CPU" label only** — **no directional arrow hint labels** (Requirements 1.8). The former direction-hint chrome and `DIR_ARROW` markers are removed.

**Room interaction model.** The Room owns `focusedId` and the Focus_Mode transform. Opening a station (click/Enter) sets `focusedId` and drives the scene transform to zoom that tile to fill the viewport (spring, or instant under reduced motion). Returning to Home (blank-area click, Escape, or Back_To_Room_Control) resets `focusedId = null` and the transform to identity. There is no pan controller, no `usePan`, no mini-map, and no arrow-key panning.

### Station components

- **CpuStation** (1.8, 16.2): the boxless center tile shows the "punchline" wordmark + "CPU" label (no direction hints). Focusing it keeps the CPU illustration + label visible and attaches a "what's in memory" readout — the current message as characters (the most recent composed/decoded message held in Room state) — in place, plus the "How it really worked" note. The CPU console-lights group animates when data moves (motion on); static under reduced motion.
- **KeypunchStation** (5): renders the existing `Compose` flow inside the station. On "finished" it calls `store.addDeck(message)` ('created', 5.4, 5.5). `Compose` gains an `onDeckFinished(message)` callback; its build/encode/animation logic is unchanged.
- **CardReaderStation** (6): new decode UI (below).
- **CardOutputStation** (6, 16.2): the reader's punch side where newly created decks come out; shows the most recent new deck sliding to the Card stack. Mostly presentational; reads the store's top deck.
- **CardStackStation** (7): renders `SavedDeck`s as an overlapping, flippable stack using the existing `Card` renderer (7.7). Both origins appear in one stack (7.1); each deck shows an origin badge (distinct icon + text, not colour alone, 13.4) driven by `deck.origin` (7.8). Controls: flip/select, delete (7.4), send (Web Share → PNG fallback, 7.5, 7.6).
- **TapeDriveStation** (8): an inline-SVG cabinet with two reels and a vacuum-column tape; watches `store.lastSavedAt`/`store.lastLoadedAt`; a change spins the reels/moves the vacuum loop when reduced motion is off, no-op visual when on (8.2–8.4).
- **TapeStorageStation** (11): the rack of saved reels — one per saved deck — the visual home of the persisted decks; selecting a reel loads it back. Reads the store.
- **PrinterStation** (9): shows the most recent decoded message on a paper strip, line-by-line (motion on) or all at once (reduced motion) (9.2, 9.3). The decoded message comes from Room state.
- **SorterStation** (10): segmented control for `newest | oldest | az | length`; selecting a key calls `store.sortDecks(key)`; cards animate into pockets when motion is allowed, no animation under reduced motion (10.5–10.7).

#### CardReaderStation decode flow

```ts
type DecodeState =
  | { kind: 'idle' }
  | { kind: 'decoding' }                                   // reels spin (6.5/6.6)
  | { kind: 'revealing'; message: string; warnings: DecodeWarning[] } // col-by-col (6.7/6.8)
  | { kind: 'done'; message: string; warnings: DecodeWarning[] }
  | { kind: 'error'; message: string };                    // unreadable image (6.9)
```

- File input (6.2) and a drag-and-drop target (6.3) both feed one file to `decodeImageFile(blob)` from `decodeImage.ts` (6.4). No change to that library.
- While decoding, show the reader illustration with spinning reels (motion on) or static (motion off) (6.5, 6.6).
- On success, run a column-by-column typing reveal when motion is on; show it in full when motion is off (6.7, 6.8). Component-level animation; `src/lib` untouched.
- **Warnings (6.9–6.11):** `decodeImageFile` throws for an unreadable image (→ error state, 6.9) and returns `warnings: DecodeWarning[]`. The station maps warning `type` to banners: `missing-card` → "this deck is missing card(s)" (6.10); `unreadable-col`/`out-of-order` → "card N looks corrupt or out of order" (6.11).
- On success, render `Then_Vs_Now_View` from `thenVsNow(message)` (6.12). The decoded message is lifted to Room state for the PrinterStation and CpuStation (9.1, 1.8).
- **Save to stack (6.13–6.15):** in `done`, a "Save to stack" control calls `store.addReceivedDeck(message)` (prepends + persists 'received', 6.14, 6.15); offered only after a successful decode and guarded against duplicate saves.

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

- **Store the source message, not the cards.** `buildDeck(message)` deterministically reproduces the exact cards, so persisting `message` + `id` + `created` is sufficient and keeps the encoding/image format the single source of truth in `deck.ts`. Rebuilding on load (`hydrate`) guarantees stored decks match current encoding rules (11.1).
- **Version tag** lets future formats migrate safely; unknown versions are treated as corrupt and reset (11.4).
- **Ordering is positional.** Array order is stack order (top = index 0); sorting rewrites the array and persists it (10.7, 11.3).
- **Deck origin is a stored, persisted field** (11.1, 11.6). Adding `origin` is a backward-compatible extension: `deserializeDecks` defaults a missing `origin` to `'created'` rather than treating the record as corrupt. `origin` affects only the stack's display badge, never ordering or persistence (10.8, 11.6).

### Sort key semantics (Requirement 10)

| Key | Order | Comparator |
|---|---|---|
| `newest` | most → least recent | `b.created - a.created` |
| `oldest` | least → most recent | `a.created - b.created` |
| `az` | alphabetical by message | `a.message.localeCompare(b.message)` |
| `length` | by character count | `a.message.length - b.message.length` |

All comparators are stable (ties keep prior relative order) so sorting is a deterministic permutation.

### Layout data model (summary)

- **Room world:** `ROOM_W = 1840`, `ROOM_H = 1160` world px; natural top-left origin (no translation).
- **Nine tiles:** world rects as tabulated in Architecture; `pos = tile center`.
- **Extent (tile AABB):** `{ minX: 92, maxX: 1692.8, minY: 34.8, maxY: 1125.2 }`; the Home_Scene viewBox pads this by `SCENE_PAD`.
- **`FLOW_ARROWS`:** nine entries as tabulated, each referencing two station ids.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The new **pure logic** amenable to property-based testing is `savedDecks.ts`: `serialize`/`deserialize` is a round-trip, sorting has invariants (permutation + ordering + stability), rebuilding via `buildDeck` is deterministic, and store mutations (`addDeck`/`deleteDeck`, as pure reducers) have count/membership invariants. The static layout invariants (no overlaps, tiles within the Room box, extent) and the arrow graph (every entry references two existing station ids) are deterministic facts over fixed data, best covered by example tests rather than generated properties. The UI (Home_Scene fit/scale, SVG illustrations, boxless tiles, focus zoom, static arrows, reveal animations) is tested with example/snapshot tests, and the on-screen layout invariants (machines/labels never overlap, everything visible, arrow endpoints adjacent to their tiles) are verified by the separate Playwright E2E_Layout_Check (Requirement 17) since they need real rendered geometry. The existing encode/decode and image round-trip properties are **not re-specified or modified** here; they keep passing (14.6).

### Property 1: Saved-decks serialization round-trip preserves origin

*For any* list of valid `SavedDeckRecord`s (each carrying an arbitrary `origin` of `'created'` or `'received'`), `deserializeDecks(serializeDecks(records))` returns a list equal to the original records, including each record's `origin`.

**Validates: Requirements 11.1, 11.3, 11.6**

### Property 2: Deserialize never throws and rejects corrupt data

*For any* string input (including malformed JSON, wrong shape, or an unknown version tag), `deserializeDecks` returns a `SavedDeckRecord[]` without throwing, yielding `[]` when the input is not a valid current-version envelope.

**Validates: Requirements 11.4**

### Property 3: Missing origin loads as 'created'

*For any* otherwise-valid persisted envelope whose records omit the `origin` field, `deserializeDecks` returns those records unchanged except that each gains `origin === 'created'`; records that already specify an `origin` keep it. The envelope is not treated as corrupt.

**Validates: Requirements 11.1, 11.6**

### Property 4: Hydration reproduces deck cards deterministically

*For any* `SavedDeckRecord`, the `cards` produced by `hydrate` equal `buildDeck(record.message)`, and hydrating the same record twice produces identical cards.

**Validates: Requirements 11.1, 14.1**

### Property 5: Sort is a correctly ordered, stable permutation

*For any* list of `SavedDeck`s (with arbitrary mixed `origin` values) and any sort key, `sortDecks` returns a list that (a) is a permutation of the input (same multiset of ids, same mix of origins), (b) is ordered non-decreasingly by that key's comparator, and (c) preserves input order among equal keys (stability).

**Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.8**

### Property 6: Adding a deck grows the store and places it on top

*For any* store state, any valid message, and any `origin`, `addDeck(message, origin)` yields a store whose deck count is one greater and whose top (index 0) deck has that message and that `origin`. Adding a received deck prepends exactly as adding a created deck does.

**Validates: Requirements 5.4, 5.5, 6.14, 6.15, 7.2, 11.6**

### Property 7: Delete removes exactly the chosen deck

*For any* store state and any id present in it, `deleteDeck(id)` yields a store that no longer contains that id and is otherwise unchanged (same remaining ids in the same relative order).

**Validates: Requirements 7.4, 11.3**

## Error Handling

| Condition | Handling | Requirement |
|---|---|---|
| Corrupt / unparseable localStorage, or unknown `version` | `deserializeDecks` catches and returns `[]`; the Room starts empty and continues. No throw reaches the UI. | 11.4 |
| `localStorage` write fails (quota, private mode) | `save` wrapped in try/catch; in-memory state kept, non-blocking notice, no exception, no console error. | 11.5, 13.7 |
| `localStorage` unavailable entirely | Store falls back to in-memory only; all operations still work for the session. | 11.5 |
| Uploaded image not a Punchline deck | `decodeImageFile` throws; station enters `error` state and shows "couldn't read this image." | 6.9 |
| Decoded deck missing cards | `missing-card` warning → "incomplete deck" banner, still displays what decoded. | 6.10 |
| Corrupt / out-of-order card | `unreadable-col` / `out-of-order` warnings → per-card "card N looks corrupt" banner. | 6.11 |
| `navigator.share` unsupported or rejected | Fall back to PNG download (existing Compose pattern). | 7.6 |
| A `FLOW_ARROWS` endpoint id not in `STATIONS` | Prevented at authoring time; an example test asserts every arrow's `from`/`to` is a real station id so the overlay never dereferences a missing tile. | 15.11 |

The store must not emit uncaught exceptions or console errors during normal operation (Requirement 13.7).

## Card rendering bug fixes (Requirement 12)

Both fixes are **DOM-only** and confined to display; they do not touch `geometry.ts`, `render.ts`, encoding, or the image format, so the image round-trip tests are unaffected (14.4, 14.5, 14.6).

### Bug 1 — printed text overlaps Row 12 holes (12.1, 12.2)

In `Card.tsx` the printed characters are positioned at `top: (rowY(12) - 30) * scale`. `rowY(12)` is 50 px, so text sits around y≈20 px while the Row-12 hole spans ~37.5–62.5 px — the glyphs collide with the top row of holes.

**Fix:** move the printed text into the **Top_Margin above Row 12**, positioned so the character baseline sits above the top edge of the Row-12 hole rectangle (e.g. a y derived from `rowY(12) - HOLE_H/2 - <text height>`), keeping the existing per-column `left: colX(col)`. Hole positions and the canvas renderer are unchanged.

**Constraint:** the canvas `drawCard` in `render.ts` (validated by image round-trip tests) is **not changed**; only the DOM `Card` component's printed-text offset moves.

### Bug 2 — bottom rows hidden behind navigation (12.3)

With the tab bar removed and cards shown inside station panels, ensure the full card (through Row 9) is always visible:

- Station panels that contain a card are scrollable with bottom padding including `env(safe-area-inset-bottom)`.
- The card wrapper reserves `CARD_HEIGHT * scale` plus the top-margin text; no fixed overlay covers the panel's content region.

## Visual language & theme override (Requirement 4)

### Always-light theme

- The Room root element carries `.room-scope`, which redeclares the light token values for all `--color-*` variables so they win over the inherited dark-mode `:root` values (4.1, 4.2).
- Set `color-scheme: light` on that scope so form controls and scrollbars render light.

### Surfaces and motion

- Background: white with a subtle **dot-grid** pattern (4.3).
- **Boxless tiles (Requirements 1.9, 1.13, 1.14, 1.16, 1.17, 4.4, 4.6, 13.4).** Each station — including the CPU tile — renders **with no visible box**: no border, background, shadow, or rounded surface, in either state. The `Machine_Illustration` sits **directly on the dot-grid** and the **station name is plain text below it** (1.14). Tiles are sized/positioned from each `StationDef.tile` rect (within the Home_Scene's `<foreignObject>`) with **`box-sizing: border-box`** and **`overflow: hidden`**, so the size comes strictly from its rect and content is clipped (Requirement 1.13 — fixes the overflow bug). The tile rect is the **invisible hit area at full rect size** (1.15). The illustration **fills most of the tile area** (1.13, 4.5). A **`Focus_Ring` shows only under `:focus-visible`** and never on `:hover`/mouse `:focus` (1.16, 1.17). These are CSS concerns in `Room.tsx`/`StationFrame.tsx`/`app.css`; no layout math/animation in `src/lib`.
- **Data-flow arrows:** thin, light-grey straight/single-elbow connectors with attached arrowheads (`marker` + `markerUnits="userSpaceOnUse"`, `refX`/`refY` at the head tip, `orient="auto"`) and endpoints offset a small outward gap outside each connected tile's facing edge; **always visible** in the Home_View (15.12–15.17). Geometry is a component concern.
- Motion: Framer Motion springs for the Focus_Mode zoom and station entrance; all animation respects `prefers-reduced-motion` (13.6, 2.7). No animation logic in `src/lib`.

## Machine illustrations (Requirement 16)

Each station has a **hand-authored inline-SVG React component** under `src/components/illustrations/`. The `illustrations/index.ts` map is a nine-entry `Record<StationId, ComponentType>`:

| `StationId` | Component | Reference | Animatable group(s) (own SVG `<g>`, stable `data-anim`) |
|---|---|---|---|
| `cpu` | `CpuSvg` | console cabinet with a panel of indicator lights | **console lights** (`data-anim="cpu-lights"`) |
| `reader` | `CardReaderSvg` | reader body with input hopper, reading station, stacker | reading-window scan (optional) |
| `cardOutput` | `CardOutputSvg` | punch side / output tray with a fresh card | output top-card (`data-anim="output-card"`) |
| `printer` | `PrinterSvg` | line printer with fan-fold paper | **printer paper** (`data-anim="printer-paper"`) |
| `tape` | `TapeDriveSvg` | dark head unit, two reels (one dark, one tan) over a cream cabinet with a blue vacuum-column stripe | **reels** (`data-anim="tape-reels"`) + **vacuum-column tape** (`data-anim="tape-vacuum"`) |
| `tapeStorage` | `TapeStorageSvg` | wall rack of reels | **rack reels** (`data-anim="rack-reels"`) |
| `keypunch` | `KeypunchSvg` | keypunch desk with keyboard and a card on the track | **card** (`data-anim="keypunch-card"`) |
| `sorter` | `SorterSvg` | sorter with a feed hopper and a row of pockets | **pockets** (`data-anim="sorter-pockets"`) |
| `stack` | `CardStackSvg` | a stack of punch cards | **top-card** (`data-anim="stack-top-card"`) |

Rules for every component (Requirements 16.1, 16.3–16.8):

- Flat shapes only — rounded rectangles and circles, soft corners, thin outlines where needed; **no gradients, no fine detail**.
- **`Machine_Palette` only**: cool grey `#CAD1D8`, cream `#F8F7F2`, charcoal `#545454`, near-black `#1B1A18`, tan `#E4CFB4`, mid grey `#B4B4B4`, signature blue `#1D49A7`; **punch cards in tan/cream**. Palette values live as CSS variables in `illustration.css` and/or SVG `fill` constants (one source).
- **No trademarks, brand names, model numbers, or logos** in the illustration or station name (16.5).
- `viewBox` sized to roughly the tile aspect, `preserveAspectRatio` chosen so the illustration **fills most of its tile** (1.13, 16.6).
- Each illustration is decorative (`aria-hidden`); the accessible name comes from the surrounding `StationFrame` (13.1, 13.2).
- Animatable parts live in their **own SVG groups** with stable `data-anim`/class hooks (17.8 → 16.8) so station components and CSS/Framer Motion can drive the reels, paper, lights, card, pockets, rack reels, and top card without restructuring the SVG. The animations live in the station components, not the SVG files (which stay static markup).

## Accessibility (Requirement 13)

- All interactive controls have text labels / `aria-label` (13.1); the `Card` provides `aria-label` alt text (13.2).
- Stations and their controls are keyboard operable via native Tab order and Enter-to-open (13.3, 3.x).
- The light theme meets contrast on text and controls (13.4); token values are the audited light tokens.
- The existing `HoleTooltip` tap-to-learn remains wired in the stations that show cards (13.5).
- Reduced motion disables the Focus_Mode zoom animation: view changes apply instantly (13.6, 2.7).
- No console errors in normal operation (13.7).

## Testing Strategy

Testing is split across **two independent runners** that never share a process:

- **Unit + property tests (Vitest + fast-check)** under `tests/` mirroring `src/lib`. These cover the pure logic (encoding/deck/geometry/render/decode kept intact, plus the new `savedDecks.ts` and `stations.ts`) and component example/snapshot tests. Property tests run ≥100 generated cases.
- **End-to-end layout tests (Playwright `@playwright/test`)** under `tests/e2e/`, run against the live dev server. These assert real on-screen geometry (non-overlap, visibility, arrow-endpoint adjacency) that a jsdom unit test cannot measure. **They are kept separate from Vitest** — Vitest excludes `tests/e2e/**` and Playwright's config only picks up `tests/e2e/**` (Requirement 17).

### Deleted tests

`tests/pan.test.ts` and `tests/MiniMap.test.tsx` are **deleted** along with their modules. No pan/mini-map property or example tests remain. The former pan Properties (clamp bounds, clamp idempotence, snapTarget landing, fitScale fit) and the `frameScale`/snap example tests are removed, since `pan.ts` no longer exists.

### Preserve existing tests (Requirement 14.6)

The existing suite under `tests/` (`hollerith`, `deck`, `geometry`, `render`, `decodeImage`, `imageRoundTrip`, `thenVsNowContent`, `explainCol`, `setup`) must pass **unmodified**. The bug fixes and new code are additive; because Bug 1 only changes the DOM `Card` offset and leaves `render.ts` untouched, `imageRoundTrip.test.ts` and `render.test.ts` continue to hold.

### New property-based tests (fast-check, ≥100 runs)

Located under `tests/` mirroring `src/lib`: `savedDecks.test.ts`. Each property test is tagged with a comment referencing its design property, e.g. `// Feature: punchline-room, Property 1: Saved-decks serialization round-trip`. Each runs ≥100 generated cases.

| Property | Test file | Generators |
|---|---|---|
| 1 Serialization round-trip (incl. origin) | `savedDecks.test.ts` | arrays of records with arbitrary message/created/id and arbitrary origin |
| 2 Deserialize never throws / rejects corrupt | `savedDecks.test.ts` | arbitrary strings, malformed JSON, wrong shapes, bad version |
| 3 Missing origin defaults to 'created' | `savedDecks.test.ts` | valid envelopes with the `origin` field omitted from some/all records |
| 4 Hydration determinism vs buildDeck | `savedDecks.test.ts` | arbitrary sanitised messages ≤720 chars |
| 5 Sort permutation + order + stability | `savedDecks.test.ts` | arbitrary deck lists with mixed origins, all four sort keys |
| 6 addDeck grows + top (any origin) | `savedDecks.test.ts` (pure reducer form) | arbitrary start state + message + arbitrary origin |
| 7 deleteDeck removes exactly one | `savedDecks.test.ts` (pure reducer form) | arbitrary state + present id |

Store mutations (`addDeck`/`deleteDeck`) are implemented as **pure reducer functions** in `savedDecks.ts` so Properties 6–7 can be tested without React.

### Unit / example tests

- `savedDecks.ts`: empty store, single deck, 720-char boundary, a legacy record missing `origin` (loads as `'created'`), and each corrupt-input shape.
- `stations.ts` (`tests/stations.test.ts`):
  - **(a) No two tile rects overlap**: for every pair of the nine tiles, assert the axis-aligned overlap test is false.
  - **(b) Every tile is within the Room box**: each authored `rect` satisfies `fx ≥ 0`, `fy ≥ 0`, `fx+fw ≤ 1`, `fy+fh ≤ 1`, so every tile lies within `[0..ROOM_W] × [0..ROOM_H]`.
  - **(c) Derived rects match the spec**: each station's world `tile` equals the tabulated `{x,y,w,h}` (within rounding) and `pos` equals the tile center; `layoutExtent(STATIONS)` equals `{ minX: 92, maxX: 1692.8, minY: 34.8, maxY: 1125.2 }`.
  - **(d) Arrow graph references real stations**: every `FLOW_ARROWS` entry's `from`/`to` is the id of a station in `STATIONS` (Requirement 15.11), the graph has the nine expected edges with the right `bidirectional`/`dotted` flags, and `arrowsForStation(id)` returns exactly the arrows touching `id`.

### UI tests (example / integration — PBT not applicable)

Home_Scene scaling, SVG rendering, focus zoom, reveal animations, and arrow drawing are UI behavior where behavior does not vary meaningfully with generated inputs, so they use example-based tests:

- Room renders the single Home_Scene `<svg>` with `viewBox = layoutExtent + SCENE_PAD` and `preserveAspectRatio="xMidYMid meet"`, containing **all nine stations** as **boxless** `<foreignObject>` tiles sized strictly from their rects (`box-sizing: border-box`, `overflow: hidden`, no border/background/shadow/radius) on the dot-grid (1.1–1.14); the Home_View does not pan or zoom (1.6); the CPU tile shows the "punchline" wordmark + "CPU" label and **no directional arrow hint labels** render anywhere (1.8); the `Focus_Ring` appears only under `:focus-visible` and not on hover/mouse-click (1.16, 1.17).
- Station open zooms to Focus_Mode and the focused station **keeps its `Machine_Illustration` + name label visible** — not swapped to a text-only/full-screen fixed panel, and the label has no scrollbar (2.1, 2.10, 2.11, 2.12, 2.13). Returning to Home works via a blank-area click (2.3), via Escape (2.4), and via the hidden `Back_To_Room_Control`, which stays reachable while focused (2.5, 2.6, 2.13). Reduced-motion path applies the transform without transition (2.7).
- Keyboard: Tab moves focus across the nine station buttons in DOM order (3.1); Enter on the focused button opens it (3.2).
- **FlowArrows**: every arrow is rendered **statically and visible at all times** (15.17); each connector carries `data-arrow="{from}->{to}"`, is a thin light-grey straight/single-elbow arrow with the right head count (bidirectional → `marker-start` + `marker-end`, one-way → `marker-end` only at the destination) and dash style (dotted), uses `markerUnits="userSpaceOnUse"` with the head tip at the marker `refX`/`refY` so the head attaches with no gap, and its endpoints sit the small outward gap outside each connected tile's facing edge (15.1–15.16).
- **Machine illustrations**: each station renders its hand-authored SVG with the expected animatable group(s) present by `data-anim` hook (CPU lights, printer paper, tape reels + vacuum tape, rack reels, keypunch card, sorter pockets, stack top card) and uses only `Machine_Palette` fills (spot-checked), with no brand/model text (16.1–16.8).
- CardReaderStation: mocked `decodeImageFile` success shows the message, then-vs-now panel, and feeds the printer/CPU; thrown error shows the unreadable banner; warnings show the right banner (6.9–6.12); "Save to stack" appears only in `done` and calls `store.addReceivedDeck(message)` once (6.13–6.15).
- CardStackStation send: `navigator.canShare` true → `share` with a file; false → download (7.5, 7.6). Origin indicator: a mixed stack renders both with the matching badge (distinct icon + text) (7.1, 7.8).

### End-to-end layout checks (Playwright — Requirement 17)

PBT does not apply here: this is a browser-rendered layout verified by measuring real geometry. The check is an automated Playwright E2E test, kept **separate from the Vitest suite** and run against the live dev server.

**Dev dependency and config.** Add **`@playwright/test`** as a dev dependency and a **`playwright.config.ts`** at the repo root that:

- sets `testDir: 'tests/e2e'` so only E2E specs are collected (Vitest excludes `tests/e2e/**`);
- starts the app through `webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: !process.env.CI }`;
- sets `use: { baseURL: 'http://localhost:5173' }`;
- runs against at least desktop (1440×900) and MAY add a mobile project (390×844).

Add an npm script `"test:e2e": "playwright test"`. `npm run dev` (and `playwright test`) are long-running / interactive and must be started by the user in their own terminal, not launched by the agent.

**E2E spec: `tests/e2e/room-layout.spec.ts`.** The spec loads the app at `baseURL`, waits for the Room to settle, then measures real bounding boxes via `page.locator(...).boundingBox()`:

1. **At the Home_View** (17.2) and **at each focused station** (17.3; open each station via its tile, assert, then return to Home via the `Back_To_Room_Control` or Escape):
   - **(a) No overlap** (17.5): collect the boxes of every visible `[data-role="machine"]` illustration and every visible `[data-testid^="station-label-"]` label; assert pairwise axis-aligned box intersection is empty for every machine↔machine and machine↔label pair (a `rectsIntersect(a, b)` helper).
   - **(b) Visible, non-zero** (17.4, 17.6): assert every machine and every label has a `boundingBox()` with `width > 0` and `height > 0` (not `null`).
   - **(c) Arrow-endpoint adjacency** (17.7): for each arrow at the Home_View, read its path/group box via `[data-arrow="{from}->{to}"]` and the two connected tiles' boxes via `[data-station="{from}"]` / `[data-station="{to}"]`; assert each arrow endpoint lies **within 20 px outside** the connected tile rect (adjacent to, not far from, both connected tiles).

**Required component test hooks (stable selectors).** The implementation MUST expose these:

| Hook | On | Purpose |
|---|---|---|
| `data-station="{id}"` (and `data-testid="station-{id}"`) | each station's focusable tile element (full tile-rect size) | locate a station tile / its hit area; open it; read its rect |
| `data-role="machine"` | each `Machine_Illustration` root SVG | collect machine boxes for non-overlap + visibility |
| `data-testid="station-label-{id}"` | each station name label element | collect label boxes; assert no scrollbar |
| `data-arrow="{from}->{to}"` | each `FlowArrows` connector `path` (or wrapping `<g>`) | locate an arrow and read its endpoint box |
| `data-testid="back-to-room"` | the visually hidden `Back_To_Room_Control` | drive return-to-Home between focused-station assertions |

`{id}` is the `StationId` string; `{from}`/`{to}` are the arrow's `StationId`s. These hooks are additive and do not change layout. This E2E check is part of the **standard UI-verification checks** required by the tech.md steering rule and MUST run (and pass) before a UI or layout task is marked done (Requirement 17.8).

### Manual / non-automated checks

- Reduced-motion behavior across focus zoom/reveal (visual).
- Contrast audit of the forced-light theme (13.4).
- No console errors during a full compose→save→decode→print session (13.7).
- **UI verification after layout change (steering):** open `http://localhost:5173` with the Playwright browser, screenshot at desktop (1440×900) and mobile (390×844), and check for overlapping tiles, cut-off content, and console errors; and run the `tests/e2e/room-layout.spec.ts` E2E_Layout_Check before marking layout work done (17.8).

## Implementation update: single-SVG room with a viewBox camera

This replaces the earlier foreignObject tiles and the transform-based zoom, which caused clipped labels, square "ghost" shadow boxes, floating arrows and off-center focus.

- **One SVG scene.** `Room.tsx` renders every machine illustration (as a nested `<svg>` placed at its fitted rect), every label and the CPU wordmark (as SVG `<text>`), and every arrow inside one `<svg class="room__scene">`. Illustrations use `overflow: visible` so their drop shadows are never clipped into squares.
- **Drawn layout (`src/lib/sceneLayout.ts`).** For each station: `artBox` (tile minus padding, label band and, for the CPU, the wordmark band), `drawn` (the illustration's aspect-fitted viewport), `content` (the part of `drawn` that actually contains drawing, from `ART_CONTENT`), label/wordmark anchors, and `occupied` (content + label + wordmark).
- **Arrows** attach to each station's `occupied` rect with a fixed `ARROW_GAP`. A connector is one straight line when the two machines share enough span on the cross axis, otherwise a three-segment route that leaves and arrives perpendicular to each machine. Arrowheads are SVG markers whose tip sits exactly on the path end.
- **Camera = the scene's `viewBox`.** `frameRegion(region, vw, vh, avail)` returns a viewBox at the screen's aspect ratio that fits `region` inside the available screen area, centered. Home frames `HOME_REGION` (zoomed in on the CPU, with outer machines partly in frame). Focus frames `focusRegion(id)` inside the space left of the info panel (desktop) or above the bottom sheet (mobile, < 768px). Framer Motion animates the viewBox (instant under reduced motion).
- **Info panel outside the SVG.** Focus mode shows an HTML panel (right side on desktop, bottom sheet on mobile) with the station name, the "how it really worked" note and the station controls (Keypunch → Compose, Card stack → stack browser). Controls never squash or clip the machine art.
- **Interaction.** Click / Enter / Space on a machine focuses it; clicking another machine moves straight to it; clicking blank scene space, Escape, or the visually hidden "Back to room" button returns home. No panning, dragging, snapping or mini-map.
- **Tests.** `tests/sceneLayout.test.ts` (property-based): machines stay inside tiles and never overlap, every arrow starts/ends within `ARROW_GAP` of its machines, `fitAspect` and `frameRegion` always contain their region at the right aspect. `tests/e2e/room-layout.spec.ts` checks real on-screen boxes at home and for every focused station on desktop and mobile.

## Implementation update: station focus content (Requirements 18, 19)

- **Content module.** `src/content/stations.ts` holds `STATION_CONTENT: Record<StationId, StationContent>` — for each station: `role`, `callouts` (label + text + `point` in the illustration's own viewBox units + `side`), `howItWorked`, `funFact`, `learnMore` (CHM link), and `interaction`. All wording is copied verbatim from `docs/station-content.md`; the callout `point`/`side` come from that doc's "Callout anchors" table. No facts are added in code.
- **Callout geometry (`sceneLayout.ts`, pure).** `anchorToWorld(layout, px, py)` converts an anchor in the illustration's viewBox units to world px via the station's `drawn` rect. `layoutCallouts(layout, specs, avoid?)` places each label box on its authored `side`, then nudges it outward until it clears the machine's `drawn` rect, every already-placed box, and the optional `avoid` rect — returning `{ anchor, elbow, box }` per callout. The Room draws a thin grey leader line `anchor → elbow`, a small dot on the part, and a light label box, inside the scene `<svg>` so callouts move with the camera. Fade-in on focus; shown at once (no fade) under reduced motion. Each callout group carries `role="note"` + `aria-label="{label}: {text}"` and a `<title>` so screen readers read label + explanation.
- **Info panel.** The focused panel shows the station's `howItWorked`, `funFact`, and a "Learn more at the Computer History Museum" link (`target="_blank"`), above the station's controls (its main interaction).
- **Core-flow state (`RoomStateProvider`).** A session-only React context holds the transient "what is on which machine now" state: `decodedMessage` (reader → printer/CPU), `loadedDeck` (on the tape drive), `tape` (wound 7-track strip), and `reels` (filed on the rack), plus `loadDeck`/`windToTape`/`storeReel`/`loadReel`. Persistence stays in `DeckStoreProvider`; `charToStripe`/`messageToTape` are a display-only 7-track representation (6 data + 1 parity), never used for decoding.
- **Core-flow stations.** `CardReaderStation` (upload / drag-drop / insert top saved deck → `decodeImageFile`, column-by-column reveal, warning banners, Then vs Now, save as 'received'); `TapeDriveStation` ("Wind to tape": burst-spinning reels, moving vacuum loop, 7-track strip); `TapeStorageStation` (drag reel to rack or "Store"; tap a stored reel to load it back onto the drive). Every drag has a button alternative; reduced motion shows end states.
- **Tests.** `tests/sceneLayout.test.ts` adds callout placement checks (anchor conversion, boxes clear the machine and each other). `tests/e2e/room-layout.spec.ts` adds a focus-mode check that callout boxes do not overlap the machine or each other.

## Implementation update: Step C, machine actions and the data flow

- **Shared room state (`RoomStateProvider`)** now also owns `focusedId` (so a station can send the user to another machine), `memory` (what the CPU holds), `activity` + `pulse(station, kind, ms)` (which machines are animating), and a short activity `log`. Reels are persisted in localStorage (`punchline.reels.v1`). Physical rules: storing a reel takes it off the drive; loading a reel takes it off the rack and mounts it on the drive; reels can be deleted.
- **Data flow.** Keypunch → Card stack (the keypunch worked on its own). Card stack → Card reader → CPU memory (and mounted for the tape drive). CPU memory → Tape drive (wind, ~4 s, with progress and a "wound to tape" confirmation) → Tape storage (store / load back / delete). CPU memory → Printer (prints whole lines on fan-fold paper). CPU memory or tape → Card output ("Punch to cards", new deck goes on the stack marked "From tape"). Sorter sorts the stack (pass into 13 pockets by column 1, then gather in the chosen order). CPU shows memory contents and the activity log.
- **Machine animations in the room** are CSS (`src/styles/room-anim.css`) keyed on `data-activity` on each station's `<g>` and the illustrations' `data-anim` hooks: tape reels spin in bursts, vacuum loop bobs, rack reels pop in/out, printer paper feeds, sorter cards fly into pockets, keypunch card steps and keys flash, card output cards slide out, reader cards feed and the scan line sweeps, the stack's top card lands, and the CPU lights blink while any machine is busy. All off under reduced motion.
- **Pure helpers (`src/lib/machines.ts`)**: `pocketForChar` (which of the 13 pockets a column goes to), `printLines` (printer line wrapping), `tapeInches` (tape length at 556 characters per inch). Property-tested in `tests/machines.test.ts`; reel rules in `tests/RoomStateProvider.test.tsx`.
- **Card sizing in panels** uses `useFitCardScale` (fits the panel width, not the window), fixing cards overflowing in the Keypunch and Card stack panels; the stack's "behind" plates are card-sized and sit under the top card.
- **Intro**: the reel now rolls along a thin black tape line on the "floor" under the title.

## Implementation update: card stack as the hub (Dec 1)

- The Card stack sits between the Keypunch and the Sorter, with Card output directly above it.
- Arrows: keypunch → stack, cpu → card output → stack, stack ⇄ sorter (sort, then gather the pockets back into a deck), stack ⇢ reader (dotted: carried by hand), cpu ⇄ reader, cpu → printer, cpu ⇄ tape ⇄ tape storage.
- Machine names are hidden until a machine is opened; hovering shows the name in light grey.
- Focus framing never zooms in past 560 × 440 world px, so small machines and their labels aren't blown up.
- Callout labels avoid every machine and arrow, preferring short, straight leaders.

## Implementation update: 3 × 3 grid (Dec 1, evening)

- Layout (left → right, top → bottom): Tape storage, Printer, Card reader / Tape drive, CPU, Card output / Keypunch, Card stack, Sorter.
- The start view frames the whole room and is always centred horizontally on the CPU, so the "punchline" title sits in the middle of the page.
- Three arrows use fixed route shapes (`FlowArrow.route`): cpu ⇄ reader goes right then up into the reader; card output → stack goes down then across into the stack's top; the dotted stack ⇢ reader runs under the bottom row and up the outside right edge.
