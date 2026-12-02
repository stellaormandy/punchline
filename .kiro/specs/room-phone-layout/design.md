# Design Document

## Overview

Room Phone Layout adds a second authored arrangement of the nine Punchline room machines, used only on portrait phones (viewport width `< 768` CSS px). On a phone the room renders a tall two-column grid with the Keypunch centered in a bottom row, so the machines fill the screen instead of showing the wide desktop room shrunk into a small horizontal strip. On any wider viewport the room renders exactly as it does today.

The feature is layout-only. It reuses every machine illustration, every station control, the focus/zoom camera, the callout system, the guided tour, the intro splash, and all encoding/deck/render/decode logic unchanged. The design:

1. Adds a new authored layout `STATIONS_MOBILE` in `src/lib/stations.ts` containing the same nine `StationId`s as `STATIONS`.
2. Derives a `SCENE_MOBILE` from it through the existing `layoutStation` pipeline, and refactors the scene-dependent helpers in `src/lib/sceneLayout.ts` (`HOME_REGION`, the `layoutCallouts` default avoid list, `arrowRects`) so they can operate on a caller-supplied scene instead of always the desktop `SCENE`.
3. Adds one new arrow route shape (`columnGap`) so the `keypunch → stack` connector runs up the vertical gap between the two columns.
4. Threads the active scene through `Room.tsx` (which already computes `isMobile`), `FlowArrows`, the callout layer, the tour hints, the focus framing, and `IntroSplash.tsx`.

The desktop layout — its station rects, its arrow routing, its labels, and its on-screen positions — is untouched. Every scene-dependent helper keeps the desktop `SCENE` as its default argument so existing desktop call sites and tests behave identically.

### Key research findings (from the existing code)

- **World space is fixed.** `ROOM_W = 1840`, `ROOM_H = 1160`. A `StationRect` is authored as fractions `fx, fy, fw, fh` of this box; `rectToTile` multiplies them up. The desktop layout spans roughly `x ∈ [92, 1693]`, `y ∈ [35, 1125]` — a wide, landscape bounding box.
- **The camera never letterboxes.** `frameRegion(region, vw, vh, avail)` builds a viewBox with the *screen's* aspect ratio that contains `region` inside the visible area. On a 390×844 phone, `frameRegion(HOME_REGION_desktop, ...)` must fit the wide desktop region into a tall screen, so it pads huge margins top and bottom — that is exactly the "small wide room in empty space" problem. A portrait `HOME_REGION` (tall bounding box) fixes it because its aspect ratio is close to the phone's.
- **`SCENE` is derived, pure, and already parameterizable in most helpers.** `layoutStation`, `sceneFor`, `arrowGeometry`, `focusRegion`, `focusRegionWithCallouts`, `layoutCallouts`, and `placeCalloutDetail` already accept a `scene` argument. Only three places hard-code the desktop scene: the module-level `HOME_REGION` constant, the default `avoid` list of `layoutCallouts`, and `arrowRects`'s default. These are the refactor targets for Requirement 4.
- **Arrow routes are per-connector data.** `FlowArrow.route` is an optional string on each `FLOW_ARROWS` entry, consumed by `routeFor` in `sceneLayout.ts`. A per-layout override is needed because `keypunch → stack` is a straight connector on desktop but needs the new `columnGap` route on phone. The desktop `FLOW_ARROWS` array must not change (Requirement 2.5), so the phone layout supplies route overrides rather than editing the shared graph.
- **`Room.tsx` already branches on `isMobile`** (`size.w < MOBILE_BREAKPOINT`, 768) for the info panel vs. bottom sheet and for camera framing. It passes `scene` (default `SCENE`) to `FlowArrows`, `layoutCallouts`, `sceneFor`, `arrowRects`, `nameRect`, and the tour hint math. Selecting the active scene is a single `useMemo` plus replacing the bare `SCENE`/`HOME_REGION` references inside the mobile branches.
- **`IntroSplash.tsx`** positions the "punchline" title from `SCENE.find(cpu).wordmarkPos` and frames with `frameRegion(HOME_REGION, vw, vh)`. On a phone it must use the phone scene's CPU wordmark position and the phone home region so the intro title lands exactly on the room title after the fade.

## Architecture

