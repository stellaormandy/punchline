# Design Document

## Overview

Punchline is a fully client-side, browser-only single-page application that lets users encode plain-text messages into authentic 029-style Hollerith punch-card decks, share the result as a PNG image, and decode received images back into text — all while teaching the user how the encoding actually worked.

The design is split into two clean layers:

- **Pure library (`src/lib/`)**: all encoding, decoding, geometry, rendering, and historical content. Zero React imports. Fully testable in Node.js via Vitest.
- **UI (`src/components/`, `src/pages/`)**: React components that call library functions and own all animation, interaction, and presentation state.

The separation is a hard constraint: no UI component ever duplicates an encoding rule, and no library module ever imports React.

---

## Architecture

```
Browser
│
├─ src/main.tsx                  entry point; mounts <App>
│
├─ src/pages/
│  ├─ Compose.tsx                Flow 1: type → punch → share
│  ├─ Decode.tsx                 Flow 2: upload → decode → learn
│  └─ Learn.tsx                  Flow 3: interactive Hollerith table
│
├─ src/components/
│  ├─ Card.tsx                   renders a single punch card (SVG or Canvas)
│  ├─ Keypunch.tsx               animated card preview with hole-punch animation
│  ├─ Reader.tsx                 animated card-reader playback
│  ├─ TapeReels.tsx              spinning reel illustration
│  ├─ HoleTooltip.tsx            tap-to-learn popover
│  ├─ BottomSheet.tsx            slide-up sheet (share panel, tooltips)
│  ├─ TabBar.tsx                 mobile bottom navigation
│  └─ SegmentedControl.tsx       desktop top navigation
│
└─ src/lib/                      ← pure functions only, no React
   ├─ hollerith.ts               encoding table + encode/decode of single columns
   ├─ deck.ts                    message → Card[]
   ├─ geometry.ts                card dimensions, hole positions, fiducial positions
   ├─ render.ts                  Card[] → canvas/PNG
   ├─ decodeImage.ts             PNG/pixel-array → Card[] → message
   └─ thenVsNowContent.ts        hand-written historical copy
```

### Data flow — Compose

```
User text
   │
   ▼
sanitise()          hollerith.ts   uppercases + removes unsupported chars
   │
   ▼
buildDeck()         deck.ts        splits into Card[] with seq nums
   │
   ▼
renderDeck()        render.ts      draws to canvas, returns blob/dataURL
   │
   ▼
<Keypunch>          component      hole-by-hole animation; then share sheet
```

### Data flow — Decode

```
PNG blob / File
   │
   ▼
decodeImageFile()   decodeImage.ts (browser)   OR
decodePixels()      decodeImage.ts (Node/test)
   │
   ▼
locate fiducials → affine transform → sample holes → ColumnPunches[][]
   │
   ▼
decode seq nums → sort cards → decode text cols → trim trailing blanks
   │
   ▼
message string
   │
   ▼
<Reader> + TapeReels  column-by-column animation; Then vs Now panel
```

---

## Components and Interfaces

### `src/lib/hollerith.ts`

```typescript
// Row numbers as a branded union — matches the physical card layout
type Row = 12 | 11 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

// A column's punch state: immutable set of rows that are punched
type ColumnPunches = ReadonlySet<Row>;

// The blank column (space character)
const BLANK: ColumnPunches = new Set<Row>();

// Encoding table: single source of truth
// Map<char, ColumnPunches>
const ENCODE_TABLE: Map<string, ColumnPunches>;

// Reverse map derived at module load time
const DECODE_TABLE: Map<string, string>; // canonical set key → char

function encodeChar(ch: string): ColumnPunches;     // throws for unsupported ch
function decodeCol(punches: ColumnPunches): string | null; // null = unrecognised
function sanitise(input: string): { text: string; dropped: string[] };

// Convenience: the full set of supported characters (for generators in tests)
const SUPPORTED_CHARS: readonly string[];
```

**Canonical set key**: `Array.from(punches).sort((a, b) => a - b).join(',')` — a stable string representation used as the key in `DECODE_TABLE`.

### `src/lib/deck.ts`

```typescript
interface Card {
  columns: ColumnPunches[];  // exactly 80 entries
  seqNum: string;            // e.g. "PNCH0001"
}

function buildDeck(message: string): Card[];
// Precondition: message has already been sanitised (uppercased, unsupported chars removed).
// Splits message into chunks of 72 chars; pads with BLANK to fill cols 1–72.
// Encodes seq num into cols 73–80 (format: "PNCH" + zero-padded card index).
// Returns 1–10 Card objects.
// Throws if message.length > 720.
```

