# Implementation Plan: Punchline MVP

## Overview

Build a client-side punch-card messenger: pure logic first (`src/lib/`, fully tested in Node via Vitest + fast-check + `@napi-rs/canvas`), then image render/decode pipeline with property tests, then React UI (components → pages → navigation), then polish. Strict TypeScript, no `any`, plain CSS, iOS-style look, `prefers-reduced-motion` respected everywhere. Scope: 3-day solo build; no stretch goals.

All code targets are TypeScript (design.md interfaces are TypeScript).

## Tasks

- [ ] 1. Scaffold project, dev tooling, and design tokens
  - Create Vite + React + TypeScript (strict, `noUnusedLocals`, no `any`) app at workspace root
  - Add devDependencies: `vitest`, `fast-check`, `@napi-rs/canvas`, `@types/node`; configure `vitest --run` as the single-execution test command
  - Create directory skeleton per structure.md: `src/lib`, `src/components`, `src/pages`, `src/styles`, `tests`, `public`
  - Create `src/styles/global.css` with CSS variables: light/dark color schemes, system font stack (`system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`), monospace stack for card text, rounded inset-grouped surface tokens, spring-easing tokens, `@media (prefers-reduced-motion: reduce)` global override
  - Create `LICENSE` (MIT) and `README.md` stub (what it is, how to run, placeholder "How I used Kiro" section)
  - Verification: `npm run dev` starts and `vitest --run` exits 0 with an empty suite
  - _Requirements: 7.1, 7.2, 7.3, 7.9, 7.17_

- [ ] 2. Implement Hollerith encoder module (`src/lib/hollerith.ts`)
  - [ ] 2.1 Implement encoding table and column encode/decode
    - Define `type Row = 12 | 11 | 0 | … | 9`, `type ColumnPunches = ReadonlySet<Row>`, `BLANK`
    - Build `ENCODE_TABLE: Map<string, ColumnPunches>` for all 46 Supported_Characters exactly per the 029 table (digits, A–I/J–R/S–Z zones, 22 specials)
    - Derive `DECODE_TABLE` at module load using canonical set key `Array.from(punches).sort((a,b)=>a-b).join(',')`
    - Export `encodeChar(ch): ColumnPunches` (throws `TypeError` for unsupported), `decodeCol(punches): string | null` (null for unrecognised, never throws), `SUPPORTED_CHARS`
    - No React imports anywhere in `src/lib/`
    - _Requirements: 2.1, 2.2, 2.3, 2.6_

  - [ ] 2.2 Implement `sanitise(input): SanitiseResult`
    - Uppercase A–Z, keep Supported_Characters, drop everything else, return `{ text, dropped: string[] }`
    - _Requirements: 1.4, 1.5, 2.3_

  - [ ]* 2.3 Write unit and property tests for hollerith (`tests/hollerith.test.ts`)
    - Unit: one test per encoding table entry (46), blank column ⇔ space, `decodeCol` returns null for punch patterns not in the table
    - **Property 1: Hollerith round-trip** — fast-check `fc.stringOf(fc.constantFrom(...SUPPORTED_CHARS))`; `decodeCol(encodeChar(ch)) === ch`; full string round-trips after uppercasing. **Validates: Requirements 2.1, 2.2, 2.3, 8.2**
    - **Property 2: Whitespace and invalid input rejection** — whitespace/unsupported-only inputs yield empty `text` and all originals in `dropped`. **Validates: Requirements 1.4, 1.5, 2.3**
    - **Property 8: Unrecognised punch pattern yields null** — arbitrary `Set<Row>` not in table → `decodeCol` returns null, never throws. **Validates: Requirements 2.6, 4.6**
    - Tag each with `// Feature: punchline-mvp, Property N`
    - Verification: `vitest --run`
    - _Requirements: 8.1, 8.2, 8.4_

