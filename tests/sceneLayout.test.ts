/**
 * tests/sceneLayout.test.ts
 * Unit + property tests for the drawn room layout, arrow routing and camera.
 *
 * These guard the exact things that went wrong visually before:
 *  - machines must be drawn inside their tiles, never overlapping each other;
 *  - every arrow must start and end right next to the machines it connects
 *    (no floating arrows);
 *  - the camera must always contain the region it is asked to frame, at the
 *    screen's aspect ratio (no letterboxing), for any screen size.
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  ARROW_GAP,
  HOME_REGION,
  SCENE,
  arrowGeometry,
  fitAspect,
  focusRegion,
  frameRegion,
  routeArrow,
  sceneFor,
  type ViewBox,
} from '../src/lib/sceneLayout.js';
import { STATIONS, FLOW_ARROWS, type TileRect } from '../src/lib/stations.js';

function overlaps(a: TileRect, b: TileRect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Distance from a point to the nearest point of a rect (0 if inside). */
function distToRect(p: { x: number; y: number }, r: TileRect): number {
  const dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
  const dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
  return Math.hypot(dx, dy);
}

describe('drawn machines', () => {
  it('draws every machine inside its own tile', () => {
    for (const st of STATIONS) {
      const d = sceneFor(st.id).drawn;
      expect(d.x).toBeGreaterThanOrEqual(st.tile.x - 0.01);
      expect(d.y).toBeGreaterThanOrEqual(st.tile.y - 0.01);
      expect(d.x + d.w).toBeLessThanOrEqual(st.tile.x + st.tile.w + 0.01);
      expect(d.y + d.h).toBeLessThanOrEqual(st.tile.y + st.tile.h + 0.01);
      expect(d.w).toBeGreaterThan(0);
      expect(d.h).toBeGreaterThan(0);
    }
  });

  it('never lets two machines (with labels and wordmark) overlap', () => {
    for (let i = 0; i < SCENE.length; i++) {
      for (let j = i + 1; j < SCENE.length; j++) {
        expect(overlaps(SCENE[i]!.occupied, SCENE[j]!.occupied)).toBe(false);
      }
    }
  });

  it('fitAspect keeps the aspect ratio and stays inside the box (property)', () => {
    fc.assert(
      fc.property(
        fc.record({
          x: fc.double({ min: -1000, max: 1000, noNaN: true }),
          y: fc.double({ min: -1000, max: 1000, noNaN: true }),
          w: fc.double({ min: 1, max: 2000, noNaN: true }),
          h: fc.double({ min: 1, max: 2000, noNaN: true }),
        }),
        fc.double({ min: 1, max: 500, noNaN: true }),
        fc.double({ min: 1, max: 500, noNaN: true }),
        (box, aw, ah) => {
          const r = fitAspect(box, aw, ah);
          expect(r.w / r.h).toBeCloseTo(aw / ah, 5);
          expect(r.x).toBeGreaterThanOrEqual(box.x - 1e-6);
          expect(r.y).toBeGreaterThanOrEqual(box.y - 1e-6);
          expect(r.x + r.w).toBeLessThanOrEqual(box.x + box.w + 1e-6);
          expect(r.y + r.h).toBeLessThanOrEqual(box.y + box.h + 1e-6);
        },
      ),
    );
  });
});

describe('arrows', () => {
  it('has one arrow per data-flow connection', () => {
    expect(arrowGeometry()).toHaveLength(FLOW_ARROWS.length);
  });

  it('starts and ends every arrow right next to the machines it connects', () => {
    for (const a of arrowGeometry()) {
      const start = a.points[0]!;
      const end = a.points[a.points.length - 1]!;
      const from = sceneFor(a.from).occupied;
      const to = sceneFor(a.to).occupied;
      expect(distToRect(start, from)).toBeLessThanOrEqual(ARROW_GAP + 0.01);
      expect(distToRect(end, to)).toBeLessThanOrEqual(ARROW_GAP + 0.01);
      // and never starts or ends inside a machine
      expect(distToRect(start, from)).toBeGreaterThan(0);
      expect(distToRect(end, to)).toBeGreaterThan(0);
    }
  });

  it('only uses horizontal and vertical segments', () => {
    for (const a of arrowGeometry()) {
      for (let i = 1; i < a.points.length; i++) {
        const p = a.points[i - 1]!;
        const q = a.points[i]!;
        expect(Math.abs(p.x - q.x) < 1e-9 || Math.abs(p.y - q.y) < 1e-9).toBe(true);
      }
    }
  });

  it('routes between any two separated rects with endpoints on their edges (property)', () => {
    const rect = fc.record({
      x: fc.integer({ min: 0, max: 800 }),
      y: fc.integer({ min: 0, max: 800 }),
      w: fc.integer({ min: 20, max: 300 }),
      h: fc.integer({ min: 20, max: 300 }),
    });
    fc.assert(
      fc.property(rect, fc.integer({ min: 60, max: 600 }), fc.integer({ min: -400, max: 400 }), fc.boolean(), (a, gap, shift, horizontal) => {
        const b: TileRect = horizontal
          ? { x: a.x + a.w + gap, y: a.y + shift, w: a.w, h: a.h }
          : { x: a.x + shift, y: a.y + a.h + gap, w: a.w, h: a.h };
        const pts = routeArrow(a, b);
        expect(distToRect(pts[0]!, a)).toBeCloseTo(ARROW_GAP, 6);
        expect(distToRect(pts[pts.length - 1]!, b)).toBeCloseTo(ARROW_GAP, 6);
      }),
    );
  });
});

describe('camera', () => {
  const contains = (v: ViewBox, r: ViewBox) =>
    v.x <= r.x + 1e-6 && v.y <= r.y + 1e-6 && v.x + v.w >= r.x + r.w - 1e-6 && v.y + v.h >= r.y + r.h - 1e-6;

  it('always frames the requested region at the screen aspect ratio (property)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 320, max: 3000 }),
        fc.integer({ min: 320, max: 2000 }),
        fc.constantFrom(...STATIONS.map((s) => s.id)),
        (vw, vh, id) => {
          for (const region of [HOME_REGION, focusRegion(id)]) {
            const v = frameRegion(region, vw, vh);
            expect(contains(v, region)).toBe(true);
            expect(v.w / v.h).toBeCloseTo(vw / vh, 6);
          }
        },
      ),
    );
  });

  it('keeps a focused machine inside the area left of the info panel', () => {
    const vw = 1440;
    const vh = 900;
    const avail = { x: 0, y: 0, w: 1440 - 579, h: 900 };
    for (const st of STATIONS) {
      const region = focusRegion(st.id);
      const v = frameRegion(region, vw, vh, avail);
      const s = v.w / vw; // world px per screen px
      // region's right edge, in screen px, is left of the panel
      expect((region.x + region.w - v.x) / s).toBeLessThanOrEqual(avail.w + 1e-6);
      expect((region.x - v.x) / s).toBeGreaterThanOrEqual(-1e-6);
    }
  });
});