### `src/lib/geometry.ts`

```typescript
// All measurements in pixels at 200 ppi
const CARD_WIDTH  = 1475;  // 7.375 inches × 200
const CARD_HEIGHT = 650;   // 3.25  inches × 200
const COL_PITCH   = 17.4;  // 0.087 inches × 200
const COL_FIRST_X = 50.2;  // 0.251 inches × 200 (centre of column 1)
const ROW_PITCH   = 50;    // 0.25  inches × 200
const ROW_12_Y    = 50;    // 0.25  inches × 200 (centre of row 12)
const HOLE_W      = 11;    // 0.055 inches × 200
const HOLE_H      = 25;    // 0.125 inches × 200
const DECK_GAP    = 20;    // gap between stacked cards
const FIDUCIAL_SIZE = 24;  // px side of fiducial square
const FIDUCIAL_MARGIN = 8; // px inset from edge of deck image

// Row index → Y centre of that row
function rowY(row: Row): number;

// Column index (1-based) → X centre of that column
function colX(col: number): number;

// Returns {x, y} of the top-left corner of a hole rectangle
function holeRect(col: number, row: Row): { x: number; y: number; w: number; h: number };

// Fiducial positions within the full deck image (not per card)
function fiducialPositions(deckHeight: number): { tl: Point; tr: Point; bl: Point; br: Point };

// Row order top-to-bottom on a physical card
const ROW_ORDER: readonly Row[] = [12, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
```

### `src/lib/render.ts`

```typescript
// Accepts an optional canvas factory for Node.js (injected by tests)
type CanvasFactory = () => { canvas: CanvasLike; ctx: CanvasRenderingContext2DLike };

function renderDeck(
  cards: Card[],
  canvasFactory?: CanvasFactory
): HTMLCanvasElement | OffscreenCanvas;

// Also exported for convenience:
function renderDeckToDataURL(cards: Card[], canvasFactory?: CanvasFactory): string;
function renderDeckToBlob(cards: Card[], canvasFactory?: CanvasFactory): Promise<Blob>;
```

**Rendering order**:
1. Create canvas sized to `CARD_WIDTH × (n × CARD_HEIGHT + (n-1) × DECK_GAP + 2 × FIDUCIAL_MARGIN)`.
2. Fill background (white in light theme; renderer always uses white for image portability).
3. Draw fiducial markers at the four corners of the deck image.
4. Write version tag: a 4-pixel-wide, 1-pixel-high stripe at y=0, x=0 encoding the version as a known bit pattern in RGBA values (readable before full decode).
5. For each card: draw card face (cream background, corner clip), holes, printed characters, separator rule between cols 72 and 73.

### `src/lib/decodeImage.ts`

```typescript
// Browser entry point
async function decodeImageFile(blob: Blob): Promise<string>;

// Headless / Node entry point (also used by browser internally)
function decodePixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): string;

// Thrown when no valid deck structure is found
class InvalidDeckError extends Error {}

// Thrown when the version tag is unrecognised
class UnknownVersionError extends Error {}
```

**Decode pipeline** (inside `decodePixels`):
1. Read version tag from y=0 stripe; throw `UnknownVersionError` if unrecognised.
2. Scan for fiducial markers (look for large dark squares near corners); if fewer than 3 found, throw `InvalidDeckError`.
3. Compute affine transform mapping found corners to canonical corners.
4. Apply transform to canonical hole centres; sample brightness; threshold at 128.
5. Reconstruct `ColumnPunches` for each column of each card.
6. Decode seq nums from cols 73–80; sort; check for gaps (emit warning string in result).
7. Decode text from cols 1–72; trim trailing blank cols on final card only.
8. Return reconstructed message string (warnings prepended as a structured field if needed).

### UI Components

| Component | Props (key) | Responsibility |
|---|---|---|
| `Card` | `card: Card`, `scale?: number`, `onHoleClick?` | Renders a single card as a scaled canvas or SVG overlay |
| `Keypunch` | `cards: Card[]`, `animating: boolean` | Wraps `Card`; drives hole-by-hole animation via spring |
| `Reader` | `cards: Card[]`, `onDone: () => void` | Column-by-column decode animation with `TapeReels` |
| `TapeReels` | `spinning: boolean` | CSS rotation animation; illustrative only |
| `HoleTooltip` | `col: number`, `row?: Row`, `char: string` | Popover with Hollerith explanation sourced from `hollerith.ts` |
| `BottomSheet` | `open: boolean`, `onClose: () => void` | Slide-up sheet; share panel or tooltip host |
| `TabBar` | `active: Page` | Fixed bottom nav for mobile |
| `SegmentedControl` | `active: Page`, `onChange` | Top nav for desktop |

