 # Requirements Document

## Introduction

Punchline Room redesigns the Punchline app's navigation as a single "computer room" scene. Instead of a bottom tab bar and top segmented control, the user sees flat, playful machine illustrations ("stations") arranged in one scene that scales to fit the screen, and clicks a machine to zoom into it. Each station maps to an existing capability: a keypunch for composing and punching a message into a deck, a card reader for decoding a friend's deck image, a card stack for browsing saved decks, tape drives for persistence, a printer for showing a decoded message, and a sorter for ordering the stack.

This feature is a navigation and presentation layer. It reuses the existing encoding, deck, geometry, rendering, and decoding logic unchanged, and it reuses the existing Compose (Punch) flow, Card component, Keypunch animation, bottom sheet, and tap-to-learn tooltip. The decode user interface does not yet exist: the Decode and Learn pages from the earlier punchline-mvp spec were only placeholders, so the Card_Reader_Station builds the full decode experience from scratch on top of the existing image-decoding library. This feature does not change the Hollerith encoding, the shared image format, or the existing automated test suite. The feature also fixes two display bugs in the punch card rendering and adds localStorage persistence shared between the card stack and the tape drives.

This experience always uses a light theme and ignores the operating system dark-mode preference, overriding the app-wide light-and-dark-mode direction for this feature only.

The Room layout is a free arrangement of nine Station_Tiles positioned by fractional rectangles of the Room, replacing the earlier equal-gap bento grid. Two new Stations are added, the Tape_Storage_Station and the Card_Output_Station, and the former center "title" tile becomes the CPU_Station, which carries the "punchline" wordmark. Each Station renders a flat, hand-authored Machine_Illustration, and thin grey Data_Flow_Arrows show the connections between Stations. The Home_View is one inline SVG scene with a fixed viewBox that contains every Machine_Illustration, every Station name label, and every Data_Flow_Arrow, scaled to fit the screen and centered, so machines and arrows can never drift apart; the home view does not pan or zoom.

## Glossary

