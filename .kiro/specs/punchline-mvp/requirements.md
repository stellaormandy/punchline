# Requirements Document

## Introduction

Punchline is a browser-based application that converts typed messages into 1960s-style 80-column punch cards. The user types a message, watches it get punched hole by hole, downloads or shares the resulting card-deck PNG, and a friend who receives the image can upload it and watch the app decode the message column by column like an early card reader. Along the way, the app teaches how data used to be physically stored.

This MVP covers five core user flows: (1) Compose → Punch, (2) Share, (3) Upload → Decode, (4) Tap-to-Learn, and (5) Then vs Now. Everything runs client-side in the browser; there are no accounts and no backend. The scope is sized for one solo builder over 3 days; all stretch goals are out of scope.

## Glossary

- **Punchline**: the application as a whole.
- **Punch_Card**: a virtual 80-column × 12-row card rendered on an HTML Canvas, encoding up to 72 characters of message text plus an 8-character sequence number.
- **Deck**: one or more Punch_Cards (maximum 10) representing a single message, stacked vertically into a single PNG image.
- **Hollerith_Code**: the 029-style punch encoding: a mapping between supported characters and hole patterns (rows 12, 11, 0–9) within a column.
- **Column**: one of the 80 vertical character positions on a Punch_Card; columns 1–72 hold message text, columns 73–80 hold the Sequence_Number.
- **Row**: one of the 12 horizontal punch positions on a Punch_Card, ordered top to bottom: 12, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9.
- **Sequence_Number**: the 8-character string placed in columns 73–80 of each Punch_Card (e.g. `PNCH0001`), identifying card order within a Deck.
- **Supported_Character**: any character with an entry in the Hollerith_Code table: digits 0–9, letters A–Z, and the special characters `& - / . ( + ! $ * ) ; , % ? : # @ ' = "`.
- **Fiducial_Marker**: a high-contrast square or dot rendered at the corners of a Deck image so the Decoder can locate and scale the hole grid.
- **Version_Tag**: a small marker or header field embedded in the Deck image identifying the image format version.
- **Encoder**: the `src/lib/hollerith.ts` module that maps characters to punch patterns; the single source of truth for encoding, decoding, and explanations.
- **Deck_Builder**: the `src/lib/deck.ts` module that splits a message into Punch_Cards with text in columns 1–72 and the Sequence_Number in columns 73–80.
- **Renderer**: the `src/lib/render.ts` module that draws a Deck onto an HTML Canvas and exports it as PNG.
- **Decoder**: the `src/lib/decodeImage.ts` module that reads a Deck image and reconstructs the message.
- **Compose_Flow**: the UI page where the user types a message and watches it punched into a Deck.
- **Decode_Flow**: the UI page where the user uploads a Deck image and watches the message read out column by column.
- **Tap_to_Learn**: the interactive feature where the user taps a hole or column and sees its Hollerith meaning (e.g. "Row 12 + Row 1 = A").
- **Then_vs_Now**: the post-decode comparison of 1960s storage effort versus today.
- **Reduced_Motion**: the user's OS/browser setting `prefers-reduced-motion`, which the app must respect by minimizing animation.

## Requirements

### Requirement 1: Message Composition and Punching

**User Story:** As a curious person, I want to type a message and watch it get punched into 1960s-style punch cards, so that I can see and feel how data used to be stored.

#### Acceptance Criteria

1. WHEN the user types or edits a message in the Compose_Flow, THE Punchline SHALL update the composed Punch_Card preview and display the number of cards the message requires.
2. WHILE a message is being punched, THE Punchline SHALL animate the holes appearing one by one on the Punch_Card preview, in a keypunch-like cadence.
3. WHEN the user submits a message longer than 720 characters, THE Punchline SHALL display a clear limit message and accept at most 720 characters (10 cards × 72 text columns).
4. THE Punchline SHALL convert all lowercase letters to uppercase before punching, and WHEN conversion occurs, THE Punchline SHALL display a friendly notice explaining that 1960s punch cards had no lowercase, framed as a teaching moment.
5. WHEN the message contains characters that are not Supported_Characters, THE Punchline SHALL remove those characters and display exactly which characters were dropped.
6. WHEN a message requires more than one card, THE Punchline SHALL punch the text into columns 1–72 of each Punch_Card and place the Sequence_Number (e.g. `PNCH0001`) in columns 73–80 of each card.
7. THE Punchline SHALL print the message characters along the top edge of each Punch_Card, and SHALL render the card with the classic cut top-left corner.
8. WHERE the user has enabled Reduced_Motion, THE Punchline SHALL show the punched card without the hole-by-hole animation.