---

## Data Models

### Core types (all in `src/lib/`)

```typescript
// Row positions on a card (top to bottom: 12, 11, 0, 1..9)
type Row = 12 | 11 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

// A column's punch state
type ColumnPunches = ReadonlySet<Row>;

// A single punch card
interface Card {
  columns: ColumnPunches[]; // length = 80
  seqNum: string;           // "PNCH0001" through "PNCH0010"
}

// Return type of sanitise()
interface SanitiseResult {
  text: string;      // uppercased, only Supported_Characters remain
  dropped: string[]; // original characters that were removed
}

// Structured decode result (internal)
interface DecodeResult {
  message: string;
  warnings: DecodeWarning[];
}

type DecodeWarning =
  | { type: 'missing-card';  seqNum: string }
  | { type: 'out-of-order';  seqNum: string }
  | { type: 'unreadable-col'; card: number; col: number };
```

### UI state (React, not shared with lib)

```typescript
// Compose page state
interface ComposeState {
  rawInput: string;          // what the user typed
  sanitised: SanitiseResult; // derived from rawInput
  cards: Card[];             // derived from sanitised.text
  isAnimating: boolean;
  shareOpen: boolean;
}

// Decode page state
interface DecodeState {
  status: 'idle' | 'loading' | 'animating' | 'done' | 'error';
  message: string;
  warnings: DecodeWarning[];
  errorMessage?: string;
}
```

### Image format versioning

| Field | Location | Value (v1) |
|---|---|---|
| Version tag | Pixels at y=0, x=0..3 | R=0x50 ('P'), G=0x4E ('N'), B=0x43 ('C'), A=0x01 (version 1) |
| Fiducials | Corners of deck image | 24×24 black squares, 8 px inset |

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Hollerith round-trip

*For any* string composed of Supported_Characters that does not end in a space, `decodeCol(encodeChar(ch))` returns `ch` for every individual character, and `sanitise(s).text` decoded column-by-column returns `s.toUpperCase()` exactly.

**Validates: Requirements 2.1, 2.2, 2.3, 8.2**

### Property 2: Whitespace and invalid input rejection

*For any* string composed entirely of whitespace or characters not in the Supported_Characters set, `sanitise(input).text` is the empty string and every original character appears in `sanitise(input).dropped` (accounting for lowercase-to-uppercase conversion of letters).

**Validates: Requirements 1.4, 1.5, 2.3**

### Property 3: Deck column layout invariant

*For any* sanitised message of length 1–720, `buildDeck(message)` produces a deck where every card has exactly 80 `ColumnPunches` entries, columns 1–72 carry the message characters (padded with the blank set), and columns 73–80 encode the sequence number characters exactly.

**Validates: Requirements 1.6, 2.4, 8.4, 8.6**

### Property 4: Sequence number ordering and uniqueness

*For any* message that spans N cards (1 ≤ N ≤ 10), `buildDeck` returns exactly N cards whose sequence numbers are `PNCH0001` … `PNCHNN` in order, with no duplicates.

**Validates: Requirements 2.4, 4.10**

### Property 5: Full encode–decode round-trip

*For any* string of Supported_Characters (uppercased, length 1–720) that does not end in a space, the pipeline `sanitise → buildDeck → renderDeck → decodePixels` returns the original string exactly.

**Validates: Requirements 8.2, 8.3**

### Property 6: Image round-trip survives resize and JPEG compression

*For any* supported message (length 1–720, no trailing space), after rendering the deck and then scaling the resulting image to between 50% and 150% of original size and re-encoding as JPEG at quality ≥ 0.7, `decodePixels` returns the original message string exactly.

**Validates: Requirements 4.3, 8.3**

### Property 7: Trailing blank trimming — final card only

*For any* message that does not end in a space, `buildDeck` followed by `decodePixels` returns the message unchanged. For any message that ends in one or more spaces but is not the final card of the deck, those trailing spaces are preserved; only trailing blank columns on the final card are trimmed.

**Validates: Requirements 4.8, 8.6**

### Property 8: Unrecognised punch pattern yields null

*For any* `ColumnPunches` value that is not in the encoding table, `decodeCol` returns `null` and never throws.

