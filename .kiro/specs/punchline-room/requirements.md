# Requirements Document

## Introduction

Punchline Room redesigns the Punchline app's navigation as a single explorable "computer room." Instead of a bottom tab bar and top segmented control, the user pans around a large canvas styled like a notebook page and visits flat, playful machine illustrations ("stations"). Each station maps to an existing capability: a keypunch for composing and punching a message into a deck, a card reader for decoding a friend's deck image, a card stack for browsing saved decks, tape drives for persistence, a printer for showing a decoded message, and a sorter for ordering the stack.

This feature is a navigation and presentation layer. It reuses the existing encoding, deck, geometry, rendering, and decoding logic unchanged, and it reuses the existing Compose (Punch) flow, Card component, Keypunch animation, bottom sheet, and tap-to-learn tooltip. The decode user interface does not yet exist: the Decode and Learn pages from the earlier punchline-mvp spec were only placeholders, so the Card_Reader_Station builds the full decode experience from scratch on top of the existing image-decoding library. This feature does not change the Hollerith encoding, the shared image format, or the existing automated test suite. The feature also fixes two display bugs in the punch card rendering and adds localStorage persistence shared between the card stack and the tape drives.

This experience always uses a light theme and ignores the operating system dark-mode preference, overriding the app-wide light-and-dark-mode direction for this feature only.

## Glossary

- **Room**: The single pannable canvas that contains all stations and serves as the app's primary navigation surface.
- **Station**: An interactive machine illustration placed in the Room that, when opened, exposes the controls for one capability (Keypunch, Card_Reader, Card_Stack, Tape_Drives, Printer, Sorter).
- **Keypunch_Station**: The Station at the bottom-right that reuses the existing Compose flow to type a message and punch a new Deck.
- **Card_Reader_Station**: The Station at the right that provides a newly built decode experience to upload and decode a friend's Deck image, using the existing image-decoding library.
- **Reader_Illustration**: The flat, minimal card-reader machine illustration shown at the Card_Reader_Station during decoding.
- **Tape_Reels**: The two spinning reel graphics shown at the Card_Reader_Station while a Deck image is being decoded.
- **Then_Vs_Now_View**: The comparison panel shown after a successful decode that contrasts 1960s punch-card effort with present-day messaging, built from the existing comparison content.
- **Card_Stack_Station**: The Station at the top-right that displays Saved_Decks as a browsable stack.
- **Tape_Drives_Station**: The Station at the left, a tall cabinet with two reels, that represents persistence of Saved_Decks.
- **Printer_Station**: The Station at the top that prints a decoded message line by line on a paper strip.
- **Sorter_Station**: The Station at the bottom that reorders the Saved_Decks in the Card_Stack_Station.
- **Deck**: A set of one to ten punch cards produced from a message, following the existing deck rules (columns 1-72 message text, columns 73-80 sequence number, maximum 720 characters).
- **Saved_Deck**: A Deck persisted in browser localStorage, including its message, cards, creation timestamp, and Deck_Origin.
- **Deck_Origin**: The recorded source of a Saved_Deck, having the value "created" when the Deck was punched by the user at the Keypunch_Station or the value "received" when the Deck was decoded from a friend's image at the Card_Reader_Station.
- **Saved_Decks_Store**: The browser localStorage collection that holds all Saved_Decks, including both "created" and "received" Decks, and is the single shared source of Saved_Decks for the Card_Stack_Station and the Tape_Drives_Station.
- **Fit_Scale**: The scale that fits the Room's full bounding box within the viewport.
- **Home_View**: The default Room view, centered on the "punchline" title at a Home_Scale equal to approximately 1.5 times the Fit_Scale, so that the title tile and the inner portions of the surrounding tiles are visible while the rest of the Room requires dragging to reach.
- **Home_Scale**: The scale used by the Home_View, computed as a deterministic function of the Fit_Scale equal to the Fit_Scale multiplied by approximately 1.5.
- **Bento_Tile**: A rounded-rectangle station tile with a generous corner radius and a soft shadow, rendered on a white or very light surface, that contains exactly one Station illustration and that Station's name.
- **Bento_Grid**: The tightly packed arrangement of Bento_Tiles of varying sizes, with small even gaps and no empty space between tiles, that forms the visual layout of the Room.
- **Snap_Target**: The settled view position chosen when a pan drag ends, selected by a pure function of the current pan offset and the Station layout, whose value is either the centering offset of exactly one Station or the Home_View offset, and which always lies within the Room bounds.
- **Back_To_Room_Control**: A visually hidden control, available to keyboard and screen-reader users, that returns the view to the Home_View.
- **Mini_Map**: A small on-screen overview and "jump to" menu that lets the user navigate directly to any Station.
- **Reduced_Motion_Mode**: The state in which the browser reports the `prefers-reduced-motion: reduce` preference.
- **System**: The Punchline Room feature as a whole.
- **Card_Renderer**: The existing component and logic that renders an 80-column by 12-row punch card and its printed text.
- **Row_12**: The topmost punch row of a punch card.
- **Top_Margin**: The blank area of a punch card above Row_12 where printed characters belong.

