# Requirements Document

## Introduction

Room Phone Layout adds a dedicated portrait-phone arrangement of the Punchline "computer room" scene so that, on a narrow screen, the machines fill the screen instead of showing a small, wide desktop room surrounded by empty space. On screens narrower than the existing mobile breakpoint of 768 CSS pixels, the Room renders a two-column tall arrangement of the same nine machines connected by the same data-flow arrows; on wider screens the Room renders exactly the current desktop arrangement with no change.

This feature is a layout-only addition. It reuses every existing machine illustration, every existing station control, the existing focus/zoom behaviour, the existing callout and tour systems, the existing intro splash, and all existing encoding, deck, rendering, and decoding logic unchanged. It introduces a second authored layout (a Phone_Layout of station rectangles) alongside the existing desktop layout, derives a Phone_Scene from it through the same scene-layout pipeline, and selects which layout the Room, the data-flow arrows, the callouts, the guided tour, the focus framing, and the intro splash use based on the current viewport width. It adds one new arrow route shape so that the Keypunch-to-Card_Stack connector can run up the gap between the two columns.

The desktop layout, its station rectangles, its arrow routing, and its on-screen appearance remain exactly as they are today. No existing desktop behaviour changes.

## Glossary

- **System**: The Punchline Room feature as a whole, including its phone layout.
- **Room**: The single scene that contains all stations and serves as the app's primary navigation surface.
- **Mobile_Breakpoint**: The existing viewport-width threshold of 768 CSS pixels below which the Room uses the phone presentation.
- **Phone_Viewport**: A viewport whose width is strictly less than the Mobile_Breakpoint.
- **Desktop_Viewport**: A viewport whose width is greater than or equal to the Mobile_Breakpoint.
- **Station**: An interactive machine illustration placed in the Room. The nine stations are the Keypunch, the Card_Stack, the Card_Reader, the Card_Output, the CPU, the Printer, the Sorter, the Tape_Drive, and the Tape_Storage.
- **Station_Id**: The stable identifier of a Station, one of: `keypunch`, `stack`, `reader`, `cardOutput`, `cpu`, `printer`, `sorter`, `tape`, `tapeStorage`.
- **Station_Rect**: A rectangle that defines a Station's position and size, expressed as four fractions of the Room in the range 0 to 1, where x and y are the top-left corner and w and h are the width and height.
- **Station_Tile**: The world-pixel rectangle derived from a Station_Rect by multiplying its fractions by the Room's fixed world size.
- **Desktop_Layout**: The existing authored arrangement of the nine Station_Rects used on a Desktop_Viewport, defined by the current `STATIONS` constant.
- **Phone_Layout**: The new authored arrangement of the nine Station_Rects used on a Phone_Viewport, defined by a new `STATIONS_MOBILE` constant that contains exactly the same nine Station_Ids as the Desktop_Layout.
- **Desktop_Scene**: The existing derived set of drawn station layouts produced from the Desktop_Layout, exposed as the current `SCENE` constant.
- **Phone_Scene**: The new derived set of drawn station layouts produced from the Phone_Layout, exposed as a new `SCENE_MOBILE` constant.
- **Active_Scene**: Whichever of the Desktop_Scene or Phone_Scene the Room currently uses, selected by the viewport width.
- **Home_View**: The default Room view, in which the Active_Scene is rendered scaled to fit the screen and centered, showing every Station, every Station name label, and every Data_Flow_Arrow at once, and that does not pan or zoom.
- **Home_Region**: The world-coordinate region framed by the Home_View for a given scene, currently exposed as `HOME_REGION` and derived from the Desktop_Scene.
- **Data_Flow_Arrow**: A thin, light grey arrow path drawn inside the Home_View from one Station to another, following the existing `FLOW_ARROWS` connector graph.
- **Flow_Arrows**: The complete set of connectors in the existing `FLOW_ARROWS` graph: `tape`↔`cpu`, `tape`↔`tapeStorage`, `cpu`→`printer`, `cpu`↔`reader`, `cpu`→`cardOutput`, `cardOutput`→`stack`, `stack`⇢`reader` (dotted), `keypunch`→`stack`, and `stack`↔`sorter`.
- **Arrow_Route**: An optional named route shape attached to a connector that fixes how its path is drawn, currently one of `aroundRight`, `rightThenUp`, or `downThenAcross`.
- **Column_Gap_Route**: A new Arrow_Route shape that leaves the top of the Keypunch, runs up the vertical gap between the left and right columns of the Phone_Layout, and arrives at the left side of the Card_Stack.
- **Focus_Mode**: The zoomed-in state of a single Station opened from the Home_View, in which that Station's machine, label, callouts, and controls are shown.
- **Callout**: A thin leader line and labelled box that points at a part of a focused Station's machine.
- **Guided_Tour**: The first-run sequence of hints that points the user at the next machine to try.
- **Tour_Hint**: A text hint and pulsing outline drawn near a Station during the Guided_Tour.
- **Intro_Splash**: The opening animation that rolls a tape reel under the "punchline" title before revealing the Room.
- **Wordmark**: The "punchline" title text carried by the CPU_Station.
- **CPU_Station**: The Station labelled "CPU" that carries the Wordmark.
- **Left_Column**: The left column of the Phone_Layout, containing, top to bottom, the Printer, the CPU, the Tape_Drive, and the Tape_Storage.
- **Right_Column**: The right column of the Phone_Layout, containing, top to bottom, the Card_Reader, the Card_Output, the Card_Stack, and the Sorter.
- **Bottom_Row**: The row below both columns of the Phone_Layout, containing only the Keypunch, horizontally centered.
- **Phone_Project**: The Playwright `chromium-mobile` project that runs at a 390 by 844 viewport.