```mermaid
flowchart TD
  subgraph lib["src/lib (pure, no DOM)"]
    SD["stations.ts\nSTATIONS (desktop)\n+ STATIONS_MOBILE (new)\n+ FLOW_ARROWS_MOBILE route overrides (new)"]
    SL["sceneLayout.ts\nlayoutStation (unchanged)\nSCENE = map(STATIONS)\nSCENE_MOBILE = map(STATIONS_MOBILE) (new)\nhomeRegion(scene) (new) + HOME_REGION = homeRegion(SCENE)\narrowGeometry(scene, arrows) (unchanged)\n+ columnGap route (new)\narrowRects(scene) / layoutCallouts(... , avoid) (scene-parameterized)"]
  end

  subgraph ui["src/components (React)"]
    RM["Room.tsx\nisMobile -> activeScene = isMobile ? SCENE_MOBILE : SCENE\nactiveArrows, homeRegion(activeScene)"]
    FA["FlowArrows.tsx\nscene = activeScene"]
    IS["IntroSplash.tsx\nscene = isMobilePhone ? SCENE_MOBILE : SCENE"]
  end

  SD --> SL
  SL --> RM
  SL --> FA
  SL --> IS
  RM --> FA
```

### Layout selection flow

```mermaid
sequenceDiagram
  participant VP as Viewport resize
  participant RM as Room
  participant SL as sceneLayout
  VP->>RM: ResizeObserver -> size.w
  RM->>RM: isMobile = size.w < 768
  RM->>RM: activeScene = isMobile ? SCENE_MOBILE : SCENE
  RM->>SL: homeRegion(activeScene)
  RM->>SL: frameRegion(region, size.w, size.h)
  SL-->>RM: viewBox (screen aspect, no letterbox)
  RM->>RM: render scene, arrows, callouts, tour, focus from activeScene
```

### Design decisions and rationale

- **Second authored layout, shared pipeline.** Rather than transform the desktop rects programmatically, the phone layout is hand-authored (like the desktop one) and run through the same `layoutStation` → `SCENE` pipeline. Authoring keeps the arrangement legible and lets a human guarantee non-overlap and column alignment; reusing the pipeline means callouts, arrow attachment, labels, and the wordmark band all work with zero new geometry code.
- **Default-argument refactor, not a new module.** The three hard-coded desktop references become functions/parameters with the desktop scene as the default. This satisfies Requirement 4.4 (desktop output unchanged) by construction: every existing call site that passed nothing still gets the desktop scene.
- **Per-layout route overrides instead of a second FLOW_ARROWS.** The connector *graph* (pairs, direction, dotted) is identical on both layouts (Requirement 3.1). Only one route *shape* differs. A small `FLOW_ARROWS_MOBILE` that overrides `route` for the affected connectors keeps the shared graph as the single source of truth for connectivity and leaves the desktop `FLOW_ARROWS` literally unchanged.
- **Reuse `rightThenUp` and `aroundRight`.** Per the resolved questions: `cpu ↔ reader` keeps `rightThenUp` (CPU in left column row 2, reader in right column row 1 — out of CPU's right, up into reader's bottom), and `stack ⇢ reader` keeps `aroundRight`. `cardOutput → stack` becomes a plain straight vertical connector (both in the right column, adjacent rows) handled by the default `routeArrow` straight-line case, so it needs no route override.

## Components and Interfaces

### `src/lib/stations.ts`

**New constant `STATIONS_MOBILE`** — the same nine `StationDef`s, authored for a portrait box, built with the existing `rectToTile`/`tileCenter` mapping. Column and row order follow Requirements 1.2–1.4:

- Left column (top → bottom): `printer`, `cpu`, `tape`, `tapeStorage`
- Right column (top → bottom): `reader`, `cardOutput`, `stack`, `sorter`
- Bottom row (centered): `keypunch`

The `cpu` and `keypunch` tiles are horizontally centered in the Room so the wordmark sits centered on the page (Requirements 1.5, 1.6).

**New constant `FLOW_ARROWS_MOBILE`** — a route-override table (not a second graph). Shape:

```ts
/** Per-connector route overrides for the phone layout. Connectivity, direction
 *  and dotted styling stay as FLOW_ARROWS; only the drawn route shape changes. */
export const FLOW_ARROWS_MOBILE: readonly FlowArrow[] = FLOW_ARROWS.map((a) => {
  if (a.from === 'keypunch' && a.to === 'stack') return { ...a, route: 'columnGap' };
  if (a.from === 'cardOutput' && a.to === 'stack') return { ...a, route: undefined }; // straight vertical
  // cpu->reader keeps 'rightThenUp'; stack->reader keeps 'aroundRight'; all else default.
  return a;
});
```

