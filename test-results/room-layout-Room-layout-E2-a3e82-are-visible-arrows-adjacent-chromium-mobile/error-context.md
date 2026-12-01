# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: room-layout.spec.ts >> Room layout (E2E_Layout_Check) >> Home_View: machines and labels do not overlap and are visible; arrows adjacent
- Location: tests\e2e\room-layout.spec.ts:424:3

# Error details

```
Error: [Home_View] keypunch machine overlaps the cpu label by 3.6px: {"x":172.42709350585938,"y":450.13665771484375,"width":53.84883117675781,"height":48.9517822265625,"id":"keypunch"} vs {"x":202.62974548339844,"y":452.01416015625,"width":6.497344970703125,"height":3.640411376953125,"id":"cpu"}

expect(received).toBeLessThanOrEqual(expected)

Expected: <= 2
Received:    3.640411376953125
```

# Page snapshot

```yaml
- 'application "Punchline room: the computer-room machines" [ref=e4]':
  - generic [ref=e5]:
    - button "Open Tape drive" [ref=e9] [cursor=pointer]:
      - generic [ref=e30]: Tape drive
    - button "Open Tape storage" [ref=e34] [cursor=pointer]:
      - generic [ref=e65]: Tape storage
    - button "Open Printer" [ref=e69] [cursor=pointer]:
      - generic [ref=e92]: Printer
    - generic [ref=e94]:
      - generic [aria-hidden]: punchline
      - button "Open CPU" [ref=e96] [cursor=pointer]:
        - generic [ref=e116]: CPU
    - button "Open Card output" [ref=e120] [cursor=pointer]:
      - generic [ref=e134]: Card output
    - button "Open Card stack" [ref=e138] [cursor=pointer]:
      - generic [ref=e161]: Card stack
    - button "Open Card reader" [ref=e165] [cursor=pointer]:
      - generic [ref=e182]: Card reader
    - button "Open Keypunch" [ref=e186] [cursor=pointer]:
      - generic [ref=e223]: Keypunch
    - button "Open Sorter" [ref=e227] [cursor=pointer]:
      - generic [ref=e250]: Sorter
```

# Test source