- **Room**: The single scene that contains all stations and serves as the app's primary navigation surface.
- **Home_Scene**: The one inline-SVG element with a fixed viewBox that renders the whole Room as the Home_View, containing every Machine_Illustration, every Station name label, and every Data_Flow_Arrow positioned from the Station_Rects, and that scales to fit the screen with preserveAspectRatio "xMidYMid meet" so the scene is centered and never clipped.
- **Station**: An interactive machine illustration placed in the Room that, when opened, exposes the controls for one capability (Keypunch, Card_Reader, Card_Stack, Tape_Drive, Tape_Storage, Printer, Sorter, Card_Output, CPU).
- **Room_Layout**: The free arrangement of the nine Station_Tiles in the Room, in which each Station_Tile is positioned and sized by a fractional rectangle of the Room rather than by a uniform or equal-gap grid.
- **Station_Rect**: The rectangle that defines a Station_Tile's position and size, expressed as four fractions of the Room in the range 0 to 1, where x and y are the top-left corner and w and h are the width and height, each measured as a fraction of the Room's width or height.
- **Station_Tile**: A boxless region of the Room whose position and size are given entirely by its Station_Rect, having no visible outline, border, card background, or shadow rectangle, that contains exactly one Machine_Illustration sitting directly on the dot-grid background and that Station's name shown below the Machine_Illustration, and whose Station_Rect also defines the invisible click, tap, and keyboard-focus hit area.
- **Focus_Ring**: The subtle visible outline shown around a Station only while that Station has keyboard focus under the `:focus-visible` condition, and not shown on mouse hover or mouse click.
- **Machine_Illustration**: The flat, simplified, hand-authored inline-SVG illustration of a real 1960s machine rendered inside a Station_Tile, following the Machine_Palette, containing no fine detail, gradients, logos, brand names, or model numbers, and exposing its animatable parts as separate SVG groups.
- **Machine_Palette**: The fixed color set for Machine_Illustrations, consisting of cool grey #CAD1D8, cream #F8F7F2, charcoal #545454, near-black #1B1A18, tan #E4CFB4, mid grey #B4B4B4, and signature blue #1D49A7, with punch cards rendered in tan or cream.
- **Data_Flow_Arrow**: A thin, light grey static arrow path drawn inside the Home_Scene from the edge of one Station's Station_Rect to the edge of another that indicates how data moves between them, drawn as a straight or single-elbow line with a small attached arrowhead, always visible in the Home_View.
- **CPU_Station**: The center Station, labelled "CPU", that carries the "punchline" wordmark, replacing the earlier center "title" tile, and that renders no directional arrow hint labels.
- **E2E_Layout_Check**: A Playwright end-to-end check that loads the running application and, at the Home_View and at each focused Station, reads the real on-screen bounding boxes of every Machine_Illustration, every Station name label, and every Data_Flow_Arrow to verify non-overlap, visibility, and arrow-endpoint adjacency, as required by the UI-verification steering rule in tech.md.
- **Focus_Mode**: The zoomed-in state of a single Station opened from the Home_View, in which that Station's Machine_Illustration, label, and controls are shown, from which the user returns to the Home_View.
- **Keypunch_Station**: The Station that reuses the existing Compose flow to type a message and punch a new Deck.
- **Card_Reader_Station**: The Station that provides a newly built decode experience to upload and decode a friend's Deck image, using the existing image-decoding library.
- **Card_Output_Station**: The Station representing the card reader's punch side, where newly created Decks come out.
- **Tape_Storage_Station**: The Station that represents the rack of saved tape reels and is the visual home of the persisted Saved_Decks.
- **Reader_Illustration**: The flat, minimal card-reader machine illustration shown at the Card_Reader_Station during decoding.
- **Tape_Reels**: The two spinning reel graphics shown at the Card_Reader_Station while a Deck image is being decoded.
- **Then_Vs_Now_View**: The comparison panel shown after a successful decode that contrasts 1960s punch-card effort with present-day messaging, built from the existing comparison content.
- **Card_Stack_Station**: The Station that displays Saved_Decks as a browsable stack of decks to be sorted, printed, stored, sent, or deleted.
- **Tape_Drive_Station**: The Station rendered as a tall cabinet that reads and writes tapes and represents persistence of Saved_Decks.
- **Printer_Station**: The Station that prints a decoded message line by line on a paper strip.
- **Sorter_Station**: The Station that reorders the Saved_Decks in the Card_Stack_Station.
- **Deck**: A set of one to ten punch cards produced from a message, following the existing deck rules (columns 1-72 message text, columns 73-80 sequence number, maximum 720 characters).
- **Saved_Deck**: A Deck persisted in browser localStorage, including its message, cards, creation timestamp, and Deck_Origin.
- **Deck_Origin**: The recorded source of a Saved_Deck, having the value "created" when the Deck was punched by the user at the Keypunch_Station or the value "received" when the Deck was decoded from a friend's image at the Card_Reader_Station.
- **Saved_Decks_Store**: The browser localStorage collection that holds all Saved_Decks, including both "created" and "received" Decks, and is the single shared source of Saved_Decks for the Card_Stack_Station and the Tape_Drive_Station.
- **Home_View**: The default Room view, in which the Home_Scene is rendered scaled to fit the screen and centered, showing every Station, every Station name label, and every Data_Flow_Arrow at once, and that does not pan or zoom.
- **Back_To_Room_Control**: A visually hidden control, available to keyboard and screen-reader users, that returns the view from Focus_Mode to the Home_View.
- **Reduced_Motion_Mode**: The state in which the browser reports the `prefers-reduced-motion: reduce` preference.
- **System**: The Punchline Room feature as a whole.
- **Card_Renderer**: The existing component and logic that renders an 80-column by 12-row punch card and its printed text.
- **Row_12**: The topmost punch row of a punch card.
- **Top_Margin**: The blank area of a punch card above Row_12 where printed characters belong.

## Requirements

### Requirement 1: Room scene and Home_View

**User Story:** As a curious visitor, I want to see the whole computer room at once, so that I can understand the machines and how they connect before choosing one.

#### Acceptance Criteria