**`FlowArrow.route` union gains `'columnGap'`:**

```ts
route?: 'aroundRight' | 'rightThenUp' | 'downThenAcross' | 'columnGap';
```

The desktop `STATIONS` and `FLOW_ARROWS` constants are not edited.

### `src/lib/sceneLayout.ts`

**`SCENE_MOBILE`** — derived exactly like `SCENE`:

```ts
export const SCENE_MOBILE: readonly StationLayout[] = STATIONS_MOBILE.map(layoutStation);
```

**`homeRegion(scene)`** — the current `HOME_REGION` IIFE becomes a function of a scene; `HOME_REGION` stays as the desktop value for back-compat:

```ts
export function homeRegion(scene: readonly StationLayout[] = SCENE): ViewBox { /* current IIFE body, using `scene` and arrowGeometry(scene) */ }
export const HOME_REGION: ViewBox = homeRegion(SCENE);         // unchanged value
export const HOME_REGION_MOBILE: ViewBox = homeRegion(SCENE_MOBILE);
```

The body uses `arrowGeometry(scene)` (already scene-parameterized) instead of the bare `arrowGeometry()`, and finds the CPU within `scene`.

**`arrowRects(scene = SCENE, pad)`** — already takes `scene`; only its internal `arrowGeometry(scene)` call is already correct. No signature change needed; it is listed here because `layoutCallouts`'s default `avoid` list calls `arrowRects()` and `SCENE.*`, which must be made scene-aware (below).

**`layoutCallouts(layout, specs, avoid?)`** — the default `avoid` argument currently references the module-level `SCENE`, `arrowRects()`, and `nameRect`. Because a default argument cannot see the active scene, callers on phone MUST pass an explicit `avoid` built from `SCENE_MOBILE`. To keep this ergonomic, add a helper:

```ts
/** Default callout-avoidance rects for a station within a given scene:
 *  the flow arrows, every other machine, and every station name. */
export function calloutAvoid(layout: StationLayout, scene: readonly StationLayout[] = SCENE,
  arrows: readonly FlowArrow[] = FLOW_ARROWS): TileRect[] {
  return [
    ...arrowRects(scene, undefined, arrows),
    ...scene.filter((st) => st.id !== layout.id).map((st) => st.occupied),
    ...scene.map(nameRect),
  ];
}
```

`arrowRects` gains an optional `arrows` parameter (default `FLOW_ARROWS`) so the phone's `FLOW_ARROWS_MOBILE` routes are reflected in the avoidance rects. `layoutCallouts`'s existing default `avoid` is re-expressed as `calloutAvoid(layout)` (desktop), preserving current behavior.

**`arrowGeometry(scene, arrows)`** — unchanged signature; it already accepts `arrows` (default `FLOW_ARROWS`). The phone passes `FLOW_ARROWS_MOBILE`.

**New route in `routeFor`** — add a `case 'columnGap'`:

```ts
case 'columnGap': {
  // keypunch (bottom row, centered) -> stack (right column).
  // Leave the TOP of `from`, run up to a y in the gap above the columns'
  // bottoms, across to the gap x between the two columns, up to stack's
  // vertical center, then into stack's LEFT edge.
  const ax = from.x + from.w / 2;
  const topY = from.y - ARROW_GAP;
  const by = to.y + to.h / 2;
  const bx = to.x - ARROW_GAP;                 // arrive at stack's left side
  const gapX = (LEFT_COLUMN_RIGHT + RIGHT_COLUMN_LEFT) / 2; // midline between columns
  return [
    { x: ax, y: topY },
    { x: ax, y: by },      // up alongside the keypunch
    { x: gapX, y: by },    // note: for the authored layout stack sits right of gapX
    { x: bx, y: by },
  ];
}
```

The exact bend points are refined during implementation against the authored tiles so the path runs up the inter-column gap and meets the Card_Stack's left edge without crossing a tile, a name, or another arrow (Requirements 3.3, 3.5–3.7). The column edges are taken from the phone scene at route time rather than hard-coded constants.

### `src/components/Room.tsx`