**Validates: Requirements 2.6, 4.6**

---

## Error Handling

| Scenario | Module | Behaviour |
|---|---|---|
| Input > 720 chars | `deck.ts` | `buildDeck` throws `RangeError`; UI clamps input at 720 and shows limit message |
| Unsupported character | `hollerith.ts` | `sanitise` removes it and reports in `dropped[]`; `encodeChar` throws `TypeError` |
| No fiducials found | `decodeImage.ts` | Throws `InvalidDeckError`; UI shows "This doesn't look like a Punchline deck" |
| Unrecognised version tag | `decodeImage.ts` | Throws `UnknownVersionError`; UI shows "made by a newer version" message |
| Unreadable column | `decodeImage.ts` | Marks column in `warnings`; decode continues |
| Missing / out-of-order card | `decodeImage.ts` | Adds warning to `warnings`; assembles partial message from available cards |
| `encodeChar` called with unsupported char | `hollerith.ts` | Throws `TypeError`; callers must sanitise first |
| Web Share API unavailable | `Compose.tsx` | Falls back to programmatic download |
| Canvas not available (Node test) | `render.ts` | Caller must inject `canvasFactory`; throws if neither browser canvas nor factory is available |

All errors that reach the UI are caught at the page level and mapped to user-friendly messages. No raw `Error.message` strings are shown to the user.

---

## Testing Strategy

### Dual approach

Unit tests cover specific examples and edge cases; property-based tests (via **fast-check**) verify universal invariants across randomly generated inputs. The two are complementary: unit tests pin correct behaviour for every row in the encoding table; property tests catch regressions across the full input space.

### Unit tests (`tests/deck.test.ts`, `tests/hollerith.test.ts`)

- One test per encoding table entry (all 46 Supported_Characters).
- Blank column encodes to space and vice-versa.
- Sequence number format and boundary: card 1 = `PNCH0001`, card 10 = `PNCH0010`.
- 72/80-column boundary: character at col 72 goes to message; character at col 73 starts the seq num.
- Trailing spaces: non-final card trailing spaces are preserved; final card trailing spaces are trimmed.
- `decodeCol` returns `null` for every impossible punch pattern tested.
- `sanitise` correctly lowercases A–Z, removes emoji, removes accented characters, and reports them in `dropped`.

### Property-based tests (`tests/hollerith.test.ts`, `tests/imageRoundTrip.test.ts`)

The property-based testing library is **fast-check** (already in the stack per `tech.md`).

Each property test runs a minimum of **100 iterations**. Each test is tagged with a comment:

```typescript
// Feature: punchline-mvp, Property N: <property text>
```

| Test file | fast-check generator | Property validated |
|---|---|---|
| `hollerith.test.ts` | `fc.stringOf(fc.constantFrom(...SUPPORTED_CHARS))` | Property 1 |
| `hollerith.test.ts` | `fc.string()` filtered to whitespace/unsupported | Property 2 |
| `deck.test.ts` | `fc.string({ minLength: 1, maxLength: 720 })` of supported chars | Properties 3, 4, 7 |
| `hollerith.test.ts` | arbitrary `Set<Row>` not in table | Property 8 |
| `imageRoundTrip.test.ts` | supported string, 1–720 chars, no trailing space | Properties 5, 6 |

### Image round-trip test (`tests/imageRoundTrip.test.ts`)

Runs in Node via Vitest. Uses `@napi-rs/canvas` (devDependency) injected as the canvas factory.

```typescript
// Feature: punchline-mvp, Property 5: Full encode–decode round-trip
// Feature: punchline-mvp, Property 6: Image round-trip survives resize and JPEG
```

The test:
1. Generates a random supported message via fast-check.
2. Calls `buildDeck(sanitise(msg).text)`.
3. Calls `renderDeck(cards, napiCanvasFactory)` to get pixel data.
4. Calls `decodePixels(pixels, width, height)` and asserts equality.
5. Repeats with the image scaled to 0.5× and 1.5× and JPEG-compressed at quality 0.7.

### Smoke test (`tests/render.test.ts`)

Verifies that `@napi-rs/canvas` can render a deck and return a non-empty `Uint8ClampedArray`, confirming the Node canvas pipeline is wired correctly. Single execution (not a property test).

### Accessibility testing

Manual testing with VoiceOver (macOS) and keyboard-only navigation before submission. Automated: Vitest + jsdom does not cover screen reader output; the accessibility criteria are verified manually.
