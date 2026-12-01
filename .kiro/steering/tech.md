# Tech

## Stack
- **Vite + React + TypeScript** (strict mode)
- **Plain CSS** (CSS modules or one global stylesheet with CSS variables). No heavy UI framework.
- **Framer Motion** for UI animation (optional; CSS animations are fine)
- **HTML Canvas** to render card images and read pixels when decoding
- **Vitest** for unit tests, **fast-check** for property-based tests
- Deploy as a static site (Vercel or Netlify). No backend.

## Punch card encoding (authentic 029-style Hollerith code)
A card has **80 columns** and **12 rows**. Top to bottom, the rows are: `12, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9`.
Each column holds one character. A blank column (no holes) is a space.

| Characters | Punches |
|---|---|
| `0`–`9` | single punch in that digit's row |
| `A`–`I` | 12 + 1…9 |
| `J`–`R` | 11 + 1…9 |
| `S`–`Z` | 0 + 2…9 |
| `&` | 12 |
| `-` | 11 |
| `/` | 0-1 |
| `.` | 12-3-8 |
| `(` | 12-5-8 |
| `+` | 12-6-8 |
| `!` | 11-2-8 |
| `$` | 11-3-8 |
| `*` | 11-4-8 |
| `)` | 11-5-8 |
| `;` | 11-6-8 |
| `,` | 0-3-8 |
| `%` | 0-4-8 |
| `?` | 0-7-8 |
| `:` | 2-8 |
| `#` | 3-8 |
| `@` | 4-8 |
| `'` | 5-8 |
| `=` | 6-8 |
| `"` | 7-8 |

Rules:
- Lowercase is converted to uppercase (cards had no lowercase). Tell the user this kindly; it's a teaching moment.
- Characters not in the table (emoji, accents, etc.) are removed, and the UI shows which ones were dropped.
- The encoding table lives in ONE module and is the single source of truth for encoding, decoding, and the explanations.

## Card layout conventions
- Columns 1–72 hold message text; columns 73–80 hold a sequence number (e.g. `PNCH0001`), just as real decks used columns 73–80 for sequencing.
- Max deck size for MVP: 10 cards (720 characters).
- The characters are printed along the card's top edge, like a real keypunch did.
- The top-left corner is cut off (real cards had this, so operators could spot upside-down cards).

## Image format (for sharing and decoding)
We generate the image, so we control its exact geometry and that makes decoding reliable.
- Use real card proportions: 7⅜" × 3¼". At 200 px/inch a card is **1475 × 650 px**.
- Real dimensions to reuse at that scale: column pitch 0.087" (17.4 px); first column center 0.251" from the left edge; row pitch 0.25" (50 px); row 12 center 0.25" from the top; rectangular hole 0.055" × 0.125" (≈11 × 25 px).
- A deck image stacks cards vertically with a fixed gap.
- Add **high-contrast fiducial markers** (e.g. small squares or dots) at the image corners so the decoder can find and scale the grid even if the image was resized or JPEG-compressed by a messaging app.
- The decoder samples the center of every hole position and classifies it as punched or not with a brightness threshold. It must tolerate resizing and moderate JPEG compression.
- Version tag: include a tiny marker or header field so future formats can change safely.

## Testing (important for judging: "property-based testing")
- **Round-trip property (fast-check):** for any string made of supported characters, `decode(encode(s))` returns `s` exactly (after uppercasing).
- **Image round-trip property:** for any supported message up to the deck limit, `decodeImage(renderDeck(encode(s)))` returns `s`, including after the image is scaled to 50%–150% and re-encoded as JPEG at quality ≥ 0.7.
- Unit tests for every row in the encoding table, blank columns, sequence numbers, and the 72/80-column boundary.

## Quality bar
- Lighthouse-friendly: fast load, accessible (labels, keyboard navigation, sufficient contrast, alt text on card images).
- No console errors. Strict TypeScript, no `any`.

## UI verification (after any UI or layout change)
After any UI or layout change, open http://localhost:5173 with the Playwright browser, take screenshots at desktop (1440x900) and mobile (390x844) sizes, and check for overlapping tiles, cut-off content and console errors before marking a task done.

## Credit budget
Keep explanations short, avoid re-reading files you've already read, batch related edits together, don't re-run the full test suite after every small change (run it once at the end of a step), and only take Playwright screenshots once at the end of each step. If a fix fails twice, stop and ask me instead of retrying.