- Add `const activeScene = isMobile ? SCENE_MOBILE : SCENE;` (memoized or derived; `isMobile` already exists).
- Replace the `scene` prop default usage so the component computes `activeScene` internally. The `RoomProps.scene` prop stays (tests inject a scene); when provided it wins, otherwise `activeScene` is used.
- `viewBox` memo: use `homeRegion(activeScene)` instead of `HOME_REGION`, and `arrowGeometry(activeScene, activeArrows'…)` indirectly via helpers.
- Pass `activeScene` to `<FlowArrows scene={activeScene} …/>`, to `layoutCallouts(focused, …, calloutAvoid(focused, activeScene, activeArrowsGraph))`, to `sceneFor(id, activeScene)`, to the tour-hint `arrowRects(activeScene, …)` and `scene` arguments, and to `focusRegionWithCallouts(focusedId, callouts, activeScene)`.
- Select the arrow graph alongside the scene: `const activeArrowGraph = isMobile ? FLOW_ARROWS_MOBILE : FLOW_ARROWS;` and pass it wherever `arrowGeometry`/`arrowRects` run (FlowArrows takes the scene; it must also accept the graph — see below).

**`FlowArrowsProps` gains `arrows?`:**

```ts
export interface FlowArrowsProps {
  scene?: readonly StationLayout[];
  arrows?: readonly FlowArrow[];   // new: defaults to FLOW_ARROWS
  active?: ReadonlyMap<string, boolean>;
}
// internally: arrowGeometry(scene, arrows)
```

The `TRAILS` map keys (`"from->to"`) are unchanged because connector pairs are identical across layouts.

### `src/components/IntroSplash.tsx`

- Compute a phone flag from `window.innerWidth < MOBILE_BREAKPOINT` (import the breakpoint, or inline 768) at mount.
- `frame = frameRegion(isPhone ? HOME_REGION_MOBILE : HOME_REGION, vw, vh)`.
- `word = (isPhone ? SCENE_MOBILE : SCENE).find((s) => s.id === 'cpu')?.wordmarkPos ?? {x:0,y:0}`.
- Everything else (reel roll, letter timing, reduced-motion skip) is unchanged. Requirement 6.3 is already satisfied: `IntroSplash` returns `null` under reduced motion regardless of viewport.

## Data Models

### Phone `StationRect` table (authored, fractions of `ROOM_W=1840` × `ROOM_H=1160`)

A portrait arrangement: two columns and a centered bottom row. Target column x-bands and row y-bands below are the design intent; the final authored fractions are tuned during implementation so tiles do not overlap (Requirement 1.7) and lie fully within `[0,1]` (Requirement 1.8), and so `cpu` and `keypunch` are horizontally centered (Requirements 1.5, 1.6).

Proposed bands:

- Left column x-band: `fx ≈ 0.07 … 0.45` (width `fw ≈ 0.30`).
- Right column x-band: `fx ≈ 0.55 … 0.93` (width `fw ≈ 0.30`).
- Inter-column gap: `fx ≈ 0.45 … 0.55` (center `0.50`) — the `columnGap` route runs here.
- Four rows across the columns: `fy ≈ 0.04 / 0.26 / 0.48 / 0.70`, each `fh ≈ 0.18`.
- Bottom row (keypunch): `fy ≈ 0.90`, `fh ≈ 0.09`, horizontally centered (`fx = (1 - fw)/2`).

| Station | Column / row | fx | fy | fw | fh |
|---|---|---|---|---|---|
| `printer` | Left, row 1 | 0.070 | 0.040 | 0.300 | 0.180 |
| `cpu` | Left, row 2 (**x-centered to page**) | 0.355 | 0.260 | 0.290 | 0.180 |
| `tape` | Left, row 3 | 0.070 | 0.480 | 0.300 | 0.200 |
| `tapeStorage` | Left, row 4 | 0.070 | 0.720 | 0.300 | 0.150 |
| `reader` | Right, row 1 | 0.620 | 0.040 | 0.310 | 0.170 |
| `cardOutput` | Right, row 2 | 0.620 | 0.260 | 0.290 | 0.180 |
| `stack` | Right, row 3 | 0.620 | 0.480 | 0.260 | 0.200 |
| `sorter` | Right, row 4 | 0.620 | 0.720 | 0.310 | 0.180 |
| `keypunch` | Bottom, centered | 0.330 | 0.900 | 0.340 | 0.090 |

