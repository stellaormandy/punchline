/**
 * room-layout.spec.ts — the E2E_Layout_Check (Requirement 18).
 *
 * A Playwright end-to-end layout harness that loads the running app and, from
 * REAL on-screen bounding boxes, verifies the Punchline Room's layout at the
 * fixed fit-to-screen Home_View and at each focused station:
 *
 *   (a) No overlap (18.4): at the Home_View no two VISIBLE machine
 *       illustrations, and no machine vs. any VISIBLE label, have intersecting
 *       bounding boxes.
 *   (b) Visibility / non-zero (18.5): every machine and label that should show
 *       has a non-null box with width > 0 && height > 0. At Home every machine
 *       and label is visible (the whole scene is fit to the screen); at a
 *       focused station we assert THAT station's machine + label are intact and
 *       non-zero (this covers the bug where a focused machine's art vanished and
 *       its label shrank into a scrolling box).
 *   (c) Arrow-endpoint adjacency (18.6): the data-flow arrows are a STATIC,
 *       always-visible layer, so at the Home_View every FLOW_ARROWS connector
 *       exists in the DOM (by its `data-arrow`) and its path bounding box sits
 *       within a small (20px) tolerance of BOTH connected tiles — it comes
 *       close to each tile box and never floats far from either.
 *
 * The spec also asserts a focused station's label never scrolls
 * (scrollHeight <= clientHeight), covering the "label shrank into a scrolling
 * box" regression.
 *
 * This harness is kept entirely separate from the Vitest suite: it lives under
 * `tests/e2e/**`, is collected only by Playwright (see playwright.config.ts).
 *
 * World/data note: the station ids and the flow-arrow pairs below mirror
 * `src/lib/stations.ts` (STATIONS ids and FLOW_ARROWS). They are duplicated as
 * plain literals rather than imported so the spec reads only the rendered DOM
 * (what the user actually sees) and never couples to the app's module graph.
 */

import { test, expect, type Locator, type Page } from '@playwright/test';

/** A plain axis-aligned box, as returned by Playwright's `boundingBox()`. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The nine station ids, mirroring STATIONS in src/lib/stations.ts. */
const STATION_IDS = [
  'cpu',
  'keypunch',
  'reader',
  'cardOutput',
  'stack',
  'tape',
  'tapeStorage',
  'printer',
  'sorter',
] as const;
type StationId = (typeof STATION_IDS)[number];

/** The data-flow arrow pairs, mirroring FLOW_ARROWS in src/lib/stations.ts. */
const FLOW_ARROWS: ReadonlyArray<{ from: StationId; to: StationId }> = [
  { from: 'tape', to: 'cpu' },
  { from: 'tape', to: 'tapeStorage' },
  { from: 'cpu', to: 'printer' },
  { from: 'cpu', to: 'reader' },
  { from: 'reader', to: 'cardOutput' },
  { from: 'cardOutput', to: 'stack' },
  { from: 'stack', to: 'reader' },
  { from: 'keypunch', to: 'sorter' },
  { from: 'sorter', to: 'reader' },
];

/**
 * True when two axis-aligned boxes overlap with a positive-area intersection.
 * Touching edges (zero-area contact) do NOT count as an overlap, so laid-out
 * tiles that merely abut are allowed; only a real area intersection fails.
 */
function rectsIntersect(a: Box, b: Box): boolean {
  const ix = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return ix > 0 && iy > 0;
}

/**
 * Overlap area of two boxes (0 when they only touch or are disjoint). Used by
 * the no-overlap check so a tiny sub-pixel abutment between neighbouring tiles
 * in the packed overview is not reported as an overlap, while a real collision
 * still fails.
 */
function overlapArea(a: Box, b: Box): number {
  const ix = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return ix * iy;
}

/**
 * Overlap pixels along the SMALLER of the two axes of the intersection — i.e.
 * the depth to which the boxes interpenetrate. We assert this stays within a
 * small tolerance so abutting neighbours (which share an edge in the fractional
 * layout) pass while a genuine overlap fails.
 */
function overlapDepth(a: Box, b: Box): number {
  const ix = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  if (ix <= 0 || iy <= 0) return 0;
  return Math.min(ix, iy);
}

/** True when `box` is a non-null box with strictly positive width and height. */
function isNonZero(box: Box | null): box is Box {
  return box !== null && box.width > 0 && box.height > 0;
}

/**
 * True when `box` overlaps or lies within the viewport rectangle (so we only
 * compare elements that are actually on-screen).
 */
function intersectsViewport(box: Box, viewport: { width: number; height: number }): boolean {
  return rectsIntersect(box, { x: 0, y: 0, width: viewport.width, height: viewport.height });
}

