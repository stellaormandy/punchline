# Implementation Plan: Room Phone Layout

## Overview

This plan adds a second authored room arrangement (`STATIONS_MOBILE`) used only on portrait phones (viewport width `< 768` CSS px), while leaving the desktop layout byte-for-byte unchanged.

The work proceeds bottom-up through the pure `src/lib` geometry layer first (so the desktop-unchanged guarantee is enforced by tests before any UI touches it), then threads the active scene and arrow graph through `Room.tsx`, `FlowArrows.tsx`, and `IntroSplash.tsx`. Each step builds on the previous: the scene-parameterizing refactor lands and is proven desktop-identical, then `STATIONS_MOBILE` / `SCENE_MOBILE` / the `columnGap` route / `FLOW_ARROWS_MOBILE` are authored and validated by property tests, then the components select between the two scenes and are verified by a `chromium-mobile` Playwright spec. No code is left orphaned: every new constant is consumed by a later wiring task.

Because the design has a "Correctness Properties" section (tile non-overlap, arrow/tile separation, id completeness, scene purity), property-style tests over the finite station/arrow pairs are included as optional sub-tasks next to the code they validate.

## Tasks

- [x] 1. Parameterize scene-dependent helpers by scene and arrow graph (desktop defaults unchanged)
  - [x] 1.1 Refactor `HOME_REGION` into a `homeRegion(scene)` function
    - In `src/lib/sceneLayout.ts`, convert the `HOME_REGION` IIFE into `export function homeRegion(scene: readonly StationLayout[] = SCENE, arrows: readonly FlowArrow[] = FLOW_ARROWS): ViewBox`, using `scene.map((st) => st.occupied)` and `arrowGeometry(scene, arrows)` inside, and finding the CPU within `scene`
    - Keep `export const HOME_REGION: ViewBox = homeRegion(SCENE)` so the exported desktop value and all existing importers are unchanged
    - _Requirements: 4.1, 4.4_

  - [x] 1.2 Parameterize `arrowRects` and the callout avoid list by scene and arrows
    - Add an optional `arrows: readonly FlowArrow[] = FLOW_ARROWS` parameter to `arrowRects(scene = SCENE, pad = 8, arrows = FLOW_ARROWS)` and pass it to the internal `arrowGeometry(scene, arrows)` call
    - Add `export function calloutAvoid(layout: StationLayout, scene: readonly StationLayout[] = SCENE, arrows: readonly FlowArrow[] = FLOW_ARROWS): TileRect[]` returning `arrowRects(scene, undefined, arrows)` + every other station's `occupied` + every `nameRect(st)` in `scene`
    - Re-express `layoutCallouts`'s default `avoid` argument as `calloutAvoid(layout)` so desktop behavior is preserved by construction
    - _Requirements: 4.2, 4.3, 4.4_

  - [ ]* 1.3 Write regression tests proving desktop helpers are unchanged
    - **Property 4: Scene helpers are scene-pure**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 2.5**
    - Assert `homeRegion(SCENE)` deep-equals the exported `HOME_REGION`; assert `arrowRects(SCENE)` and `calloutAvoid(sceneFor('cpu'))` equal the pre-refactor desktop values (snapshot the current output); confirm existing `tests/sceneLayout.test.ts` cases still pass unchanged
    - _Requirements: 4.4, 2.5_

- [x] 2. Add the `columnGap` arrow route shape
  - [x] 2.1 Extend the route union and add the `columnGap` case to `routeFor`
    - In `src/lib/sceneLayout.ts` add `'columnGap'` to the `FlowArrow.route` union (declared in `src/lib/stations.ts` — update it there)
    - Add `case 'columnGap'` to the `routeFor` switch: leave the top of `from` (keypunch), run up to a y in the gap, across to the midline between the two columns, and into `to` (stack)'s left edge, deriving the column edges from the passed `scene` at route time (not hard-coded constants)
    - _Requirements: 3.3_