## Requirements

### Requirement 1: Phone layout definition

**User Story:** As a phone user, I want the room laid out for a tall screen, so that the machines fill my screen instead of sitting in a small wide strip.

#### Acceptance Criteria

1. THE System SHALL define a Phone_Layout as a set of nine Station_Rects whose Station_Ids are exactly `keypunch`, `stack`, `reader`, `cardOutput`, `cpu`, `printer`, `sorter`, `tape`, and `tapeStorage`.
2. THE System SHALL arrange the Left_Column from top to bottom in the order Printer, CPU, Tape_Drive, Tape_Storage.
3. THE System SHALL arrange the Right_Column from top to bottom in the order Card_Reader, Card_Output, Card_Stack, Sorter.
4. THE System SHALL place the Keypunch in the Bottom_Row below both the Left_Column and the Right_Column.
5. THE System SHALL horizontally center the Keypunch's Station_Tile within the Room.
6. THE System SHALL horizontally center the CPU_Station's Station_Tile within the Room, so that the Wordmark appears centered on the page.
7. THE System SHALL lay out the Phone_Layout so that no two Station_Tiles overlap.
8. THE System SHALL lay out the Phone_Layout so that every Station_Tile lies entirely within the bounds of the Room.
9. THE System SHALL derive the Phone_Scene from the Phone_Layout through the same scene-layout pipeline used to derive the Desktop_Scene from the Desktop_Layout.

### Requirement 2: Layout selection by viewport width

**User Story:** As a user on any device, I want the room to pick the right layout for my screen, so that I see the tall layout on a phone and the wide layout on a desktop.

#### Acceptance Criteria

1. WHILE the viewport is a Phone_Viewport, THE System SHALL render the Room using the Phone_Scene as the Active_Scene.
2. WHILE the viewport is a Desktop_Viewport, THE System SHALL render the Room using the Desktop_Scene as the Active_Scene.
3. WHEN the viewport width crosses the Mobile_Breakpoint, THE System SHALL switch the Active_Scene to the layout that matches the new width.
4. WHILE the viewport is a Phone_Viewport, THE System SHALL frame the Home_View to the Home_Region derived from the Phone_Scene.
5. THE System SHALL render the Desktop_Scene on a Desktop_Viewport identically to the current desktop presentation, with no change to any Desktop_Layout Station_Rect, arrow route, label, or on-screen position.

### Requirement 3: Data-flow arrows in the phone layout

**User Story:** As a phone user, I want to see the same connections between machines, so that the data path reads the same as it does on desktop.

#### Acceptance Criteria

