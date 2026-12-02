/**
 * room-layout.spec.ts — end-to-end layout check for the Punchline room.
 *
 * Loads the running app in a real browser and checks what is ACTUALLY drawn,
 * using on-screen bounding boxes:
 *
 *  Home view
 *   - no two on-screen machines overlap, and no label overlaps another machine;
 *   - every machine has a real, non-zero size;
 *   - every data-flow arrow starts and ends right next to the machines it
 *     connects (no floating arrows).
 *
 *  Focus mode (every station)
 *   - clicking a machine opens its info panel;
 *   - the machine is on screen and not hidden behind the panel, and neither
 *     is its label;
 *   - Escape returns home and closes the panel.
 *
 * Station ids and arrow pairs mirror src/lib/stations.ts as plain literals so
 * the spec only reads the rendered DOM.
 */

import { test, expect, type Page } from '@playwright/test';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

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

const FLOW_ARROWS: ReadonlyArray<{ from: StationId; to: StationId }> = [
  { from: 'tape', to: 'cpu' },
  { from: 'tape', to: 'tapeStorage' },
  { from: 'cpu', to: 'printer' },
  { from: 'cpu', to: 'reader' },
  { from: 'cpu', to: 'cardOutput' },
  { from: 'cardOutput', to: 'stack' },
  { from: 'stack', to: 'reader' },
  { from: 'keypunch', to: 'stack' },
  { from: 'stack', to: 'sorter' },
];

/**
 * How close (screen px) an arrow's drawn line must end to its machine (art or
 * label). The line stops at the arrowhead's base, and the head's tip reaches
 * the rest of the way, so allow the gap plus one arrowhead.
 */
const ADJACENT_PX = 40;

function overlapDepth(a: Box, b: Box): number {
  const ix = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const iy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return ix > 0 && iy > 0 ? Math.min(ix, iy) : 0;
}

function union(a: Box, b: Box): Box {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

function distToBox(p: { x: number; y: number }, r: Box): number {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.width));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.height));
  return Math.hypot(dx, dy);
}

function onScreen(b: Box, vw: number, vh: number): boolean {
  return b.x < vw && b.y < vh && b.x + b.width > 0 && b.y + b.height > 0;
}

async function machineBox(page: Page, id: StationId): Promise<Box> {
  const box = await page.locator(`[data-station="${id}"] [data-role="machine"]`).boundingBox();
  if (!box) throw new Error(`no machine box for ${id}`);
  return box;
}

async function labelBox(page: Page, id: StationId): Promise<Box> {
  const box = await page.getByTestId(`station-label-${id}`).boundingBox();
  if (!box) throw new Error(`no label box for ${id}`);
  return box;
}

/** Wait until the camera (scene viewBox) stops changing. */
async function waitForCamera(page: Page): Promise<void> {
  let last = '';
  for (let i = 0; i < 40; i++) {
    const vb = (await page.locator('svg.room__scene').getAttribute('viewBox')) ?? '';
    if (vb === last && vb !== '') return;
    last = vb;
    await page.waitForTimeout(100);
  }
}

/** Screen-space start and end points of an arrow path. */
async function arrowEnds(page: Page, key: string) {
  return page.locator(`path[data-arrow="${key}"]`).evaluate((el) => {
    const path = el as SVGPathElement;
    const ctm = path.getScreenCTM();
    if (!ctm) throw new Error('no CTM');
    const len = path.getTotalLength();
    const toScreen = (p: DOMPoint) => {
      const s = new DOMPoint(p.x, p.y).matrixTransform(ctm);
      return { x: s.x, y: s.y };
    };
    return { start: toScreen(path.getPointAtLength(0)), end: toScreen(path.getPointAtLength(len)) };
  });
}