## Requirements

### Requirement 1: Room canvas and panning

**User Story:** As a curious visitor, I want to drag around a large room to find the machines, so that navigation feels like exploring rather than tapping menu items.

#### Acceptance Criteria

1. THE System SHALL render all Stations on a single pannable Room canvas.
2. THE System SHALL lay out the Stations compactly so that the Room's overall bounding box extends no more than 2.5 times the viewport width and no more than 2.5 times the viewport height.
3. THE System SHALL place the Tape_Drives_Station at the left, the Printer_Station at the top-middle, the Card_Stack_Station at the top-right, the Card_Reader_Station at the right, the Keypunch_Station at the bottom-right, the Sorter_Station at the bottom-middle, and the "punchline" title at the center of the Room.
4. THE System SHALL render each Station illustration so that it occupies at least one third of the viewport's smaller dimension at the Home_View scale.
5. WHEN the Room first loads, THE System SHALL display the Home_View at the Home_Scale, equal to the Fit_Scale multiplied by approximately 1.5, centered on the "punchline" title, so that the title tile and the inner portions of the adjacent tiles are visible.
6. WHILE the Room is at the Home_View, THE System SHALL display directional arrow hints pointing toward each Station.
7. WHEN the user drags on the Room with a mouse, THE System SHALL pan the view to follow the pointer.
8. WHEN the user drags on the Room with touch, THE System SHALL pan the view to follow the touch point.
9. WHEN a pan drag ends, THE System SHALL settle the view on the Snap_Target so that the nearest Station is centered in the viewport or, when the Home_View offset is the nearest, on the Home_View.
10. WHEN a pan drag ends, THE System SHALL settle the view on exactly one of a Station-centered offset or the Home_View offset, and SHALL NOT rest at any position between those offsets or outside the Room bounds.
11. WHEN a pan drag ends and Reduced_Motion_Mode is not active, THE System SHALL animate the view to the Snap_Target.
12. WHEN a pan drag ends and Reduced_Motion_Mode is active, THE System SHALL move the view to the Snap_Target instantly without inertia or animation.
13. THE System SHALL constrain the pan position to the bounds of the Room so that the view cannot move into empty space beyond the outermost Stations.
14. WHEN the user drags the view past the Room bounds, THE System SHALL apply increasing resistance that reduces pan movement the farther the view is dragged beyond the bounds.
15. THE System SHALL compute the Snap_Target as a pure function of the current pan offset and the Station layout, and THE Snap_Target SHALL always equal either a Station's centering offset or the Home_View offset.
16. THE System SHALL constrain the Snap_Target to lie within the Room bounds.
17. WHEN the user clicks or taps a blank part of the Room that is neither a Station illustration nor a Station control AND the pointer moved less than 5 pixels between pointer-down and pointer-up, THE System SHALL return the view to the Home_View.
18. WHEN the pointer moves 5 pixels or more between pointer-down and pointer-up on a blank part of the Room, THE System SHALL treat the interaction as a pan drag rather than a click.
19. THE System SHALL render each Station inside its own Bento_Tile drawn as a rounded rectangle with a generous corner radius and a soft shadow on a white or very light surface over the dot-grid background.
20. THE System SHALL arrange the Bento_Tiles as a Bento_Grid that packs tightly with small even gaps and no empty space between tiles.
21. THE System SHALL size the Bento_Tiles unequally so that the Bento_Grid is not a uniform grid of equal tiles.
22. THE System SHALL render the Tape_Drives_Station Bento_Tile as a tall tile that spans the full left column of the Bento_Grid from top to bottom.
23. THE System SHALL place the Printer_Station Bento_Tile in the top-middle position of the Bento_Grid.
24. THE System SHALL place the Card_Stack_Station Bento_Tile in the top-right position of the Bento_Grid.
25. THE System SHALL place the "punchline" title Bento_Tile in the center position of the Bento_Grid.
26. THE System SHALL display the directional arrow hints within the center "punchline" title Bento_Tile.
27. THE System SHALL place the Card_Reader_Station Bento_Tile in the middle-right position of the Bento_Grid.
28. THE System SHALL place the Sorter_Station Bento_Tile in the bottom-middle position of the Bento_Grid.
29. THE System SHALL place the Keypunch_Station Bento_Tile in the bottom-right position of the Bento_Grid.
30. THE System SHALL render each Station illustration so that the illustration fills most of the area of its Bento_Tile.
31. THE System SHALL display each Station name in a corner of its Bento_Tile rather than at the center of the tile.