### Requirement 2: Hollerith Encoding and Decoding

**User Story:** As a developer, I want a single, authentic 029-style Hollerith encoder/decoder module, so that encoding, decoding, and explanations all come from one source of truth.

#### Acceptance Criteria

1. THE Encoder SHALL represent each column as punches in rows 12, 11, 0–9 according to the 029-style Hollerith_Code table:
   - Digits `0`–`9`: a single punch in that digit's row.
   - Letters `A`–`I`: 12 + 1…9; `J`–`R`: 11 + 1…9; `S`–`Z`: 0 + 2…9.
   - Special characters: `&` (12), `-` (11), `/` (0-1), `.` (12-3-8), `(` (12-5-8), `+` (12-6-8), `!` (11-2-8), `$` (11-3-8), `*` (11-4-8), `)` (11-5-8), `;` (11-6-8), `,` (0-3-8), `%` (0-4-8), `?` (0-7-8), `:` (2-8), `#` (3-8), `@` (4-8), `'` (5-8), `=` (6-8), `"` (7-8).
2. THE Encoder SHALL be implemented as the single module `src/lib/hollerith.ts`, and all other code SHALL consume this module rather than duplicating the encoding rules.
3. THE Encoder SHALL encode a blank column (no holes) as a space character.
4. THE Deck_Builder SHALL place message text in columns 1–72 and the Sequence_Number in columns 73–80 of each Punch_Card.
5. THE Decoder SHALL reconstruct the original message from decoded Punch_Cards, using only the Encoder module's table.
6. WHEN a column contains a punch pattern that matches no Supported_Character, THE Decoder SHALL report that column as unreadable rather than guessing a character.

### Requirement 3: Deck Image Generation and Sharing

**User Story:** As a person who just punched a message, I want to download or share a single PNG of my full card deck, so that I can send it to a friend.

#### Acceptance Criteria

1. WHEN the user requests a share, THE Renderer SHALL produce a single PNG image containing all Punch_Cards in the Deck stacked vertically with a fixed gap between cards.
2. THE Renderer SHALL draw each Punch_Card at real proportions: 7⅜" × 3¼", rendered at 200 px/inch as 1475 × 650 px, with column pitch 0.087" (17.4 px), first column center 0.251" from the left edge, row pitch 0.25" (50 px), row 12 center 0.25" from the top edge, and rectangular holes of 0.055" × 0.125" (approximately 11 × 25 px).
3. THE Renderer SHALL place high-contrast Fiducial_Markers at the four corners of the Deck image.
4. THE Renderer SHALL embed a Version_Tag in the Deck image identifying the image format version.
5. WHEN the user chooses download, THE Punchline SHALL save the Deck PNG to the user's device with a sensible filename.
6. WHERE the browser supports the Web Share API, THE Punchline SHALL offer native sharing of the Deck image; WHERE the API is unavailable, THE Punchline SHALL fall back to download.
7. THE Punchline SHALL display the Deck image preview before sharing, including descriptive alt text (e.g. "Punch card deck containing a 3-card message").

### Requirement 4: Deck Image Decoding

**User Story:** As a friend who received a card-deck image, I want to upload the PNG and watch it decode, so that I can read the original message the way early card readers worked.

#### Acceptance Criteria