test.describe('Room layout', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-station="cpu"]')).toBeAttached({ timeout: 15000 });
    await waitForCamera(page);
  });

  test('home: no overlaps, everything visible, arrows touch their machines', async ({ page }) => {
    const vp = page.viewportSize()!;
    const machines = new Map<StationId, Box>();
    const labels = new Map<StationId, Box>();
    for (const id of STATION_IDS) {
      machines.set(id, await machineBox(page, id));
      labels.set(id, await labelBox(page, id));
    }

    for (const id of STATION_IDS) {
      const m = machines.get(id)!;
      expect(m.width, `${id} machine width`).toBeGreaterThan(0);
      expect(m.height, `${id} machine height`).toBeGreaterThan(0);
    }

    const visible = STATION_IDS.filter((id) => onScreen(machines.get(id)!, vp.width, vp.height));
    for (let i = 0; i < visible.length; i++) {
      for (let j = 0; j < visible.length; j++) {
        if (i === j) continue;
        const a = visible[i]!;
        const b = visible[j]!;
        if (i < j) {
          expect(overlapDepth(machines.get(a)!, machines.get(b)!), `${a} overlaps ${b}`).toBeLessThanOrEqual(1);
        }
        expect(overlapDepth(labels.get(a)!, machines.get(b)!), `${a} label overlaps ${b}`).toBeLessThanOrEqual(1);
      }
    }

    // The CPU's wordmark sits above its art, so arrows may meet it there.
    const withWordmark = (id: StationId, b: Box): Box =>
      id === 'cpu' ? { ...b, y: b.y - b.height * 0.6, height: b.height * 1.6 } : b;

    // ADJACENT_PX is in world px; scale it to screen px at the current zoom.
    const vbW = Number(((await page.locator('svg.room__scene').getAttribute('viewBox')) ?? '0 0 1 1').split(' ')[2]);
    const adjacent = ADJACENT_PX * Math.max(1, vp.width / vbW);
    for (const arrow of FLOW_ARROWS) {
      const key = `${arrow.from}->${arrow.to}`;
      const { start, end } = await arrowEnds(page, key);
      const from = withWordmark(arrow.from, union(machines.get(arrow.from)!, labels.get(arrow.from)!));
      const to = withWordmark(arrow.to, union(machines.get(arrow.to)!, labels.get(arrow.to)!));
      expect(distToBox(start, from), `${key} start floats`).toBeLessThanOrEqual(adjacent);
      expect(distToBox(end, to), `${key} end floats`).toBeLessThanOrEqual(adjacent);
    }
  });

  test('home: Tab reaches stations in data-flow order, keypunch first', async ({ page }) => {
    const expected = ['keypunch', 'stack', 'reader', 'cpu', 'tape', 'tapeStorage', 'cardOutput', 'printer', 'sorter'];
    const seen: string[] = [];
    for (let i = 0; i < 40 && seen.length < expected.length; i++) {
      await page.keyboard.press('Tab');
      const id = await page.evaluate(() => document.activeElement?.getAttribute('data-station') ?? null);
      if (id) seen.push(id);
    }
    expect(seen).toEqual(expected);
  });

  test('keypunch panel: primary button is in the viewport at 1440x900', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId('station-keypunch').dispatchEvent('click');
    await expect(page.locator('.room__panel')).toBeVisible();
    await waitForCamera(page);
    await expect(page.getByRole('button', { name: 'Punch it' })).toBeInViewport({ ratio: 1 });
  });

  for (const id of STATION_IDS) {
    test(`focus "${id}": machine beside the panel, Escape returns home`, async ({ page }) => {
      const vp = page.viewportSize()!;
      await page.getByTestId(`station-${id}`).dispatchEvent('click');
      const panel = page.locator('.room__panel');
      await expect(panel).toBeVisible();
      await waitForCamera(page);

      const m = await machineBox(page, id);
      const l = await labelBox(page, id);
      const p = (await panel.boundingBox())!;
      expect(m.width).toBeGreaterThan(0);
      expect(m.height).toBeGreaterThan(0);
      expect(m.x, 'machine off left edge').toBeGreaterThanOrEqual(-1);
      expect(m.y, 'machine off top edge').toBeGreaterThanOrEqual(-1);
      expect(m.x + m.width, 'machine off right edge').toBeLessThanOrEqual(vp.width + 1);
      expect(overlapDepth(m, p), 'machine hidden behind panel').toBeLessThanOrEqual(1);
      expect(overlapDepth(l, p), 'label hidden behind panel').toBeLessThanOrEqual(1);

      // Callouts: their label boxes must not overlap the machine or each other.
      const calloutBoxes: Box[] = [];
      const boxLocs = page.locator('[data-testid="callout-box"]');
      const nBoxes = await boxLocs.count();
      for (let i = 0; i < nBoxes; i++) {
        const b = await boxLocs.nth(i).boundingBox();
        if (b) calloutBoxes.push(b);
      }
      for (let i = 0; i < calloutBoxes.length; i++) {
        const cb = calloutBoxes[i]!;
        expect(cb.width, `${id} callout ${i} width`).toBeGreaterThan(0);
        expect(cb.height, `${id} callout ${i} height`).toBeGreaterThan(0);
        expect(overlapDepth(cb, m), `${id} callout ${i} overlaps machine`).toBeLessThanOrEqual(2);
        for (let j = i + 1; j < calloutBoxes.length; j++) {
          expect(
            overlapDepth(cb, calloutBoxes[j]!),
            `${id} callouts ${i}/${j} overlap`,
          ).toBeLessThanOrEqual(2);
        }
      }

      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
    });
  }
});