### Requirement 2: Station zoom and controls

**User Story:** As a visitor, I want tapping a machine to zoom in and show its controls, so that I can use one capability at a time without leaving the room.

#### Acceptance Criteria

1. WHEN the user taps a Station, THE System SHALL zoom the view to that Station and open its controls.
2. THE System SHALL provide the Back_To_Room_Control as a visually hidden control available to keyboard and screen-reader users.
3. WHEN the user activates the Back_To_Room_Control, THE System SHALL return the view to the Home_View.
4. WHEN the user presses the Escape key, THE System SHALL return the view to the Home_View.
5. WHILE Reduced_Motion_Mode is active, THE System SHALL switch between the Room view and a Station view without a zoom animation.
6. THE System SHALL display at each Station a short "How it really worked" note describing the real 1960s machine in plain language.
7. THE System SHALL exclude third-party trademarks and company names from every "How it really worked" note.

### Requirement 3: Mini-map and jump-to menu

**User Story:** As a visitor who does not want to drag everywhere, I want a small map to jump straight to a machine, so that I can reach any station quickly.

#### Acceptance Criteria

1. THE System SHALL display a Mini_Map that shows the location of each Station relative to the Room.
2. THE System SHALL display within the Mini_Map a viewport rectangle that indicates the currently visible portion of the Room.
3. WHEN the user selects a Station in the Mini_Map, THE System SHALL move the view to that Station.
4. WHILE a pan is in progress, THE System SHALL update the Mini_Map to reflect the current view position.
5. THE System SHALL pin the Mini_Map to the bottom-right corner of the viewport.
6. THE System SHALL render the Mini_Map at a smaller size and lower visual prominence than the Station Bento_Tiles so that the Mini_Map does not overlap the Card_Stack_Station Bento_Tile.

### Requirement 4: Keyboard navigation

**User Story:** As a keyboard user, I want to pan and open stations with the keyboard, so that I can use the experience without a pointer.

#### Acceptance Criteria

1. WHEN the user presses an arrow key while the Room has focus, THE System SHALL pan the Room in the direction of that arrow key.
2. WHEN the user presses the Enter key while a Station is focused, THE System SHALL open that Station.
3. THE System SHALL allow the user to move focus between Stations using the keyboard.

### Requirement 5: Always-light theme

**User Story:** As a visitor, I want a consistent bright notebook-style look, so that the room feels like one cohesive playful space.

#### Acceptance Criteria

1. THE System SHALL render the Room using a light theme regardless of the operating system color-scheme preference.
2. WHILE the operating system requests a dark color scheme, THE System SHALL continue to render the Room using the light theme.
3. THE System SHALL render the Room background as a white surface with a subtle dot-grid pattern.
4. THE System SHALL render Stations as flat, minimal machine illustrations with rounded shapes and soft shadows.
5. THE System SHALL render each Station illustration as the visual hero of its area so that each machine dominates its region of the Room rather than appearing as a small icon.
6. THE System SHALL render each Bento_Tile as a white or very light surface with a generous corner radius and a soft shadow sitting on the dot-grid background.

### Requirement 6: Keypunch station (compose and punch)

**User Story:** As a visitor, I want to type a message at the keypunch and watch it get punched into a deck, so that I can create a card deck to share.

#### Acceptance Criteria

1. WHEN the user opens the Keypunch_Station, THE System SHALL present the existing Compose flow for typing a message and punching a Deck.
2. THE Keypunch_Station SHALL produce Decks using the existing deck rules of columns 1 through 72 for message text and columns 73 through 80 for the sequence number.
3. THE Keypunch_Station SHALL limit a Deck to a maximum of 10 cards and a maximum of 720 characters.
4. WHEN a Deck is finished at the Keypunch_Station, THE System SHALL add that Deck to the Card_Stack_Station on top of the existing Saved_Decks.
5. WHEN a Deck is finished at the Keypunch_Station, THE System SHALL persist that Deck to the Saved_Decks_Store with a Deck_Origin of "created".