1. THE System SHALL render the Home_View as one Home_Scene inline-SVG element with a single fixed viewBox.
2. THE System SHALL lay out the Stations as a Room_Layout of nine Station_Tiles, one each for the Tape_Drive_Station, the Tape_Storage_Station, the Printer_Station, the CPU_Station, the Card_Output_Station, the Card_Stack_Station, the Card_Reader_Station, the Keypunch_Station, and the Sorter_Station.
3. THE System SHALL position and size each Station_Tile solely from its Station_Rect, expressed as fractions of the Room, using the values: Tape_Drive_Station x 0.07, y 0.28, w 0.29, h 0.48; Tape_Storage_Station x 0.05, y 0.80, w 0.31, h 0.17; Printer_Station x 0.41, y 0.03, w 0.19, h 0.29; CPU_Station x 0.40, y 0.38, w 0.22, h 0.15; Card_Output_Station x 0.64, y 0.16, w 0.12, h 0.15; Card_Stack_Station x 0.80, y 0.07, w 0.12, h 0.29; Card_Reader_Station x 0.66, y 0.38, w 0.22, h 0.15; Keypunch_Station x 0.40, y 0.55, w 0.19, h 0.33; Sorter_Station x 0.66, y 0.59, w 0.22, h 0.21.
4. THE System SHALL render within the Home_Scene every Machine_Illustration, every Station name label, and every Data_Flow_Arrow, positioned from the Station_Rects.
5. THE System SHALL scale the Home_Scene to fit the screen with preserveAspectRatio "xMidYMid meet" so that the whole scene is centered and never clipped.
6. THE System SHALL render the Home_View without panning and without zooming, so that the Home_Scene only fits to the available space.
7. THE System SHALL render the Home_Scene on the white dot-grid background.
8. THE System SHALL render the CPU_Station with the "punchline" wordmark and the "CPU" label only and SHALL NOT render any directional arrow hint labels within the CPU_Station or elsewhere in the Room. (Supersedes the earlier requirement to display directional arrow hints.)
9. THE System SHALL render each Station as a boxless Station_Tile with no visible outline, border, card background, or shadow rectangle in either the Home_View or Focus_Mode, including the CPU_Station, so that each Machine_Illustration sits directly on the dot-grid background. (Supersedes the earlier requirement to draw each Station_Tile as a rounded-rectangle surface with a soft shadow.)
10. THE System SHALL define each Station_Tile's position and size entirely from its Station_Rect fractions of the Room, so that the Room_Layout is a free fractional arrangement rather than an equal-gap grid.
11. THE System SHALL lay out the Station_Tiles so that no two Station_Tiles overlap.
12. THE System SHALL lay out the Station_Tiles so that every Station_Tile lies entirely within the bounds of the Room.
13. THE System SHALL render each Machine_Illustration so that the illustration fills most of the area of its Station_Tile.
14. THE System SHALL display each Station name as plain text below the Machine_Illustration within its Station_Tile.
15. THE System SHALL size the click, tap, and keyboard-focus hit area of each Station equal to that Station's Station_Rect, whether or not a visible Station_Tile box is drawn.
16. WHILE a Station has keyboard focus under the `:focus-visible` condition, THE System SHALL display the Focus_Ring around that Station.
17. WHEN the user hovers or clicks a Station with a mouse, THE System SHALL NOT display the Focus_Ring.

### Requirement 2: Station focus and controls

**User Story:** As a visitor, I want clicking a machine to zoom in and show its controls, so that I can use one capability at a time without leaving the room.

#### Acceptance Criteria

1. WHEN the user clicks a Station in the Home_View, THE System SHALL smoothly zoom into Focus_Mode for that Station and open its controls.
2. WHEN the user presses the Enter key while a Station is focused in the Home_View, THE System SHALL smoothly zoom into Focus_Mode for that Station and open its controls.
3. WHEN the user clicks empty space while a Station is in Focus_Mode, THE System SHALL smoothly zoom back out to the Home_View.
4. WHEN the user presses the Escape key while a Station is in Focus_Mode, THE System SHALL smoothly zoom back out to the Home_View.
5. THE System SHALL provide the Back_To_Room_Control as a visually hidden control available to keyboard and screen-reader users.
6. WHEN the user activates the Back_To_Room_Control, THE System SHALL return the view to the Home_View.
7. WHILE Reduced_Motion_Mode is active, THE System SHALL switch between the Home_View and Focus_Mode instantly without a zoom animation.
8. THE System SHALL display at each Station a short "How it really worked" note describing the real 1960s machine in plain language.
9. THE System SHALL exclude third-party trademarks and company names from every "How it really worked" note.
10. WHILE a Station is in Focus_Mode, THE System SHALL keep that Station's Machine_Illustration and Station name label visible and intact.
11. WHILE a Station is in Focus_Mode, THE System SHALL present the focused view as the zoomed Machine_Illustration and Station name label, and SHALL NOT replace the Machine_Illustration with a shrunken scrolling text box.
12. WHILE a Station is in Focus_Mode, THE System SHALL render every Station name label without a scrollbar.
13. WHILE a Station is in Focus_Mode, THE System SHALL keep the Back_To_Room_Control reachable and SHALL NOT render a full-screen panel that hides the focused Station's Machine_Illustration.