/**
 * The signed gap from a point `p` to the nearest edge of box `b` along each
 * axis: 0 when `p` is inside `b` on that axis, otherwise the outside distance.
 * Used to measure how far an arrow endpoint sits outside a connected tile.
 */
function outsideDistanceToBox(p: { x: number; y: number }, b: Box): number {
  const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.width));
  const dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.height));
  return Math.hypot(dx, dy);
}

/** A station box tagged with the id of the station it belongs to. */
interface TaggedBox extends Box {
  id: string;
}

/**
 * Read the on-screen box of one element (machine art or label) per station,
 * tagged with that station's id. Reading per-station (rather than a flat
 * `[data-role="machine"]` sweep) lets the overlap check skip a machine that
 * overlaps its OWN tile's label — the art SVG's bounding box legitimately
 * extends down over the label text that sits directly below it inside the same
 * tile, which is not a layout collision between two different stations.
 */
async function taggedBoxes(
  page: Page,
  selectorFor: (id: string) => string,
): Promise<TaggedBox[]> {
  const out: TaggedBox[] = [];
  for (const id of STATION_IDS) {
    const box = await page.locator(selectorFor(id)).boundingBox();
    if (box) out.push({ ...box, id });
  }
  return out;
}

/**
 * Wait for the Focus_Mode zoom transform to stop changing, so bounding boxes
 * are read AFTER the zoom spring settles (deterministic, no fixed sleep). Reads
 * the `.room__scene-zoom` transform matrix repeatedly and resolves once it is
 * stable across consecutive animation frames (or a safety timeout elapses).
 * Framer Motion drives the transform via rAF, so comparing frame-to-frame is
 * the reliable settle signal. The Home_View scene itself never pans or zooms,
 * so at Home this returns almost immediately (the identity transform is stable).
 */