- [x] 3. Author the phone layout and derive its scene
  - [x] 3.1 Add `STATIONS_MOBILE` to `src/lib/stations.ts`
    - Author nine `StationDef`s using the existing `rectToTile`/`tileCenter` mapping with the fractions from the design Data Models table: Left column top→bottom `printer, cpu, tape, tapeStorage`; Right column top→bottom `reader, cardOutput, stack, sorter`; `keypunch` centered in the bottom row
    - Place `cpu` and `keypunch` so each tile is horizontally centered in the Room (tile center x = `0.5 × ROOM_W`)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.8_

  - [x] 3.2 Add `FLOW_ARROWS_MOBILE` route-override table to `src/lib/stations.ts`
    - Build `export const FLOW_ARROWS_MOBILE: readonly FlowArrow[]` by mapping `FLOW_ARROWS`: set `keypunch→stack` route to `'columnGap'`, set `cardOutput→stack` route to `undefined` (straight vertical), leave `cpu↔reader` as `'rightThenUp'` and `stack⇢reader` as `'aroundRight'`, pass all others through unchanged
    - Do NOT edit the desktop `STATIONS` or `FLOW_ARROWS` constants
    - _Requirements: 3.1, 3.2, 3.4, 2.5_

  - [x] 3.3 Derive `SCENE_MOBILE` and `HOME_REGION_MOBILE` in `src/lib/sceneLayout.ts`
    - Add `export const SCENE_MOBILE = STATIONS_MOBILE.map(layoutStation)` and `export const HOME_REGION_MOBILE = homeRegion(SCENE_MOBILE, FLOW_ARROWS_MOBILE)`
    - _Requirements: 1.9, 2.4_

  - [ ]* 3.4 Write phone layout completeness and bounds tests
    - **Property 3: Phone layout contains exactly the nine desktop station ids**
    - **Validates: Requirements 1.1, 7.1**
    - Assert sorted `STATIONS_MOBILE` ids equal sorted `STATIONS` ids; assert every `SCENE_MOBILE` tile lies within `[0, ROOM_W] × [0, ROOM_H]`
    - _Requirements: 1.1, 1.8, 7.1_

  - [ ]* 3.5 Write phone tile non-overlap property test
    - **Property 1: Phone tiles never overlap**
    - **Validates: Requirements 1.7, 7.2**
    - For every pair `i < j` in `SCENE_MOBILE`, assert `occupied[i]` does not overlap `occupied[j]`; mirror the existing desktop non-overlap test style in `tests/sceneLayout.test.ts`
    - _Requirements: 1.7, 7.2_

  - [ ]* 3.6 Write phone arrow/tile separation property test
    - **Property 2: Phone arrows avoid unrelated machines**
    - **Validates: Requirements 3.5, 7.3**
    - For every arrow in `arrowGeometry(SCENE_MOBILE, FLOW_ARROWS_MOBILE)` and every station whose id is neither `from` nor `to`, assert no polyline segment intersects that station's tile using the existing `segmentHitsRect` helper
    - _Requirements: 3.5, 3.6, 3.7, 7.3_

- [x] 4. Checkpoint - Ensure all lib tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Select the active scene and arrow graph in the Room
  - [x] 5.1 Derive `activeScene` and `activeArrows` from `isMobile` in `src/components/Room.tsx`
    - Add `const activeScene = props.scene ?? (isMobile ? SCENE_MOBILE : SCENE)` and `const activeArrows = isMobile ? FLOW_ARROWS_MOBILE : FLOW_ARROWS` (keeping the injectable `RoomProps.scene` winning when provided, for tests)
    - Replace the `viewBox` memo's `HOME_REGION` reference with `homeRegion(activeScene, activeArrows)` and feed `activeScene`/`activeArrows` into the existing framing path
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 5.2 Pass the active scene and arrows to arrows, callouts, tour hints, and focus framing
    - Pass `activeArrows` and `activeScene` to `<FlowArrows>`; pass `sceneFor(id, activeScene)`, `layoutCallouts(focused, specs, calloutAvoid(focused, activeScene, activeArrows))`, the tour-hint `arrowRects(activeScene, ...)`/`scene` arguments, and `focusRegionWithCallouts(focusedId, callouts, activeScene)`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [x] 5.3 Add the optional `arrows` prop to `FlowArrows`
    - In `src/components/FlowArrows.tsx` add `arrows?: readonly FlowArrow[]` to `FlowArrowsProps` (default `FLOW_ARROWS`) and pass it into `arrowGeometry(scene, arrows)`; leave the `TRAILS` keys (`"from->to"`) unchanged since connector pairs are identical
    - _Requirements: 3.1, 5.1_