- [ ] 3. Implement geometry module (`src/lib/geometry.ts`)
  - [ ] 3.1 Define all pixel constants and position functions
    - Constants at 200 ppi: `CARD_WIDTH 1475`, `CARD_HEIGHT 650`, `COL_PITCH 17.4`, `COL_FIRST_X 50.2`, `ROW_PITCH 50`, `ROW_12_Y 50`, `HOLE_W 11`, `HOLE_H 25`, `DECK_GAP 20`, `FIDUCIAL_SIZE 24`, `FIDUCIAL_MARGIN 8`
    - `ROW_ORDER = [12, 11, 0, 1, …, 9]`; functions `rowY(row)`, `colX(col)`, `holeRect(col, row)`, `fiducialPositions(deckHeight)`
    - _Requirements: 3.2_

  - [ ]* 3.2 Write unit tests for geometry (`tests/geometry.test.ts`)
    - Column 1 centre = 50.2; row 12 centre = 50; colX(81) − colX(1) = 80 × 17.4 within tolerance; holeRect inside card bounds; fiducials at 8 px inset from all four deck corners
    - Verification: `vitest --run`
    - _Requirements: 3.2_

- [ ] 4. Implement deck builder (`src/lib/deck.ts`)
  - [ ] 4.1 Implement `buildDeck(message): Card[]`
    - `interface Card { columns: ColumnPunches[] /* exactly 80 */; seqNum: string }`
    - Chunk sanitised message into 72-char pieces → columns 1–72 (pad with `BLANK`); encode `"PNCH" + zero-padded index` into columns 73–80; throw `RangeError` if message length > 720; return 1–10 cards
    - _Requirements: 1.3, 1.6, 2.4_

  - [ ]* 4.2 Write unit and property tests for deck (`tests/deck.test.ts`)
    - Unit: card 1 seq = `PNCH0001`, card 10 = `PNCH0010`; 72/80 boundary (char at col 72 is message, col 73 starts seq num); trailing spaces preserved on non-final cards, trimmed on final card
    - **Property 3: Deck column layout invariant** — every card has exactly 80 entries, cols 1–72 carry message padded with blanks, cols 73–80 encode seq chars. **Validates: Requirements 1.6, 2.4, 8.4, 8.6**
    - **Property 4: Sequence number ordering and uniqueness** — N cards ⇒ `PNCH0001`…`PNCH00NN`, no duplicates, in order. **Validates: Requirements 2.4, 4.10**
    - **Property 7: Trailing blank trimming, final card only** — buildDeck+decode of a no-trailing-space message is unchanged; mid-card trailing spaces preserved. **Validates: Requirements 4.8, 8.6**
    - Generators: `fc.string({ minLength: 1, maxLength: 720 })` restricted to supported chars
    - Verification: `vitest --run`
    - _Requirements: 8.1, 8.4, 8.6_

- [ ] 5. Implement deck renderer (`src/lib/render.ts`)
  - [ ] 5.1 Implement `renderDeck` with canvas factory injection
    - `type CanvasFactory`; `renderDeck(cards, canvasFactory?)`, `renderDeckToDataURL`, `renderDeckToBlob` (browser) — throw if neither browser canvas nor factory present
    - Canvas size `1475 × (n×650 + (n−1)×20 + 2×8)`; white background; fiducial squares; **version tag**: 4-px stripe at y=0, x=0..3 with RGBA `0x50 0x4E 0x43 0x01`
    - Per card: cream face, cut top-left corner, printed characters along the top edge (monospace), rectangular holes, separator rule between cols 72 and 73
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [ ]* 5.2 Write renderer smoke test (`tests/render.test.ts`)
    - `@napi-rs/canvas` factory renders a 2-card deck; pixel buffer non-empty; version tag reads `PNC\x01` at (0..3, 0); fiducial squares dark at expected corners
    - Verification: `vitest --run`
    - _Requirements: 7.19, 8.7_

- [ ] 6. Implement image decoder (`src/lib/decodeImage.ts`)
  - [ ] 6.1 Implement `decodePixels` pipeline
    - Input `Uint8ClampedArray, width, height`; read version tag first (unrecognised → `UnknownVersionError`); detect ≥ 3 corner fiducials (else `InvalidDeckError`); compute affine transform from found to canonical corners; sample canonical hole centres, brightness threshold 128
    - Reconstruct `ColumnPunches[][]`; decode seq nums (cols 73–80), sort cards by seq, warn on gaps/out-of-order (`DecodeWarning: 'missing-card' | 'out-of-order'`); decode text cols 1–72; `unreadable-col` warning marks bad columns visibly; trim trailing blanks on final card only
    - Return `DecodeResult { message, warnings }`
    - _Requirements: 4.1, 4.2, 4.4, 4.6, 4.8, 4.9, 4.10, 4.11_

  - [ ] 6.2 Implement `decodeImageFile(blob): Promise<string>` browser entry
    - Decode PNG blob (via `createImageBitmap` or `Image`) to pixels, delegate to `decodePixels`, map `InvalidDeckError`/`UnknownVersionError` to UI-facing message types
    - _Requirements: 4.1, 4.4, 4.9_

  - [ ]* 6.3 Write unit tests for decode (`tests/decodeImage.test.ts`)
    - Clean-pixels decode returns the punched message; version-tag mismatch → `UnknownVersionError`; fiducial-removed pixels → `InvalidDeckError`; synthetic unreadable punch pattern → warning, decode continues; missing/out-of-order cards → warning + partial message
    - Verification: `vitest --run`
    - _Requirements: 4.4, 4.6, 4.9, 4.11_