1. WHEN the user uploads a Deck image in the Decode_Flow, THE Decoder SHALL locate the card grid using the Fiducial_Markers and scale the hole positions accordingly.
2. THE Decoder SHALL classify each hole position as punched or not by sampling the brightness at the hole center against a threshold.
3. THE Decoder SHALL successfully decode Deck images that have been resized to between 50% and 150% of original scale and re-encoded as JPEG at quality 0.7 or higher.
4. WHEN the Deck image carries a Version_Tag the Decoder does not recognize, THE Decoder SHALL display a message explaining the image was made by a newer version of the format.
5. WHILE a Deck is being decoded, THE Punchline SHALL animate the reading column by column, with characters typing out one at a time and tape reels spinning in the reader UI.
6. WHEN a column contains an unreadable punch pattern, THE Decoder SHALL mark that position visibly in the output rather than halting the decode.
7. WHERE the user has enabled Reduced_Motion, THE Punchline SHALL present the decoded message without the column-by-column animation and without the spinning tape reels.
8. WHEN reconstructing the message from decoded Punch_Cards, THE Decoder SHALL trim trailing blank columns from the final card only, so that messages that do not end in a space are recovered exactly.
9. WHEN the uploaded image contains no recognisable Fiducial_Markers or no valid Deck structure, THE Decoder SHALL display a friendly error message ("This doesn't look like a Punchline deck") and SHALL NOT attempt to decode pixel data as card content.
10. THE Decoder SHALL read the Sequence_Number in columns 73–80 of each decoded card to determine card order and SHALL assemble the message in Sequence_Number order, not upload order.
11. WHEN the Decoder detects a gap in the Sequence_Numbers (a missing card) or cards presented out of order, THE Decoder SHALL display a warning identifying which card is missing or out of order, and SHALL assemble the partial message with the available cards.

### Requirement 5: Tap-to-Learn

**User Story:** As a curious learner, I want to tap any hole or column and see what it means, so that I understand how the Hollerith_Code works.

#### Acceptance Criteria

1. WHEN the user taps or clicks a punched hole, THE Punchline SHALL display an explanation of that hole's row and its role in the column's character (e.g. "Row 12 + Row 1 = A").
2. WHEN the user taps or clicks a column, THE Punchline SHALL display the character that column encodes and the punches that produce it.
3. WHERE the user activates slow-motion mode, THE Punchline SHALL step through decoding one column at a time with an explanation for each step, under user control.
4. THE Punchline SHALL source all explanations from the Encoder module's Hollerith_Code table, so the teaching content always matches the actual encoding.
5. THE Punchline SHALL make holes and columns reachable by keyboard navigation as well as tap/click.

### Requirement 6: Then vs Now

**User Story:** As a person who just decoded a message, I want a brief comparison of 1960s versus modern storage, so that I appreciate how much effort a single message once took.

#### Acceptance Criteria

1. WHEN a Deck finishes decoding, THE Punchline SHALL display a Then vs Now panel containing only values the app can compute from the decoded message: (a) number of cards used, (b) total characters in the message, (c) total holes punched, (d) byte count the message would occupy as UTF-8 text today.
2. THE Then vs Now panel SHALL NOT include invented statistics, unverifiable historical claims, or hard-coded averages. All historical explanatory text SHALL be sourced from a hand-written, version-controlled content file (e.g. `src/lib/thenVsNowContent.ts`) and SHALL be kept brief.
3. THE Then vs Now content SHALL use friendly, plain language and SHALL avoid third-party trademarks, referring to "1960s punch cards" or "80-column punch cards".
4. THE Punchline SHALL keep the Then vs Now panel brief (a short, readable summary, not a long article).

### Requirement 7: Technical Constraints

**User Story:** As the solo developer, I want the build grounded in the agreed stack and quality bar, so that the MVP stays achievable in 3 days and judges well.

#### Acceptance Criteria