```ts
  153 |     if (box) out.push({ ...box, id });
  154 |   }
  155 |   return out;
  156 | }
  157 | 
  158 | /**
  159 |  * Wait for the Focus_Mode zoom transform to stop changing, so bounding boxes
  160 |  * are read AFTER the zoom spring settles (deterministic, no fixed sleep). Reads
  161 |  * the `.room__scene-zoom` transform matrix repeatedly and resolves once it is
  162 |  * stable across consecutive animation frames (or a safety timeout elapses).
  163 |  * Framer Motion drives the transform via rAF, so comparing frame-to-frame is
  164 |  * the reliable settle signal. The Home_View scene itself never pans or zooms,
  165 |  * so at Home this returns almost immediately (the identity transform is stable).
  166 |  */
  167 | async function waitForSceneStable(page: Page, timeoutMs = 6000): Promise<void> {
  168 |   const zoom = page.locator('.room__scene-zoom');
  169 |   await zoom.waitFor({ state: 'attached' });
  170 |   await zoom.evaluate((el, timeout) => {
  171 |     return new Promise<void>((resolve) => {
  172 |       let last = getComputedStyle(el).transform;
  173 |       let stableFrames = 0;
  174 |       const start = performance.now();
  175 |       const tick = () => {
  176 |         const now = getComputedStyle(el).transform;
  177 |         stableFrames = now === last ? stableFrames + 1 : 0;
  178 |         last = now;
  179 |         if (stableFrames >= 5 || performance.now() - start > timeout) {
  180 |           resolve();
  181 |           return;
  182 |         }
  183 |         requestAnimationFrame(tick);
  184 |       };
  185 |       requestAnimationFrame(tick);
  186 |     });
  187 |   }, timeoutMs);
  188 | }
  189 | 
  190 | /**
  191 |  * Run the layout check for the current view. `focusedId` is the station the
  192 |  * view is currently focused on, or null at the Home_View; it selects which
  193 |  * assertions apply (b/c are view-specific).
  194 |  */
  195 | async function runLayoutCheck(page: Page, focusedId: StationId | null): Promise<void> {
  196 |   const viewport = page.viewportSize() ?? { width: 1440, height: 900 };
  197 |   const label = focusedId === null ? 'Home_View' : `focused:${focusedId}`;
  198 | 
  199 |   // --- Collect the VISIBLE machine and label boxes on-screen, tagged by the
  200 |   // station they belong to (so same-station pairs can be skipped). ---
  201 |   const machineBoxesRaw = await taggedBoxes(
  202 |     page,
  203 |     (id) => `[data-station="${id}"] [data-role="machine"]`,
  204 |   );
  205 |   const labelBoxesRaw = await taggedBoxes(
  206 |     page,
  207 |     (id) => `[data-testid="station-label-${id}"]`,
  208 |   );
  209 | 
  210 |   const visibleMachines = machineBoxesRaw.filter(
  211 |     (b) => isNonZero(b) && intersectsViewport(b, viewport),
  212 |   );
  213 |   const visibleLabels = labelBoxesRaw.filter(
  214 |     (b) => isNonZero(b) && intersectsViewport(b, viewport),
  215 |   );
  216 | 
  217 |   const OVERLAP_TOLERANCE = 2; // px of interpenetration treated as "touching"
  218 | 
  219 |   // (a) NO OVERLAP (18.4) — applied at the fixed fit-to-screen Home_View, where
  220 |   // the whole room schematic is on show at one scale. At a FOCUSED station the
  221 |   // scene is intentionally zoomed to fill the focused tile, which crowds the
  222 |   // neighbouring machines into the viewport so their bounding boxes legitimately
  223 |   // overlap; that is the zoom, not a layout fault (Requirement 18.2/18.4). At a
  224 |   // focused station we instead verify the focused station's OWN machine does not
  225 |   // overlap its OWN label (18.3), and leave neighbour crowding alone.
  226 |   if (focusedId === null) {
  227 |     // machine↔machine: no two VISIBLE machine boxes interpenetrate beyond the
  228 |     // small abutment tolerance (neighbouring fractional tiles share edges).
  229 |     for (let i = 0; i < visibleMachines.length; i++) {
  230 |       for (let j = i + 1; j < visibleMachines.length; j++) {
  231 |         const a = visibleMachines[i]!;
  232 |         const b = visibleMachines[j]!;
  233 |         const depth = overlapDepth(a, b);
  234 |         expect(
  235 |           depth,
  236 |           `[${label}] ${a.id} machine overlaps ${b.id} machine by ${depth.toFixed(1)}px ` +
  237 |             `(area ${overlapArea(a, b).toFixed(0)}): ${JSON.stringify(a)} vs ${JSON.stringify(b)}`,
  238 |         ).toBeLessThanOrEqual(OVERLAP_TOLERANCE);
  239 |       }
  240 |     }
  241 |     // machine↔label: no machine box interpenetrates a DIFFERENT station's
  242 |     // label box. A machine's art SVG bounding box overlapping its OWN tile's
  243 |     // label (the label sits directly below the art in the same tile) is not a
  244 |     // layout collision, so same-station pairs are skipped.
  245 |     for (const m of visibleMachines) {
  246 |       for (const l of visibleLabels) {
  247 |         if (m.id === l.id) continue;
  248 |         const depth = overlapDepth(m, l);
  249 |         expect(
  250 |           depth,
  251 |           `[${label}] ${m.id} machine overlaps the ${l.id} label by ${depth.toFixed(1)}px: ` +
  252 |             `${JSON.stringify(m)} vs ${JSON.stringify(l)}`,
> 253 |         ).toBeLessThanOrEqual(OVERLAP_TOLERANCE);
      |           ^ Error: [Home_View] keypunch machine overlaps the cpu label by 3.6px: {"x":172.42709350585938,"y":450.13665771484375,"width":53.84883117675781,"height":48.9517822265625,"id":"keypunch"} vs {"x":202.62974548339844,"y":452.01416015625,"width":6.497344970703125,"height":3.640411376953125,"id":"cpu"}
  254 |       }
  255 |     }
  256 |   }
  257 | 
  258 |   // (b) VISIBILITY / NON-ZERO (18.5).
  259 |   if (focusedId === null) {
  260 |     // At Home the whole scene is fit to the screen, so EVERY machine and label
  261 |     // must be visible and non-zero.
  262 |     for (const id of STATION_IDS) {
  263 |       const machine = await page
  264 |         .locator(`[data-station="${id}"] [data-role="machine"]`)
  265 |         .boundingBox();
  266 |       const lbl = await page
  267 |         .locator(`[data-testid="station-label-${id}"]`)
  268 |         .boundingBox();
  269 |       expect(
  270 |         isNonZero(machine),
  271 |         `[${label}] ${id} machine must be visible/non-zero, got ${JSON.stringify(machine)}`,
  272 |       ).toBe(true);
  273 |       expect(
  274 |         isNonZero(lbl),
  275 |         `[${label}] ${id} label must be visible/non-zero, got ${JSON.stringify(lbl)}`,
  276 |       ).toBe(true);
  277 |     }
  278 |   } else {
  279 |     // At a focused station: THAT station's machine + label must be intact,
  280 |     // visible, and non-zero. This directly covers the bug where a focused
  281 |     // machine's art vanished and its label shrank into a scrolling box.
  282 |     const machine = await page
  283 |       .locator(`[data-station="${focusedId}"] [data-role="machine"]`)
  284 |       .boundingBox();
  285 |     const labelLoc = page.locator(`[data-testid="station-label-${focusedId}"]`);
  286 |     const labelBox = await labelLoc.boundingBox();
  287 |     expect(
  288 |       isNonZero(machine),
  289 |       `[${label}] focused machine must be visible/non-zero, got ${JSON.stringify(machine)}`,
  290 |     ).toBe(true);
  291 |     expect(
  292 |       isNonZero(labelBox),
  293 |       `[${label}] focused label must be visible/non-zero, got ${JSON.stringify(labelBox)}`,
  294 |     ).toBe(true);
  295 | 
  296 |     // The focused label must NOT scroll — labels never get a scrollbar (2.10).
  297 |     const SCROLL_SLACK = 4;
  298 |     const labelOverflow = await labelLoc.evaluate((el) => ({
  299 |       scrollHeight: el.scrollHeight,
  300 |       clientHeight: el.clientHeight,
  301 |       scrollWidth: el.scrollWidth,
  302 |       clientWidth: el.clientWidth,
  303 |     }));
  304 |     expect(
  305 |       labelOverflow.scrollHeight,
  306 |       `[${label}] label must not scroll vertically (${JSON.stringify(labelOverflow)})`,
  307 |     ).toBeLessThanOrEqual(labelOverflow.clientHeight + SCROLL_SLACK);
  308 |     expect(
  309 |       labelOverflow.scrollWidth,
  310 |       `[${label}] label must not scroll horizontally (${JSON.stringify(labelOverflow)})`,
  311 |     ).toBeLessThanOrEqual(labelOverflow.clientWidth + SCROLL_SLACK);
  312 | 
  313 |     // The focused station's OWN machine must not overlap its OWN label (18.3).
  314 |     if (isNonZero(machine) && isNonZero(labelBox)) {
  315 |       const depth = overlapDepth(machine, labelBox);
  316 |       expect(
  317 |         depth,
  318 |         `[${label}] focused machine overlaps its own label by ${depth.toFixed(1)}px: ` +
  319 |           `${JSON.stringify(machine)} vs ${JSON.stringify(labelBox)}`,
  320 |       ).toBeLessThanOrEqual(OVERLAP_TOLERANCE);
  321 |     }
  322 |   }
  323 | 
  324 |   // (c) ARROW-ENDPOINT ADJACENCY (18.6) — the data-flow arrows are a STATIC,
  325 |   // always-visible layer, so this runs at the Home_View (where the whole
  326 |   // schematic is on show at one fit scale). For EVERY FLOW_ARROWS connector we
  327 |   // assert its path exists in the DOM (by `data-arrow`) and its bounding box
  328 |   // comes within a 20px tolerance of BOTH connected tile boxes — adjacent, not
  329 |   // floating far away. We use the arrow bbox corners nearest each tile rather
  330 |   // than exact SVG endpoints, which boundingBox() does not expose.
  331 |   if (focusedId === null) {
  332 |     // Nominal ~12 world-px outward gap scaled by the fit scale, plus slack for
  333 |     // the rounded head/elbow and sub-pixel rendering.
  334 |     const ADJACENCY_TOLERANCE = 20;
  335 | 
  336 |     for (const arrow of FLOW_ARROWS) {
  337 |       const arrowLoc = page.locator(`[data-arrow="${arrow.from}->${arrow.to}"]`);
  338 |       // The arrow must always be present in the static layer.
  339 |       await expect(
  340 |         arrowLoc,
  341 |         `[${label}] static arrow ${arrow.from}->${arrow.to} must be attached`,
  342 |       ).toBeAttached();
  343 | 
  344 |       const arrowBox = await arrowLoc.boundingBox();
  345 |       const fromBox = await page.locator(`[data-station="${arrow.from}"]`).boundingBox();
  346 |       const toBox = await page.locator(`[data-station="${arrow.to}"]`).boundingBox();
  347 | 
  348 |       expect(
  349 |         isNonZero(arrowBox),
  350 |         `[${label}] arrow ${arrow.from}->${arrow.to} must have a non-zero box`,
  351 |       ).toBe(true);
  352 |       expect(
  353 |         isNonZero(fromBox) && isNonZero(toBox),
```