### Requirement 3: Keyboard navigation

**User Story:** As a keyboard user, I want to move between stations and open them with the keyboard, so that I can use the experience without a pointer.

#### Acceptance Criteria

1. THE System SHALL allow the user to move focus between Stations using the Tab key.
2. WHEN the user presses the Enter key while a Station is focused, THE System SHALL open that Station into Focus_Mode.

### Requirement 4: Always-light theme

**User Story:** As a visitor, I want a consistent bright notebook-style look, so that the room feels like one cohesive playful space.

#### Acceptance Criteria

1. THE System SHALL render the Room using a light theme regardless of the operating system color-scheme preference.
2. WHILE the operating system requests a dark color scheme, THE System SHALL continue to render the Room using the light theme.
3. THE System SHALL render the Room background as a white surface with a subtle dot-grid pattern.
4. THE System SHALL render each Station as a flat, minimal Machine_Illustration sitting directly on the dot-grid background with no tile box behind the Machine_Illustration. (Supersedes the earlier requirement to render each Station as a Machine_Illustration with rounded shapes and soft shadows behind it.)
5. THE System SHALL render each Machine_Illustration as the visual hero of its area so that each machine dominates its region of the Room rather than appearing as a small icon.
6. THE System SHALL render each Station_Tile as boxless, with no visible outline, border, card background, or shadow rectangle, placing the Machine_Illustration directly on the dot-grid background. (Supersedes the earlier requirement to render each Station_Tile as a white or very light surface with a generous corner radius and a soft shadow.)

### Requirement 5: Keypunch station (compose and punch)

**User Story:** As a visitor, I want to type a message at the keypunch and watch it get punched into a deck, so that I can create a card deck to share.

#### Acceptance Criteria

1. WHEN the user opens the Keypunch_Station, THE System SHALL present the existing Compose flow for typing a message and punching a Deck.
2. THE Keypunch_Station SHALL produce Decks using the existing deck rules of columns 1 through 72 for message text and columns 73 through 80 for the sequence number.
3. THE Keypunch_Station SHALL limit a Deck to a maximum of 10 cards and a maximum of 720 characters.
4. WHEN a Deck is finished at the Keypunch_Station, THE System SHALL add that Deck to the Card_Stack_Station on top of the existing Saved_Decks.
5. WHEN a Deck is finished at the Keypunch_Station, THE System SHALL persist that Deck to the Saved_Decks_Store with a Deck_Origin of "created".

### Requirement 6: Card reader station (decode)

**User Story:** As a visitor, I want to upload a friend's deck image at the card reader and watch it decode column by column, so that I can read the message they sent and feel how an early card reader worked.

#### Acceptance Criteria

1. WHEN the user opens the Card_Reader_Station, THE System SHALL present a newly built decode interface for uploading and decoding a Deck image.
2. THE Card_Reader_Station SHALL provide a file input control that lets the user select a Deck image to decode.
3. WHEN the user drags a Deck image file onto the Card_Reader_Station, THE System SHALL accept the dropped file for decoding.
4. WHEN the user supplies a Deck image at the Card_Reader_Station, THE System SHALL decode the image using the existing image-decoding library in src/lib/decodeImage.ts.
5. WHILE a Deck image is being decoded and Reduced_Motion_Mode is not active, THE System SHALL display the Reader_Illustration with the Tape_Reels spinning.
6. WHILE Reduced_Motion_Mode is active, THE System SHALL display the Reader_Illustration without spinning the Tape_Reels.
7. WHILE decoding a Deck image and Reduced_Motion_Mode is not active, THE System SHALL reveal the decoded characters one column at a time in sequence.
8. WHILE decoding a Deck image and Reduced_Motion_Mode is active, THE System SHALL display the full decoded message without column-by-column animation.
9. IF an uploaded image cannot be read as a Deck image, THEN THE System SHALL display a warning that explains the image could not be read.
10. IF a decoded Deck is missing one or more expected cards, THEN THE System SHALL display a warning that identifies the Deck as incomplete.
11. IF a card within a decoded Deck is corrupt, THEN THE System SHALL display a warning that identifies the affected card.
12. WHEN a Deck image is decoded successfully, THE System SHALL display the Then_Vs_Now_View built from the existing comparison content in src/lib/thenVsNowContent.ts.
13. WHEN a Deck image is decoded successfully, THE Card_Reader_Station SHALL provide a control that lets the user save the decoded Deck to the Saved_Decks_Store.
14. WHEN the user saves a decoded Deck at the Card_Reader_Station, THE System SHALL persist that Deck to the Saved_Decks_Store with a Deck_Origin of "received".
15. WHEN the user saves a decoded Deck at the Card_Reader_Station, THE System SHALL add that Deck to the Card_Stack_Station on top of the existing Saved_Decks.