- [x] 6. Align the intro splash on phones
  - [x] 6.1 Use the phone scene and home region below the breakpoint in `IntroSplash`
    - In `src/components/IntroSplash.tsx` compute `isPhone = window.innerWidth < MOBILE_BREAKPOINT` at mount; set `frame = frameRegion(isPhone ? HOME_REGION_MOBILE : HOME_REGION, vw, vh)` and `word = (isPhone ? SCENE_MOBILE : SCENE).find((s) => s.id === 'cpu')?.wordmarkPos ?? {x:0,y:0}`
    - Leave reel roll, letter timing, and the reduced-motion early `return null` unchanged
    - _Requirements: 6.1, 6.2, 6.3_

- [x] 7. Checkpoint - Ensure the full unit suite passes
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npx vitest --run` and confirm every test passes (Requirement 7.4).

- [ ] 8. Add the chromium-mobile end-to-end coverage
  - [ ]* 8.1 Add/extend a `chromium-mobile` Playwright spec at 390×844
    - In `tests/e2e/` add a phone-scoped spec (new `room-phone-layout.spec.ts` or a `chromium-mobile`-guarded block) that loads `/`, waits for the CPU station and a settled camera, asserts the nine machines are on-screen with non-zero size and no two machine boxes overlap and no label overlaps a machine, asserts every `FLOW_ARROWS` connector's drawn path starts/ends adjacent to its two machines (including `keypunch→stack` meeting the Card_Stack) using the existing `arrowEnds`/`distToBox` helpers, and performs a focus smoke (open a station, see its controls, Escape returns home)
    - _Requirements: 2.1, 3.1, 3.3, 5.5, 7.5_

- [~] 9. Final checkpoint - Ensure all unit and mobile e2e tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npx vitest --run` (Requirement 7.4) and `npx playwright test --project=chromium-mobile` (Requirement 7.5); per workspace steering, open `http://localhost:5173` at 1440×900 and 390×844, screenshot, and confirm no overlapping tiles, no cut-off content, and no console errors.

## Notes

- Tasks marked with `*` are optional (the property and e2e tests) and can be skipped for a faster MVP, but Requirements 7.1–7.5 are only satisfied once they are implemented and green.
- Each task references specific sub-requirement clauses for traceability.
- The desktop-unchanged guarantee (Requirement 2.5 / Property 4) is enforced before any UI change by task 1.3, so a regression surfaces immediately.
- Property tests quantify over the finite, fixed set of nine stations and nine connectors, so they enumerate pairs deterministically rather than generating random inputs — the correct form of "for all" for a fixed authored layout, matching the existing `tests/sceneLayout.test.ts` style.
- No orphaned code: `columnGap` (task 2) and `STATIONS_MOBILE`/`FLOW_ARROWS_MOBILE`/`SCENE_MOBILE`/`HOME_REGION_MOBILE` (task 3) are all consumed by the Room, FlowArrows, and IntroSplash wiring in tasks 5–6.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "2.1"] },
    { "id": 2, "tasks": ["3.1", "3.2"] },
    { "id": 3, "tasks": ["3.3"] },
    { "id": 4, "tasks": ["3.4", "3.5", "3.6"] },
    { "id": 5, "tasks": ["4"] },
    { "id": 6, "tasks": ["5.3", "6.1"] },
    { "id": 7, "tasks": ["5.1"] },
    { "id": 8, "tasks": ["5.2"] },
    { "id": 9, "tasks": ["7"] },
    { "id": 10, "tasks": ["8.1"] },
    { "id": 11, "tasks": ["9"] }
  ]
}
```