Notes:
- `cpu` is placed with `fx` chosen so its tile center x = `0.5 × ROOM_W` (centered), even though it visually reads as the left column's row 2. This satisfies Requirements 1.5–1.6 and keeps the wordmark centered. Row-2 of the left/right columns still read as a pair for the `cpu ↔ reader` connector via `rightThenUp`.
- `keypunch` is centered (`fx = (1 - 0.340)/2 = 0.330`).
- These values produce a tall bounding box (roughly `y ∈ [0.04, 0.99]`), so `homeRegion(SCENE_MOBILE)` is near-portrait and `frameRegion` fills a 390×844 phone with little margin.

The authored fractions are validated by the Requirement 7 unit tests (all nine ids present, no tile overlap) before the task is considered done; if the proposed numbers overlap after the illustration aspect-fit, they are nudged within the same bands.

### Arrow route assignment (phone)

| Connector | Desktop route | Phone route | Reason |
|---|---|---|---|
| `tape ↔ cpu` | default | default (straight/one-bend) | left column, adjacent-ish |
| `tape ↔ tapeStorage` | default | default straight vertical | left column, adjacent rows |
| `cpu → printer` | default | default straight vertical | left column, rows 2→1 |
| `cpu ↔ reader` | `rightThenUp` | `rightThenUp` | left row 2 → right row 1 |
| `cpu → cardOutput` | default | default | left row 2 → right row 2 |
| `cardOutput → stack` | `downThenAcross` | default **straight vertical** | right column rows 2→3 |
| `stack ⇢ reader` (dotted) | `aroundRight` | `aroundRight` | up the outside right edge |
| `keypunch → stack` | default | **`columnGap`** (new) | bottom-center up the gap into stack's left |
| `stack ↔ sorter` | default | default straight vertical | right column rows 3→4 |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

This feature is predominantly a static, authored layout with SVG rendering, which falls under the "UI rendering and layout" category where full property-based testing is a weak fit. However, two aspects *are* amenable to universal, input-free structural properties computed from the pure `sceneLayout`/`stations` geometry: tile non-overlap and arrow/tile separation. These hold "for all pairs" of stations/arrows in the phone scene and are exactly the regressions that broke the desktop layout before, so they are expressed as properties (quantified over the finite set of station/arrow pairs) rather than hand-picked examples.

### Property 1: Phone tiles never overlap

*For all* pairs of distinct stations `(i, j)` in the Phone_Scene, the `occupied` rectangle of station `i` does not overlap the `occupied` rectangle of station `j`.

**Validates: Requirements 1.7, 7.2**

### Property 2: Phone arrows avoid unrelated machines

*For all* Data_Flow_Arrows `a` in the Phone_Scene and *for all* stations `s` whose id is neither `a.from` nor `a.to`, no segment of `a`'s routed polyline passes through `s`'s tile.

**Validates: Requirements 3.5, 7.3**

### Property 3: Phone layout contains exactly the nine desktop station ids

*For all* `StationId`s present in the Desktop_Layout, that id appears exactly once in the Phone_Layout, and the Phone_Layout contains no other ids.

**Validates: Requirements 1.1, 7.1**

### Property 4: Scene helpers are scene-pure

*For all* scene-dependent helpers (`homeRegion`, `arrowGeometry`, `arrowRects`, `calloutAvoid`, `focusRegion`) called with the Desktop_Scene as argument, the result equals the value those helpers produce for the current desktop presentation.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 2.5**

## Error Handling

- **Missing station in a scene.** `sceneFor(id, scene)` already throws `no scene layout for {id}` when an id is absent. Because `STATIONS_MOBILE` is asserted to contain all nine ids (Property 3 / Requirement 7.1), this cannot occur at runtime for the standard scenes; the throw remains as a guard for programmer error.
- **Unmeasurable viewport (tests / jsdom).** `useElementSize` falls back to `FALLBACK_SIZE` (1440×900), which is a Desktop_Viewport, so unit tests that mount `Room` without a real layout engine default to the desktop scene — matching today's behavior. Phone behavior is exercised by the Playwright `chromium-mobile` project (real 390×844 viewport).
- **Resize across the breakpoint.** The `activeScene` is derived from `size.w` each render; the `ResizeObserver` in `useElementSize` updates `size` on resize, so crossing 768 px swaps the scene and reframes the camera (Requirement 2.3). The camera transition is the existing spring (or instant under reduced motion); no special handling needed.
- **Route degeneracy.** If authored phone fractions were ever changed so a `columnGap` route's computed bend points would cross a tile, the Requirement 7.3 unit test fails in CI before merge. There is no runtime fallback; correctness is enforced at test time, consistent with how the desktop layout is guarded.
- **`IntroSplash` on resize.** The intro reads the viewport once at mount and is short-lived; it does not need to react to mid-animation resize. It is skipped entirely under reduced motion.