### Requirement 7: Card stack station (browse, select, delete, send)

**User Story:** As a visitor, I want to flip through my saved decks and pick, delete, or send one, so that I can manage both the messages I have made and the ones friends have sent me.

#### Acceptance Criteria

1. THE Card_Stack_Station SHALL display the Saved_Decks from the Saved_Decks_Store as a stack, including both Saved_Decks with a Deck_Origin of "created" and Saved_Decks with a Deck_Origin of "received".
2. WHEN a new Deck is added, THE Card_Stack_Station SHALL place that Deck on top of the stack.
3. WHEN the user flips through the stack, THE Card_Stack_Station SHALL let the user select any Saved_Deck.
4. WHEN the user chooses to delete a selected Saved_Deck, THE System SHALL remove that Saved_Deck from the Saved_Decks_Store.
5. WHEN the user chooses to send a selected Saved_Deck AND the browser reports it can share files through the Web Share capability, THE System SHALL share the Deck image as a file using the Web Share capability.
6. WHEN the user chooses to send a selected Saved_Deck AND the browser reports it cannot share files through the Web Share capability, THE System SHALL download the Deck image as a PNG file.
7. THE Card_Stack_Station SHALL render each card using the existing Card_Renderer.
8. THE Card_Stack_Station SHALL display a visible indicator on each Saved_Deck that differentiates a Deck_Origin of "created" from a Deck_Origin of "received".

### Requirement 8: Tape drive station (persistence representation)

**User Story:** As a visitor, I want tape reels that react when decks are saved or loaded, so that persistence feels tangible.

#### Acceptance Criteria

1. THE Tape_Drive_Station SHALL read and write Saved_Decks from the same Saved_Decks_Store used by the Card_Stack_Station.
2. WHEN a Deck is saved to the Saved_Decks_Store and Reduced_Motion_Mode is not active, THE System SHALL animate the two reels spinning.
3. WHEN Saved_Decks are loaded from the Saved_Decks_Store and Reduced_Motion_Mode is not active, THE System SHALL animate the two reels spinning.
4. WHILE Reduced_Motion_Mode is active, THE System SHALL represent a save or load without a spinning animation.

### Requirement 9: Printer station (decoded message output)

**User Story:** As a visitor, I want a printer that types out a decoded message on a paper strip, so that reading a decoded deck feels like receiving a printout.

#### Acceptance Criteria

1. WHEN a decoded message is available, THE Printer_Station SHALL display that message on a paper strip.
2. WHILE displaying a decoded message and Reduced_Motion_Mode is not active, THE Printer_Station SHALL reveal the message one line at a time.
3. WHILE Reduced_Motion_Mode is active, THE Printer_Station SHALL display the full decoded message without line-by-line animation.

### Requirement 10: Sorter station (ordering the stack)

**User Story:** As a visitor, I want to sort my saved decks by different criteria, so that I can find a deck the way I prefer.

#### Acceptance Criteria

1. WHEN the user selects the newest ordering at the Sorter_Station, THE System SHALL order the Saved_Decks from most recently created to least recently created.
2. WHEN the user selects the oldest ordering at the Sorter_Station, THE System SHALL order the Saved_Decks from least recently created to most recently created.
3. WHEN the user selects the A-Z ordering at the Sorter_Station, THE System SHALL order the Saved_Decks alphabetically by message text.
4. WHEN the user selects the length ordering at the Sorter_Station, THE System SHALL order the Saved_Decks by message character count.
5. WHEN the user applies an ordering and Reduced_Motion_Mode is not active, THE System SHALL animate the cards flying into bins.
6. WHILE Reduced_Motion_Mode is active, THE System SHALL apply the ordering without a flying-cards animation.
7. WHEN an ordering is applied, THE Card_Stack_Station SHALL reflect the new order.
8. WHEN an ordering is applied, THE Sorter_Station SHALL order Saved_Decks with a Deck_Origin of "received" together with Saved_Decks with a Deck_Origin of "created" under the same ordering criterion.