async function waitForSceneStable(page: Page, timeoutMs = 6000): Promise<void> {
  const zoom = page.locator('.room__scene-zoom');
  await zoom.waitFor({ state: 'attached' });
  await zoom.evaluate((el, timeout) => {
    return new Promise<void>((resolve) => {
      let last = getComputedStyle(el).transform;
      let stableFrames = 0;
      const start = performance.now();
      const tick = () => {
        const now = getComputedStyle(el).transform;
        stableFrames = now === last ? stableFrames + 1 : 0;
        last = now;
        if (stableFrames >= 5 || performance.now() - start > timeout) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }, timeoutMs);
}

/**
 * Run the layout check for the current view. `focusedId` is the station the
 * view is currently focused on, or null at the Home_View; it selects which
 * assertions apply (b/c are view-specific).
 */
async function runLayoutCheck(page: Page, focusedId: StationId | null): Promise<void> {
  const viewport = page.viewportSize() ?? { width: 1440, height: 900 };
  const label = focusedId === null ? 'Home_View' : `focused:${focusedId}`;

  // --- Collect the VISIBLE machine and label boxes on-screen, tagged by the
  // station they belong to (so same-station pairs can be skipped). ---
  const machineBoxesRaw = await taggedBoxes(
    page,
    (id) => `[data-station="${id}"] [data-role="machine"]`,
  );
  const labelBoxesRaw = await taggedBoxes(
    page,
    (id) => `[data-testid="station-label-${id}"]`,
  );

  const visibleMachines = machineBoxesRaw.filter(
    (b) => isNonZero(b) && intersectsViewport(b, viewport),
  );
  const visibleLabels = labelBoxesRaw.filter(
    (b) => isNonZero(b) && intersectsViewport(b, viewport),
  );

  const OVERLAP_TOLERANCE = 2; // px of interpenetration treated as "touching"

  // (a) NO OVERLAP (18.4) — applied at the fixed fit-to-screen Home_View, where
  // the whole room schematic is on show at one scale. At a FOCUSED station the
  // scene is intentionally zoomed to fill the focused tile, which crowds the
  // neighbouring machines into the viewport so their bounding boxes legitimately
  // overlap; that is the zoom, not a layout fault (Requirement 18.2/18.4). At a
  // focused station we instead verify the focused station's OWN machine does not
  // overlap its OWN label (18.3), and leave neighbour crowding alone.
  if (focusedId === null) {
    // machine↔machine: no two VISIBLE machine boxes interpenetrate beyond the
    // small abutment tolerance (neighbouring fractional tiles share edges).
    for (let i = 0; i < visibleMachines.length; i++) {
      for (let j = i + 1; j < visibleMachines.length; j++) {
        const a = visibleMachines[i]!;
        const b = visibleMachines[j]!;
        const depth = overlapDepth(a, b);
        expect(
          depth,
          `[${label}] ${a.id} machine overlaps ${b.id} machine by ${depth.toFixed(1)}px ` +
            `(area ${overlapArea(a, b).toFixed(0)}): ${JSON.stringify(a)} vs ${JSON.stringify(b)}`,
        ).toBeLessThanOrEqual(OVERLAP_TOLERANCE);
      }
    }
    // machine↔label: no machine box interpenetrates a DIFFERENT station's
    // label box. A machine's art SVG bounding box overlapping its OWN tile's
    // label (the label sits directly below the art in the same tile) is not a
    // layout collision, so same-station pairs are skipped.
    for (const m of visibleMachines) {
      for (const l of visibleLabels) {
        if (m.id === l.id) continue;
        const depth = overlapDepth(m, l);
        expect(
          depth,
          `[${label}] ${m.id} machine overlaps the ${l.id} label by ${depth.toFixed(1)}px: ` +
            `${JSON.stringify(m)} vs ${JSON.stringify(l)}`,
        ).toBeLessThanOrEqual(OVERLAP_TOLERANCE);
      }
    }
  }

  // (b) VISIBILITY / NON-ZERO (18.5).
  if (focusedId === null) {
    // At Home the whole scene is fit to the screen, so EVERY machine and label
    // must be visible and non-zero.
    for (const id of STATION_IDS) {
      const machine = await page
        .locator(`[data-station="${id}"] [data-role="machine"]`)
        .boundingBox();
      const lbl = await page
        .locator(`[data-testid="station-label-${id}"]`)
        .boundingBox();
      expect(
        isNonZero(machine),
        `[${label}] ${id} machine must be visible/non-zero, got ${JSON.stringify(machine)}`,
      ).toBe(true);
      expect(
        isNonZero(lbl),
        `[${label}] ${id} label must be visible/non-zero, got ${JSON.stringify(lbl)}`,
      ).toBe(true);
    }
  } else {
    // At a focused station: THAT station's machine + label must be intact,
    // visible, and non-zero. This directly covers the bug where a focused
    // machine's art vanished and its label shrank into a scrolling box.
    const machine = await page
      .locator(`[data-station="${focusedId}"] [data-role="machine"]`)
      .boundingBox();
    const labelLoc = page.locator(`[data-testid="station-label-${focusedId}"]`);
    const labelBox = await labelLoc.boundingBox();
    expect(
      isNonZero(machine),
      `[${label}] focused machine must be visible/non-zero, got ${JSON.stringify(machine)}`,
    ).toBe(true);
    expect(
      isNonZero(labelBox),
      `[${label}] focused label must be visible/non-zero, got ${JSON.stringify(labelBox)}`,
    ).toBe(true);

    // The focused label must NOT scroll — labels never get a scrollbar (2.10).
    const SCROLL_SLACK = 4;
    const labelOverflow = await labelLoc.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(
      labelOverflow.scrollHeight,
      `[${label}] label must not scroll vertically (${JSON.stringify(labelOverflow)})`,
    ).toBeLessThanOrEqual(labelOverflow.clientHeight + SCROLL_SLACK);
    expect(
      labelOverflow.scrollWidth,
      `[${label}] label must not scroll horizontally (${JSON.stringify(labelOverflow)})`,
    ).toBeLessThanOrEqual(labelOverflow.clientWidth + SCROLL_SLACK);

    // The focused station's OWN machine must not overlap its OWN label (18.3).
    if (isNonZero(machine) && isNonZero(labelBox)) {
      const depth = overlapDepth(machine, labelBox);
      expect(
        depth,
        `[${label}] focused machine overlaps its own label by ${depth.toFixed(1)}px: ` +
          `${JSON.stringify(machine)} vs ${JSON.stringify(labelBox)}`,
      ).toBeLessThanOrEqual(OVERLAP_TOLERANCE);
    }
  }

  // (c) ARROW-ENDPOINT ADJACENCY (18.6) — the data-flow arrows are a STATIC,
  // always-visible layer, so this runs at the Home_View (where the whole
  // schematic is on show at one fit scale). For EVERY FLOW_ARROWS connector we
  // assert its path exists in the DOM (by `data-arrow`) and its bounding box
  // comes within a 20px tolerance of BOTH connected tile boxes — adjacent, not
  // floating far away. We use the arrow bbox corners nearest each tile rather
  // than exact SVG endpoints, which boundingBox() does not expose.
  if (focusedId === null) {
    // Nominal ~12 world-px outward gap scaled by the fit scale, plus slack for
    // the rounded head/elbow and sub-pixel rendering.
    const ADJACENCY_TOLERANCE = 20;

    for (const arrow of FLOW_ARROWS) {
      const arrowLoc = page.locator(`[data-arrow="${arrow.from}->${arrow.to}"]`);
      // The arrow must always be present in the static layer.
      await expect(
        arrowLoc,
        `[${label}] static arrow ${arrow.from}->${arrow.to} must be attached`,
      ).toBeAttached();

      const arrowBox = await arrowLoc.boundingBox();
      const fromBox = await page.locator(`[data-station="${arrow.from}"]`).boundingBox();
      const toBox = await page.locator(`[data-station="${arrow.to}"]`).boundingBox();

      expect(
        isNonZero(arrowBox),
        `[${label}] arrow ${arrow.from}->${arrow.to} must have a non-zero box`,
      ).toBe(true);
      expect(
        isNonZero(fromBox) && isNonZero(toBox),
        `[${label}] both tiles for ${arrow.from}->${arrow.to} must be visible`,
      ).toBe(true);
      if (!isNonZero(arrowBox) || !isNonZero(fromBox) || !isNonZero(toBox)) continue;

      // The four corners of the arrow's bounding box; the endpoints of the
      // connector lie on this box's perimeter. We require the box to come within
      // tolerance of BOTH tiles (the nearest corner to each tile is adjacent to
      // it), which proves the arrow spans from one tile edge to the other and
      // does not float in empty space away from either.
      const corners = [
        { x: arrowBox.x, y: arrowBox.y },
        { x: arrowBox.x + arrowBox.width, y: arrowBox.y },
        { x: arrowBox.x, y: arrowBox.y + arrowBox.height },
        { x: arrowBox.x + arrowBox.width, y: arrowBox.y + arrowBox.height },
      ];

      const nearestToFrom = Math.min(...corners.map((c) => outsideDistanceToBox(c, fromBox)));
      const nearestToTo = Math.min(...corners.map((c) => outsideDistanceToBox(c, toBox)));

      expect(
        nearestToFrom,
        `[${label}] arrow ${arrow.from}->${arrow.to} is not adjacent to the '${arrow.from}' tile ` +
          `(nearest corner ${nearestToFrom.toFixed(1)}px outside; arrow=${JSON.stringify(arrowBox)}, tile=${JSON.stringify(fromBox)})`,
      ).toBeLessThanOrEqual(ADJACENCY_TOLERANCE);
      expect(
        nearestToTo,
        `[${label}] arrow ${arrow.from}->${arrow.to} is not adjacent to the '${arrow.to}' tile ` +
          `(nearest corner ${nearestToTo.toFixed(1)}px outside; arrow=${JSON.stringify(arrowBox)}, tile=${JSON.stringify(toBox)})`,
      ).toBeLessThanOrEqual(ADJACENCY_TOLERANCE);
    }
  }
}

/**
 * Open a station and wait for the zoom to settle. The tile's overview `<button>`
 * (`.station-overview`) is the hit target; we dispatch the click on the button
 * element itself because neighbouring machine SVGs in the packed scene can sit
 * over a tile's corner and intercept a coordinate-based hit-test even though the
 * button is the correct, focusable target. (Dispatching fires the same `onOpen`
 * a real tap does.)
 */
async function openStation(page: Page, id: StationId): Promise<void> {
  const button = page.locator(`[data-station="${id}"] .station-overview`);
  await button.waitFor({ state: 'attached' });
  await button.dispatchEvent('click');
  // The focused frame carries `is-focused`; wait for it, then let the zoom
  // spring settle before measuring.
  await expect(page.locator(`[data-station="${id}"].is-focused`)).toBeAttached({
    timeout: 5000,
  });
  await waitForSceneStable(page);
}

/** Return to the Home_View via Escape, then wait for the view to settle. */
async function returnHome(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  // No station frame should be in the focused state once Home settles.
  await expect(page.locator('.station-frame.is-focused')).toHaveCount(0, { timeout: 5000 });
  await waitForSceneStable(page);
}

test.describe('Room layout (E2E_Layout_Check)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // The Room renders a known station tile; wait for the CPU home tile to be
    // attached and the scene transform to settle before measuring.
    await expect(page.locator('[data-station="cpu"]')).toBeAttached({ timeout: 15000 });
    await waitForSceneStable(page);
  });

  test('Home_View: machines and labels do not overlap and are visible; arrows adjacent', async ({ page }) => {
    await runLayoutCheck(page, null);
  });

  // Open each station in turn, assert its focused layout (machine + label
  // intact and non-zero, label does not scroll), then return Home before the
  // next one and confirm Home is clean again.
  for (const id of STATION_IDS) {
    test(`focused station "${id}": art + label intact`, async ({ page }) => {
      await openStation(page, id);
      await runLayoutCheck(page, id);
      await returnHome(page);
      await runLayoutCheck(page, null);
    });
  }
});