- [ ] 7. Write the image round-trip property tests (`tests/imageRoundTrip.test.ts`)
  - [ ]* 7.1 Property 5 — full encode–decode round-trip
    - **Property 5: sanitise → buildDeck → renderDeck → decodePixels returns the original string** (supported chars, 1–720, no trailing space), ≥ 100 iterations via fast-check, Node-only with `@napi-rs/canvas`. **Validates: Requirements 8.2, 8.3**
    - Verification: `vitest --run`
  - [ ]* 7.2 Property 6 — resize and JPEG tolerance
    - Render, scale to random 0.5×–1.5×, re-encode JPEG at quality ≥ 0.7 (via `@napi-rs/canvas` encode), then `decodePixels` returns the original message. **Validates: Requirements 4.3, 8.3**
    - Verification: `vitest --run`
  - [ ]* 7.3 Re-verify lib property suite alongside (Properties 1–4, 7, 8 still green)
    - Full `vitest --run` passes with zero failures before any UI work starts
    - _Requirements: 8.5_

- [ ] 8. Implement Then vs Now content module (`src/lib/thenVsNowContent.ts`)
  - Hand-written, brief, friendly copy sourced from a version-controlled file; no invented statistics, no trademarks; refer to "80-column punch cards"; expose computed values (cards, characters, holes, UTF-8 bytes) as a pure function of the decoded message
  - Verification: unit assertions that copy contains no forbidden terms ("IBM", etc.) and byte count matches `new TextEncoder().encode(message).length`
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [ ] 9. Checkpoint — lib complete
  - Ensure all tests pass via `vitest --run`, ask the user if questions arise. No UI work starts before this passes.

- [ ] 10. Build core card UI components
  - [ ] 10.1 Implement `Card.tsx`
    - Props `card: Card`, `scale?`, `onHoleClick?`; renders the 80×12 grid with printed top-edge characters, cut corner, cream face; hole/column elements are focusable buttons for keyboard nav; alt text
    - _Requirements: 1.7, 5.5, 7.5_
  - [ ] 10.2 Implement `Keypunch.tsx`
    - Props `cards: Card[]`, `animating: boolean`; drives hole-by-hole keypunch cadence animation (spring-based) over `Card`; skips animation when `prefers-reduced-motion` (matchMedia)
    - _Requirements: 1.2, 1.8, 7.13_
  - [ ] 10.3 Implement `Reader.tsx` + `TapeReels.tsx`
    - Column-by-column read-out animation with typing characters and spinning tape reels; `onDone` callback; reduced-motion path renders the full message immediately with static reels
    - _Requirements: 4.5, 4.7_
  - [ ] 10.4 Implement `HoleTooltip.tsx` + `BottomSheet.tsx`
    - Tooltip shows row + column explanation ("Row 12 + Row 1 = A") sourced from `hollerith.ts` (never duplicated); BottomSheet is a slide-up sheet host for tooltips and the share panel, keyboard-dismissible
    - _Requirements: 5.1, 5.2, 5.4, 5.5, 7.12_