1. THE Punchline SHALL be built with Vite, React, and TypeScript in strict mode, with no `any` types.
2. THE Punchline SHALL use plain CSS (CSS modules or a single global stylesheet with CSS variables) and HTML Canvas, with Framer Motion as an optional animation layer.
3. THE Punchline SHALL run entirely in the browser with no backend and deploy as a static site (Vercel or Netlify).
4. THE Punchline SHALL respect `prefers-reduced-motion` across all animated UI.
5. THE Punchline SHALL meet accessibility basics: labeled controls, keyboard navigation, sufficient contrast, and alt text on card images.
6. THE Punchline SHALL run without console errors.
7. THE Punchline SHALL contain no third-party trademarks (no "IBM" or any company name or logo) in the UI, assets, or demo, and SHALL use only original or properly licensed assets.
8. THE Punchline UI SHALL look and feel like a polished modern iOS-style app while the content is 1960s tape and punch-card computing. Specifically:
9. **Typography:** THE Punchline SHALL use a system font stack (`system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`) for all UI text. No Apple-proprietary fonts shall be bundled. Card text (the printed characters along the top of a Punch_Card) SHALL use a monospace system font only.
10. **Layout:** THE Punchline SHALL use large bold page titles, rounded inset-grouped card surfaces on a soft off-white background, and generous whitespace.
11. **Navigation:** On mobile, THE Punchline SHALL show a bottom tab bar with three destinations: Punch, Decode, and Learn. On desktop, THE Punchline SHALL show a top segmented control instead.
12. **Surfaces:** THE Punchline SHALL use frosted-glass navigation bars and headers (`backdrop-filter: blur`) and bottom sheets that slide up for Tap-to-Learn explanations and the share panel.
13. **Motion:** Animations SHALL be spring-based, with subtle press/scale feedback on interactive elements. Animations SHALL be smooth and not jittery. THE Punchline SHALL respect `prefers-reduced-motion` across all animated UI.
14. **Icons:** THE Punchline SHALL use Lucide icons (MIT-licensed). No Apple icons, SF Symbols, or any proprietary icon set shall be used.
15. **Illustrations:** Retro machinery (tape reels, card reader, keypunch) SHALL be drawn as flat, minimal vector illustrations that match the modern style, not realistic or gritty.
16. **Cards:** Cream/manila punch cards with crisp dark holes are the one "vintage" visual element and the visual hero of the app.
17. **Color scheme:** THE Punchline SHALL support both light mode and dark mode.
18. THE Punchline SHALL work well on phone and desktop layouts (responsive).
19. THE Renderer and Decoder SHALL be implemented so that render and decode tests can run in Node.js via Vitest without a browser. The app SHALL use `@napi-rs/canvas` (or equivalent Node-compatible Canvas API) for server-side rendering in tests, OR the Decoder SHALL expose a pixel-array interface so the image round-trip property test can be driven from raw pixel data without a browser canvas.

### Requirement 8: Property-Based and Unit Testing

**User Story:** As the solo developer, I want round-trip and encoding tests to be first-class requirements, so that the encoding and image pipeline are provably correct.

#### Acceptance Criteria

1. THE Punchline test suite SHALL be written with Vitest and fast-check.
2. FOR ALL strings composed of Supported_Characters that do not end in a space, `decode(encode(s))` SHALL return `s` exactly (after input is uppercased).
3. FOR ALL supported messages up to the 10-card deck limit that do not end in a space, `decodeImage(renderDeck(encode(s)))` SHALL return `s`, including after the image is scaled to between 50% and 150% and re-encoded as JPEG at quality 0.7 or higher, and these tests SHALL run in Node.js via Vitest without requiring a browser or DOM.
4. THE test suite SHALL include unit tests for every entry in the Hollerith_Code table, blank columns, Sequence_Numbers, and the 72/80-column boundary.
5. THE test suite SHALL run in a single execution (no watch mode) via `vitest --run`.
6. THE test suite SHALL include a unit test that confirms trailing spaces on non-final cards are preserved, and trailing spaces on the final card are trimmed.
7. THE test suite SHALL verify that `@napi-rs/canvas` (or the chosen Node canvas shim) can render a Deck and return pixel data that the Decoder can read, as the basis for the image round-trip property test.