### Requirement 7: Card reader station (decode)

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

### Requirement 8: Card stack station (browse, select, delete, send)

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

### Requirement 9: Tape drives station (persistence representation)

**User Story:** As a visitor, I want tape reels that react when decks are saved or loaded, so that persistence feels tangible.

#### Acceptance Criteria

1. THE Tape_Drives_Station SHALL read and write Saved_Decks from the same Saved_Decks_Store used by the Card_Stack_Station.
2. WHEN a Deck is saved to the Saved_Decks_Store and Reduced_Motion_Mode is not active, THE System SHALL animate the two reels spinning.
3. WHEN Saved_Decks are loaded from the Saved_Decks_Store and Reduced_Motion_Mode is not active, THE System SHALL animate the two reels spinning.
4. WHILE Reduced_Motion_Mode is active, THE System SHALL represent a save or load without a spinning animation.

### Requirement 10: Printer station (decoded message output)

**User Story:** As a visitor, I want a printer that types out a decoded message on a paper strip, so that reading a decoded deck feels like receiving a printout.

#### Acceptance Criteria

1. WHEN a decoded message is available, THE Printer_Station SHALL display that message on a paper strip.
2. WHILE displaying a decoded message and Reduced_Motion_Mode is not active, THE Printer_Station SHALL reveal the message one line at a time.
3. WHILE Reduced_Motion_Mode is active, THE Printer_Station SHALL display the full decoded message without line-by-line animation.

### Requirement 11: Sorter station (ordering the stack)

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

### Requirement 12: Saved decks persistence

**User Story:** As a visitor, I want my decks to still be there when I come back, so that I do not lose the messages I made.

#### Acceptance Criteria

1. THE System SHALL store each Saved_Deck in the Saved_Decks_Store with its message, cards, creation timestamp, and Deck_Origin.
2. WHEN the Room loads, THE System SHALL read the Saved_Decks from the Saved_Decks_Store.
3. WHEN a Saved_Deck is added, deleted, or reordered, THE System SHALL update the Saved_Decks_Store to match.
4. IF the Saved_Decks_Store contains data that cannot be read as valid Saved_Decks, THEN THE System SHALL start with an empty set of Saved_Decks and continue operating.
5. THE System SHALL persist Saved_Decks using only browser storage without any backend or user account.
6. THE System SHALL persist Saved_Decks with a Deck_Origin of "received" using the same Saved_Decks_Store and the same persistence behavior applied to Saved_Decks with a Deck_Origin of "created".

### Requirement 13: Card rendering bug fixes

**User Story:** As a visitor, I want the punch card to be drawn correctly, so that I can read both the printed text and the holes.

#### Acceptance Criteria

1. THE Card_Renderer SHALL place printed characters in the Top_Margin above Row_12.
2. THE Card_Renderer SHALL render printed characters so that no printed character overlaps a Row_12 hole position.
3. THE System SHALL display the full punch card, including its bottom rows, without any part of the card being hidden behind on-screen navigation.

### Requirement 14: Accessibility and quality bar

**User Story:** As any visitor, including those using assistive technology, I want the experience to be accessible and error-free, so that everyone can use it.

#### Acceptance Criteria

1. THE System SHALL provide text labels for interactive controls.
2. THE System SHALL provide alternative text for rendered card images.
3. THE System SHALL support keyboard navigation for Stations and their controls.
4. THE System SHALL meet sufficient color-contrast for text and interactive elements in the light theme.
5. THE System SHALL preserve the existing tap-to-learn explanation that shows what a hole or column means.
6. WHILE Reduced_Motion_Mode is active, THE System SHALL disable inertia panning and zoom animation.
7. THE System SHALL operate without producing browser console errors.

### Requirement 15: Reuse and non-regression constraints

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

## Task Ordering Note (context for the Tasks phase)

The user requested this build order, to be reflected when the implementation plan is created: (1) Room canvas, panning, and Mini_Map; (2) Keypunch_Station and Card_Stack_Station; (3) Card_Reader_Station; (4) Tape_Drives_Station, Printer_Station, and Sorter_Station. This note is organizational context for later task sequencing and does not change the capability-based grouping of the requirements above.