### Requirement 11: Saved decks persistence

**User Story:** As a visitor, I want my decks to still be there when I come back, so that I do not lose the messages I made.

#### Acceptance Criteria

1. THE System SHALL store each Saved_Deck in the Saved_Decks_Store with its message, cards, creation timestamp, and Deck_Origin.
2. WHEN the Room loads, THE System SHALL read the Saved_Decks from the Saved_Decks_Store.
3. WHEN a Saved_Deck is added, deleted, or reordered, THE System SHALL update the Saved_Decks_Store to match.
4. IF the Saved_Decks_Store contains data that cannot be read as valid Saved_Decks, THEN THE System SHALL start with an empty set of Saved_Decks and continue operating.
5. THE System SHALL persist Saved_Decks using only browser storage without any backend or user account.
6. THE System SHALL persist Saved_Decks with a Deck_Origin of "received" using the same Saved_Decks_Store and the same persistence behavior applied to Saved_Decks with a Deck_Origin of "created".

### Requirement 12: Card rendering bug fixes

**User Story:** As a visitor, I want the punch card to be drawn correctly, so that I can read both the printed text and the holes.

#### Acceptance Criteria

1. THE Card_Renderer SHALL place printed characters in the Top_Margin above Row_12.
2. THE Card_Renderer SHALL render printed characters so that no printed character overlaps a Row_12 hole position.
3. THE System SHALL display the full punch card, including its bottom rows, without any part of the card being hidden behind on-screen navigation.

### Requirement 13: Accessibility and quality bar

**User Story:** As any visitor, including those using assistive technology, I want the experience to be accessible and error-free, so that everyone can use it.

#### Acceptance Criteria

1. THE System SHALL provide text labels for interactive controls.
2. THE System SHALL provide alternative text for rendered card images.
3. THE System SHALL support keyboard navigation for Stations and their controls.
4. THE System SHALL meet sufficient color-contrast for text and interactive elements in the light theme.
5. THE System SHALL preserve the existing tap-to-learn explanation that shows what a hole or column means.
6. WHILE Reduced_Motion_Mode is active, THE System SHALL disable the Focus_Mode zoom animation.
7. THE System SHALL operate without producing browser console errors.

### Requirement 14: Reuse and non-regression constraints

**User Story:** As the maintainer, I want this feature to reuse existing logic and leave the tested core untouched, so that the encoding and image format stay correct.

#### Acceptance Criteria

1. THE System SHALL reuse the existing encoding, deck, geometry, rendering, decoding, and comparison-content logic without changing their behavior.
2. THE System SHALL reuse the existing Compose flow, Card component, keypunch animation, bottom sheet, and tap-to-learn tooltip.
3. THE System SHALL reuse the existing image-decoding library in src/lib/decodeImage.ts and the existing comparison content in src/lib/thenVsNowContent.ts without changing their behavior.
4. THE System SHALL preserve the existing authentic 029-style Hollerith encoding for 80 columns and 12 rows.
5. THE System SHALL preserve the existing shared deck image format, including its real card geometry and corner fiducial markers.
6. THE System SHALL keep the existing automated test suite passing without modifying its tests.
7. THE System SHALL replace the remaining punchline-mvp user-interface tasks for the Decode page, the Learn page, and the bottom tab bar navigation, which are superseded by the Room navigation and its Stations.
8. WHERE punchline-mvp defined only placeholder Decode and Learn pages, THE System SHALL provide the decode user interface through the Card_Reader_Station built in this feature rather than reusing those placeholders.

### Requirement 15: Data-flow arrows

**User Story:** As a visitor, I want arrows to show me how data moves between the machines, so that I understand how the room's machines work together.

#### Acceptance Criteria