1. WHILE the Phone_Scene is the Active_Scene, THE System SHALL draw every connector in the Flow_Arrows graph, using the same connector pairs, direction, and dotted styling as the Desktop_Scene.
2. WHERE two connected Stations line up along a shared axis in the Phone_Layout, THE System SHALL draw the connector between them as a straight line.
3. THE System SHALL draw the `keypunch`→`stack` connector in the Phone_Scene using the Column_Gap_Route, so that the connector leaves the top of the Keypunch, runs up the gap between the Left_Column and the Right_Column, and arrives at the left side of the Card_Stack.
4. THE System SHALL draw the `stack`⇢`reader` connector in the Phone_Scene using the `aroundRight` Arrow_Route.
5. THE System SHALL route every Data_Flow_Arrow in the Phone_Scene so that no arrow path overlaps any Station_Tile other than the two Stations it connects.
6. THE System SHALL route every Data_Flow_Arrow in the Phone_Scene so that no arrow path overlaps any Station name label.
7. THE System SHALL route every Data_Flow_Arrow in the Phone_Scene so that no arrow path overlaps any other Data_Flow_Arrow's path.

### Requirement 4: Scene-dependent helpers accept the active scene

**User Story:** As a maintainer, I want the scene-layout helpers to work on whichever layout is active, so that the phone layout gets correct framing, callouts, and arrows without duplicating logic.

#### Acceptance Criteria

1. THE System SHALL compute the Home_Region from a caller-supplied scene rather than only from the Desktop_Scene.
2. THE System SHALL compute the collision-avoidance inputs for Callout placement from the Active_Scene.
3. THE System SHALL compute the arrow-coverage rectangles used for Callout and detail placement from the Active_Scene.
4. THE System SHALL preserve the existing behaviour of every scene-layout helper when the caller supplies the Desktop_Scene, so that desktop output is unchanged.

### Requirement 5: Room, arrows, callouts, tour, and focus use the active scene

**User Story:** As a phone user, I want zooming, callouts, hints, and arrows to match the layout I see, so that nothing points at the wrong place.

#### Acceptance Criteria

1. WHILE the viewport is a Phone_Viewport, THE System SHALL pass the Phone_Scene to the Data_Flow_Arrow renderer.
2. WHILE the viewport is a Phone_Viewport, THE System SHALL place every Callout for a focused Station using the Phone_Scene.
3. WHILE the viewport is a Phone_Viewport, THE System SHALL position every Tour_Hint using the Phone_Scene.
4. WHILE the viewport is a Phone_Viewport, THE System SHALL compute the Focus_Mode framing for a focused Station using the Phone_Scene.
5. WHEN the user opens a Station on a Phone_Viewport, THE System SHALL show the same controls, machine illustration, and panel content for that Station as on a Desktop_Viewport.

### Requirement 6: Intro splash alignment on phones

**User Story:** As a phone user, I want the opening title to line up with the room title, so that the intro resolves smoothly into the room.

#### Acceptance Criteria

1. WHILE the viewport is a Phone_Viewport, THE System SHALL position the Intro_Splash Wordmark using the Phone_Scene, so that the Intro_Splash title aligns with the CPU_Station Wordmark in the Phone_Scene.
2. WHILE the viewport is a Desktop_Viewport, THE System SHALL position the Intro_Splash Wordmark using the Desktop_Scene.
3. WHERE the browser reports the `prefers-reduced-motion: reduce` preference, THE System SHALL skip the Intro_Splash on a Phone_Viewport as it already does on a Desktop_Viewport.

### Requirement 7: Automated verification

**User Story:** As a maintainer, I want tests that prove the phone layout is correct, so that regressions are caught automatically.

#### Acceptance Criteria

1. THE System SHALL provide a unit test asserting that the Phone_Layout contains all nine Station_Ids of the Desktop_Layout.
2. THE System SHALL provide a unit test asserting that no two Station_Tiles in the Phone_Layout overlap.
3. THE System SHALL provide a unit test asserting that every Data_Flow_Arrow in the Phone_Scene avoids every Station_Tile other than the two Stations the arrow connects.
4. WHEN the command `npx vitest --run` is executed, THE System SHALL complete the test run with every test passing.
5. WHEN the command `npx playwright test --project=chromium-mobile` is executed, THE System SHALL complete the Phone_Project run with every test passing.