## Testing Strategy

### Unit / property tests (Vitest + fast-check), under `tests/`

Added to `tests/sceneLayout.test.ts` (or a new `tests/stationsMobile.test.ts`), mirroring the existing desktop assertions:

1. **Phone layout completeness (example).** `STATIONS_MOBILE` ids, sorted, equal `STATIONS` ids, sorted. Implements Property 3 / Requirement 7.1.
2. **Phone tiles non-overlap (property over pairs).** For every `i < j` in `SCENE_MOBILE`, `occupied[i]` does not overlap `occupied[j]`. Implements Property 1 / Requirements 1.7, 7.2.
   - Tag: **Feature: room-phone-layout, Property 1: Phone tiles never overlap**
3. **Phone arrows avoid unrelated machines (property over arrow×station pairs).** For every arrow in `arrowGeometry(SCENE_MOBILE, FLOW_ARROWS_MOBILE)` and every station not in `{from, to}`, no polyline segment intersects that station's tile. Reuse the `segmentHitsRect` helper already in `sceneLayout.ts`. Implements Property 2 / Requirements 3.5, 7.3.
   - Tag: **Feature: room-phone-layout, Property 2: Phone arrows avoid unrelated machines**
4. **Tiles within Room bounds (example).** Every `SCENE_MOBILE` tile lies within `[0,ROOM_W]×[0,ROOM_H]`. Requirement 1.8.
5. **Desktop unchanged (regression).** Existing desktop tests in `tests/sceneLayout.test.ts` continue to pass unchanged, proving `homeRegion(SCENE) === HOME_REGION` value and that `arrowGeometry()`/`layoutCallouts(...)` defaults are untouched. Implements Property 4 / Requirements 4.4, 2.5.

Property tests quantify over the finite, fixed set of station/arrow pairs (nine stations, nine connectors), so they run deterministically rather than via randomized generation; this is the correct form of "for all" for a fixed authored layout. Where fast-check adds value (none of these inputs vary), example enumeration over the pairs is used instead, consistent with the existing `tests/sceneLayout.test.ts` style.

### End-to-end tests (Playwright `chromium-mobile`, 390×844), under `tests/e2e/`

A phone-scoped spec (either a new `tests/e2e/room-phone-layout.spec.ts` or a `chromium-mobile`-guarded block) that, at 390×844:

1. Loads `/`, waits for the CPU station and a settled camera.
2. Asserts the nine machines are on-screen with non-zero size and no two machine boxes overlap, and no label overlaps another machine (mirrors the desktop home check, but at the phone viewport where `SCENE_MOBILE` is active).
3. Asserts every `FLOW_ARROWS` connector's drawn path starts and ends adjacent to its two machines (reusing the existing `arrowEnds`/`distToBox` helpers), including `keypunch→stack` meeting the Card_Stack.
4. Focus smoke: opening a station shows the panel/bottom sheet with its controls, and Escape returns home.

Requirement 7.5 is satisfied by running `npx playwright test --project=chromium-mobile` green. The existing `chromium-desktop` project continues to assert the unchanged desktop layout.

### Done conditions

- `npx vitest --run` passes (all existing tests plus the new phone tests) — Requirement 7.4.
- `npx playwright test --project=chromium-mobile` passes — Requirement 7.5.
- Per workspace steering: after the UI change, open `http://localhost:5173` at desktop (1440×900) and mobile (390×844), screenshot, and confirm no overlapping tiles, no cut-off content, and no console errors before marking the implementation done.

### No property-based randomization for rendering

Spring animation, SVG marker rendering, bottom-sheet vs. panel presentation, and intro timing are verified by the Playwright smoke checks and manual screenshot review, not by property tests — they have no meaningful "for all inputs" statement. This matches the guidance that UI rendering uses visual/e2e checks rather than PBT.