1. THE System SHALL render every Data_Flow_Arrow as a static path inside the Home_Scene, drawn from the edge of one connected Station's Station_Rect to the edge of the other connected Station's Station_Rect.
2. THE System SHALL render a bidirectional Data_Flow_Arrow between the Tape_Drive_Station and the CPU_Station.
3. THE System SHALL render a bidirectional Data_Flow_Arrow between the Tape_Drive_Station and the Tape_Storage_Station.
4. THE System SHALL render a Data_Flow_Arrow directed from the CPU_Station to the Printer_Station.
5. THE System SHALL render a bidirectional Data_Flow_Arrow between the CPU_Station and the Card_Reader_Station.
6. THE System SHALL render a Data_Flow_Arrow directed from the Card_Reader_Station to the Card_Output_Station.
7. THE System SHALL render a Data_Flow_Arrow directed from the Card_Output_Station to the Card_Stack_Station.
8. THE System SHALL render a dotted Data_Flow_Arrow directed from the Card_Stack_Station to the Card_Reader_Station that indicates feeding a saved Deck back into the Card_Reader_Station.
9. THE System SHALL render a Data_Flow_Arrow directed from the Keypunch_Station to the Sorter_Station.
10. THE System SHALL render a Data_Flow_Arrow directed from the Sorter_Station to the Card_Reader_Station.
11. THE System SHALL connect each Data_Flow_Arrow to exactly two existing Stations drawn from the set of nine Stations in the Room_Layout.
12. THE System SHALL render every Data_Flow_Arrow as a thin, light grey line with a small attached arrowhead, drawn as a straight line or a single-elbow line.
13. THE System SHALL compute each Data_Flow_Arrow's start point and end point from the Station_Rects of the two connected Stations so that the line starts and ends just outside each connected Station with a small gap at the facing tile edge, never overlapping a Station_Rect and never floating in empty space away from both connected Stations.
14. THE System SHALL render each Data_Flow_Arrow's arrowhead attached to its line with no gap between the arrowhead and the line.
15. THE System SHALL render each bidirectional Data_Flow_Arrow with one arrowhead at each end.
16. THE System SHALL render each one-way Data_Flow_Arrow with a single arrowhead at the destination end.
17. THE System SHALL keep every Data_Flow_Arrow visible in the Home_View at all times, without fading, flowing, or revealing arrows per Station.

### Requirement 16: Machine illustrations

**User Story:** As a visitor, I want each machine drawn as a clear flat illustration of the real 1960s device, so that the room feels like a cohesive, playful computer room.

#### Acceptance Criteria

1. THE System SHALL render each Station as a hand-authored inline-SVG Machine_Illustration of the corresponding real 1960s machine, following the machine illustration direction defined in the product steering.
2. THE System SHALL provide one Machine_Illustration for each of the CPU_Station, the Card_Reader_Station including its punch and card-output side, the Printer_Station, the Tape_Drive_Station, the Tape_Storage_Station, the Keypunch_Station, the Sorter_Station, the Card_Stack_Station, and the Card_Output_Station.
3. THE System SHALL render each Machine_Illustration in a flat style using only the colors of the Machine_Palette, with punch cards rendered in tan or cream.
4. THE System SHALL render each Machine_Illustration without gradients and without fine detail.
5. THE System SHALL exclude logos, brand names, and model numbers from every Machine_Illustration and from every Station name, and SHALL label each Station with a plain machine name.
6. THE System SHALL render each Machine_Illustration so that the illustration fills most of the area of its Station_Tile.
7. THE System SHALL display each Station name as plain text within its Station_Tile.
8. THE System SHALL place the animatable parts of each Machine_Illustration in their own SVG groups, including the CPU_Station lights, the Printer_Station paper, the Tape_Drive_Station reels and vacuum-column tape, the Tape_Storage_Station rack reels, the Keypunch_Station card, the Sorter_Station pockets, and the Card_Stack_Station top card.

### Requirement 17: End-to-end layout checks

**User Story:** As the maintainer, I want an automated browser test to confirm the room's machines, labels, and arrows are laid out correctly, so that layout regressions are caught before a task is marked done.

#### Acceptance Criteria