- [ ] 11. Checkpoint — components render without console errors
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 12. Build pages
  - [ ] 12.1 Implement Compose page (`src/pages/Compose.tsx`)
    - `ComposeState` per design (rawInput, sanitised, cards, isAnimating, shareOpen); live card preview + card count; 720-char limit message; lowercase→uppercase teaching notice; dropped-characters notice; punch animation trigger; share panel in BottomSheet: preview with alt text, download with sensible filename, Web Share API with download fallback
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 3.5, 3.6, 3.7_
  - [ ] 12.2 Implement Decode page (`src/pages/Decode.tsx`)
    - `DecodeState` per design (idle/loading/animating/done/error); file upload → `decodeImageFile`; Reader + TapeReels animation; unreadable columns marked visibly; warnings for missing/out-of-order cards; "This doesn't look like a Punchline deck" and "newer version" error messages; Then vs Now panel wired to `thenVsNowContent.ts`; slow-motion mode stepping one column at a time under user control
    - _Requirements: 4.1, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 5.3, 6.1_
  - [ ] 12.3 Implement Learn page (`src/pages/Learn.tsx`)
    - Interactive Hollerith table generated from `hollerith.ts`; tap a hole/column → explanation in BottomSheet; keyboard reachable; slow-motion decode walkthrough
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [ ] 13. Build navigation shell and app wiring
  - [ ] 13.1 Implement `TabBar.tsx` (mobile) and `SegmentedControl.tsx` (desktop)
    - Three destinations: Punch, Decode, Learn; frosted-glass (`backdrop-filter: blur`) bars; Lucide icons (MIT); spring press/scale feedback
    - _Requirements: 7.11, 7.12, 7.14_
  - [ ] 13.2 Wire `App` and `main.tsx`
    - Route between pages, responsive switch between TabBar and SegmentedControl, large bold titles, off-white background, dark mode via `prefers-color-scheme`, global reduced-motion handling
    - _Requirements: 7.8, 7.10, 7.13, 7.17, 7.18_

- [ ] 14. Polish and accessibility pass
  - [ ] 14.1 Animation and reduced-motion audit
    - Verify every animated surface (keypunch, reader, reels, sheets, tabs) degrades to static under `prefers-reduced-motion`; spring animations smooth, subtle press/scale feedback
    - _Requirements: 1.8, 4.7, 7.4, 7.13_
  - [ ] 14.2 Accessibility and console audit
    - Labeled controls, keyboard navigation for holes/columns/sheets/tabs, sufficient contrast in both modes, alt text on all card images; zero console errors; no `any`, strict TS build passes
    - _Requirements: 7.1, 7.5, 7.6, 7.18_
  - [ ] 14.3 Trademark and asset audit
    - No company names/logos in UI, assets, or copy; Lucide icons only; flat minimal vector illustrations for tape reels/reader/keypunch; manila cards as visual hero
    - _Requirements: 7.7, 7.15, 7.16_
  - [ ] 14.4 Complete README
    - What it is, how to run (`npm run dev`, `vitest --run`), deploy notes, and the "How I used Kiro" section (specs, steering, property-based tests)
    - _Requirements: 7.3_

- [ ] 15. Final checkpoint — all tests pass
  - Ensure all tests pass (`vitest --run`), TypeScript build succeeds, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional test sub-tasks per workflow convention (skippable for a faster MVP), though the property tests for Properties 5 and 6 are strongly recommended as they satisfy Requirements 8.2 and 8.3.
- All lib modules are pure TypeScript with no React imports; all encoding/decoding rules come only from `src/lib/hollerith.ts`.
- Each implementation task is followed by its test task in the same wave-adjacent ordering; the dependency graph enforces lib-before-UI.
- Scope guard: no sound effects, no challenge mode, no photo decoding, no explainer page.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.2", "3.1"] },
    { "id": 2, "tasks": ["2.3", "3.2", "4.1"] },
    { "id": 3, "tasks": ["4.2", "5.1"] },
    { "id": 4, "tasks": ["5.2", "6.1"] },
    { "id": 5, "tasks": ["6.2", "6.3", "8"] },
    { "id": 6, "tasks": ["7.1", "7.2"] },
    { "id": 7, "tasks": ["7.3"] },
    { "id": 8, "tasks": ["9"] },
    { "id": 9, "tasks": ["10.1", "10.4"] },
    { "id": 10, "tasks": ["10.2", "10.3"] },
    { "id": 11, "tasks": ["11"] },
    { "id": 12, "tasks": ["12.1"] },
    { "id": 13, "tasks": ["12.2", "12.3"] },
    { "id": 14, "tasks": ["13.1"] },
    { "id": 15, "tasks": ["13.2"] },
    { "id": 16, "tasks": ["14.1", "14.2", "14.3", "14.4"] },
    { "id": 17, "tasks": ["15"] }
  ]
}
```

### Dependency flow (summary)

lib modules (2–6) → property tests (7) → checkpoint (9) → components (10) → checkpoint (11) → pages (12) → shell (13) → polish (14) → final checkpoint (15). No UI task precedes its lib dependency.