1. THE System SHALL provide an E2E_Layout_Check implemented as a Playwright end-to-end test that loads the running application.
2. WHEN the E2E_Layout_Check runs at the Home_View, THE System SHALL read the real on-screen bounding box of every Machine_Illustration, every Station name label, and every Data_Flow_Arrow.
3. WHEN the E2E_Layout_Check runs at each focused Station, THE System SHALL read the real on-screen bounding box of that Station's Machine_Illustration and that Station's Station name label.
4. WHEN the E2E_Layout_Check reads the bounding boxes at the Home_View, THE E2E_Layout_Check SHALL fail if any Machine_Illustration or any Station name label is not visible.
5. WHEN the E2E_Layout_Check reads the bounding boxes at the Home_View and at each focused Station, THE E2E_Layout_Check SHALL fail if the bounding box of any Machine_Illustration overlaps the bounding box of any other Machine_Illustration or any Station name label.
6. WHEN the E2E_Layout_Check reads the bounding boxes at the Home_View and at each focused Station, THE E2E_Layout_Check SHALL fail if any Machine_Illustration or any Station name label has a bounding box with zero width or zero height.
7. WHEN the E2E_Layout_Check reads a Data_Flow_Arrow at the Home_View, THE E2E_Layout_Check SHALL fail if either endpoint of that Data_Flow_Arrow lies more than 20 pixels outside the Station_Rect of the connected Station at that endpoint.
8. THE System SHALL include the E2E_Layout_Check in the standard UI-verification checks required by the tech.md UI-verification steering rule and SHALL run the E2E_Layout_Check before a UI or layout task is marked done.

### Requirement 18: Station focus content (callouts, explanation, interaction)

**User Story:** As a visitor, I want a focused machine to label its real parts and explain how it worked, with its hands-on controls right there, so that I both learn the machine and can use it.

The content source of truth is `docs/station-content.md` (callouts, "How it really worked", fun fact, Computer History Museum link, interaction, and the "Callout anchors" table). The wording is copied verbatim into `src/content/stations.ts`; no facts are invented.

#### Acceptance Criteria

1. WHEN a Station is focused, THE System SHALL fade in that Station's Callouts inside the scene SVG, each a short label in a light box with a thin grey leader line pointing at the matching part of that Machine_Illustration.
2. THE System SHALL end each Callout's leader line at the exact point listed in the "Callout anchors" table in `docs/station-content.md`, converted to world coordinates using that Station's `drawn` rect, and SHALL place the Callout's label box on the listed side.
3. THE System SHALL place each Callout label box so it does not overlap the Machine_Illustration, any other Callout label box, or the info panel.
4. WHILE a Station is focused, THE System SHALL show in the info panel that Station's "How it really worked" note, its fun fact, and a "Learn more at the Computer History Museum" link that opens in a new browser tab, above the Station's controls.
5. WHILE a Station is focused, THE System SHALL make that Station's main interaction available in the info panel.
6. THE System SHALL make Callouts readable by assistive technology, exposing each Callout's label together with its explanation.
7. WHILE Reduced_Motion_Mode is active, THE System SHALL show the Callouts and the interaction end states without fade or motion animation.
8. THE System SHALL take all Station focus content verbatim from `docs/station-content.md` and SHALL NOT add facts that are not in that document.

### Requirement 19: Core data-flow interactions (reader, tape drive, tape storage)

**User Story:** As a visitor, I want to read a deck, wind it to tape, and file the reel, so that I can follow one message through the room.

#### Acceptance Criteria

1. WHEN the user inserts a deck at the Card_Reader_Station, by choosing a Saved_Deck from the Card_Stack_Station or uploading a friend's Deck image, THE System SHALL read it column by column using the existing decode UI (warnings, Then_Vs_Now_View) and SHALL offer saving it as a "received" Saved_Deck.
2. WHEN the user presses "Wind to tape" at the Tape_Drive_Station with a Deck loaded, THE System SHALL spin the reels in bursts, move the vacuum-column tape loop, and show the message as a strip of 7-track dots with one stripe per character, producing a tape reel.
3. WHEN the user drags the produced reel onto the rack at the Tape_Storage_Station, or presses "Store", THE System SHALL file the reel on the rack; and WHEN the user taps a stored reel, THE System SHALL load it back onto the Tape_Drive_Station.
4. THE System SHALL provide a button alternative for every drag interaction, SHALL make Callouts readable by screen readers, and WHILE Reduced_Motion_Mode is active SHALL show end states without animation.

## Task Ordering Note (context for the Tasks phase)

The user requested this build order, to be reflected when the implementation plan is created: (1) Room scene, Home_View, and focus; (2) Keypunch_Station and Card_Stack_Station; (3) Card_Reader_Station; (4) Tape_Drive_Station, Printer_Station, and Sorter_Station. This note is organizational context for later task sequencing and does not change the capability-based grouping of the requirements above.
