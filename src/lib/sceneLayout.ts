/**
 * sceneLayout.ts — where things are actually DRAWN inside the Home_Scene.
 *
 * `stations.ts` defines each station's tile rect (the space it may use). This
 * module works out, for every station, the rect its machine illustration really
 * occupies inside that tile (the illustration keeps its aspect ratio, so it is
 * usually narrower or shorter than the tile), where the station label sits,
 * and where the CPU's "punchline" wordmark sits. Arrows and camera framing are
 * computed from these DRAWN rects, not the tile rects, so arrows touch the
 * machines and the camera frames what the user actually sees.
 *
 * Pure TypeScript: no React, no DOM. All values are in world px (the Room's
 * SVG user space).
 */

import {
  STATIONS,
  STATIONS_MOBILE,
  FLOW_ARROWS,
  FLOW_ARROWS_MOBILE,
  type FlowArrow,
  type StationDef,
  type StationId,
  type TileRect,
} from './stations.js';

/** Illustration viewBox sizes (width, height), one per station's SVG. */
export const ART_ASPECT: Record<StationId, { w: number; h: number }> = {
  cpu: { w: 280, h: 150 },
  tape: { w: 240, h: 280 },
  tapeStorage: { w: 220, h: 160 },
  printer: { w: 240, h: 180 },
  cardOutput: { w: 240, h: 180 },
  stack: { w: 200, h: 160 },
  reader: { w: 280, h: 150 },
  keypunch: { w: 220, h: 200 },
  sorter: { w: 240, h: 150 },
};

/**
 * The part of each illustration's viewBox that actually has drawing in it
 * (x0, y0, x1, y1 in viewBox units, measured from the SVGs). The SVGs leave
 * some empty margin; arrows and labels attach to the real drawing, not the
 * empty margin, so nothing looks like it is floating.
 */
export const ART_CONTENT: Record<StationId, [number, number, number, number]> = {
  cpu: [18, 22, 262, 126],
  tape: [12, 12, 228, 268],
  tapeStorage: [16, 20, 204, 144],
  printer: [26, 18, 214, 164],
  cardOutput: [16, 22, 224, 164],
  stack: [31, 31, 178, 156],
  reader: [20, 20, 260, 130],
  keypunch: [20, 40, 200, 182],
  sorter: [18, 12, 222, 140],
};

/** Inner padding between the tile edge and the art box (world px). */
export const TILE_PAD = 8;
/** Height reserved below the art for the station label (world px). */
export const LABEL_BAND = 40;
/** Height reserved above the CPU art for the "punchline" wordmark (world px). */
export const WORDMARK_BAND = 128;
/** Space the CPU tile sets aside for the title when sizing the drawing (the
 *  title itself may rise a little further, into the gap above the tile). */
export const WORDMARK_RESERVE = 80;
/** Gap between a machine's occupied rect and an arrow endpoint (world px). */
export const ARROW_GAP = 14;
/** Minimum shared span needed to draw a perfectly straight connector. */
const MIN_SHARED_SPAN = 24;

export interface StationLayout {
  id: StationId;
  label: string;
  /** The box the illustration is fitted into (aspect-preserving, centered). */
  artBox: TileRect;
  /** Where the illustration's svg viewport is placed inside `artBox`. */
  drawn: TileRect;
  /** The part of `drawn` that actually contains drawing (no empty margin). */
  content: TileRect;
  /** Label anchor (text-anchor: middle; y is the baseline). */
  labelPos: { x: number; y: number };
  /** CPU only: wordmark anchor (text-anchor: middle; y is the baseline). */
  wordmarkPos?: { x: number; y: number };
  /**
   * Everything this station visibly occupies: wordmark (CPU), drawn art and
   * label. Arrows attach to this rect so they never cross a label or wordmark.
   */
  occupied: TileRect;
}

/** Fit a `w × h` aspect ratio inside `box`, centered (SVG "xMidYMid meet"). */
export function fitAspect(box: TileRect, aw: number, ah: number): TileRect {
  const scale = Math.min(box.w / aw, box.h / ah);
  const w = aw * scale;
  const h = ah * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** Compute the drawn layout for one station. */
export function layoutStation(s: StationDef): StationLayout {
  const t = s.tile;
  const top = s.id === 'cpu' ? WORDMARK_RESERVE : 0;
  const artBox: TileRect = {
    x: t.x + TILE_PAD,
    y: t.y + TILE_PAD + top,
    w: t.w - TILE_PAD * 2,
    h: t.h - TILE_PAD * 2 - LABEL_BAND - top,
  };
  const a = ART_ASPECT[s.id];
  const drawn = fitAspect(artBox, a.w, a.h);
  const [x0, y0, x1, y1] = ART_CONTENT[s.id];
  const k = drawn.w / a.w;
  const content: TileRect = {
    x: drawn.x + x0 * k,
    y: drawn.y + y0 * k,
    w: (x1 - x0) * k,
    h: (y1 - y0) * k,
  };
  const cx = content.x + content.w / 2;
  const bottom = content.y + content.h;
  const labelPos = { x: cx, y: bottom + 30 };
  const wordmarkPos = s.id === 'cpu' ? { x: cx, y: content.y - 30 } : undefined;
  const occTop = s.id === 'cpu' ? content.y - WORDMARK_BAND : content.y;
  const occupied: TileRect = {
    x: content.x,
    y: occTop,
    w: content.w,
    h: bottom + LABEL_BAND - occTop,
  };
  return { id: s.id, label: s.label, artBox, drawn, content, labelPos, wordmarkPos, occupied };
}

/** Drawn layouts for every station, in STATIONS order. */
export const SCENE: readonly StationLayout[] = STATIONS.map(layoutStation);

/** Drawn layouts for the phone arrangement. */
export const SCENE_MOBILE: readonly StationLayout[] = STATIONS_MOBILE.map(layoutStation);

/** Look up a station's drawn layout by id. */
export function sceneFor(id: StationId, scene = SCENE): StationLayout {
  const found = scene.find((s) => s.id === id);
  if (!found) throw new Error(`no scene layout for ${id}`);
  return found;
}

export interface Point {
  x: number;
  y: number;
}

export interface ArrowGeometry {
  key: string;
  from: StationId;
  to: StationId;
  /** Polyline points from the `from` end to the `to` end. */
  points: Point[];
  bidirectional: boolean;
  dotted: boolean;
}

/**
 * Route one connector between two occupied rects.
 *
 * The connector runs along whichever axis the two rects are more separated on.
 * When the rects share enough span on the other axis, it is one straight line
 * through the middle of that shared span, so it meets both machines head-on.
 * Otherwise it is a three-segment "Z" that leaves and arrives perpendicular to
 * each machine's facing edge.
 */
export function routeArrow(a: TileRect, b: TileRect): Point[] {
  const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  const bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
  const gapY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  const horizontal = gapX >= gapY;

  if (horizontal) {
    const dir = bc.x >= ac.x ? 1 : -1;
    const ax = dir > 0 ? a.x + a.w + ARROW_GAP : a.x - ARROW_GAP;
    const bx = dir > 0 ? b.x - ARROW_GAP : b.x + b.w + ARROW_GAP;
    const lo = Math.max(a.y, b.y);
    const hi = Math.min(a.y + a.h, b.y + b.h);
    if (hi - lo >= MIN_SHARED_SPAN) {
      const y = (lo + hi) / 2;
      return [
        { x: ax, y },
        { x: bx, y },
      ];
    }
    // Leave each machine at the point of its edge closest to the other one.
    const ya = clamp(bc.y, a.y + edgeMargin(a.h), a.y + a.h - edgeMargin(a.h));
    const yb = clamp(ac.y, b.y + edgeMargin(b.h), b.y + b.h - edgeMargin(b.h));
    const midX = (ax + bx) / 2;
    return [
      { x: ax, y: ya },
      { x: midX, y: ya },
      { x: midX, y: yb },
      { x: bx, y: yb },
    ];
  }

  const dir = bc.y >= ac.y ? 1 : -1;
  const ay = dir > 0 ? a.y + a.h + ARROW_GAP : a.y - ARROW_GAP;
  const by = dir > 0 ? b.y - ARROW_GAP : b.y + b.h + ARROW_GAP;
  const lo = Math.max(a.x, b.x);
  const hi = Math.min(a.x + a.w, b.x + b.w);
  if (hi - lo >= MIN_SHARED_SPAN) {
    const x = (lo + hi) / 2;
    return [
      { x, y: ay },
      { x, y: by },
    ];
  }
  // Leave each machine at the point of its edge closest to the other one.
  const xa = clamp(bc.x, a.x + edgeMargin(a.w), a.x + a.w - edgeMargin(a.w));
  const xb = clamp(ac.x, b.x + edgeMargin(b.w), b.x + b.w - edgeMargin(b.w));
  const midY = (ay + by) / 2;
  return [
    { x: xa, y: ay },
    { x: xa, y: midY },
    { x: xb, y: midY },
    { x: xb, y: by },
  ];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}

/** Keep connectors a little way in from a machine's corners. */
function edgeMargin(size: number): number {
  return Math.min(28, size / 4);
}

/** Resolve every FLOW_ARROWS connector to concrete geometry. */
function routeFor(
  a: FlowArrow,
  from: TileRect,
  to: TileRect,
  scene: readonly StationLayout[],
): Point[] {
  switch (a.route) {
    case 'aroundRight':
      return routeAroundRight(from, to, scene);
    case 'rightThenUp': {
      // Leave a little below the top of the drawing (clear of the CPU's title),
      // run right, then up into the left part of `to`'s bottom edge.
      const y = from.y + from.h * 0.45;
      const x = to.x + Math.min(40, to.w * 0.2);
      return [
        { x: from.x + from.w + ARROW_GAP, y },
        { x, y },
        { x, y: to.y + to.h + ARROW_GAP },
      ];
    }
    case 'downThenAcross': {
      const ax = from.x + from.w / 2;
      // Arrive near the right of `to`'s top, leaving its middle for labels.
      const bx = to.x + to.w * 0.75;
      const ay = from.y + from.h + ARROW_GAP;
      const by = to.y - ARROW_GAP;
      const midY = (ay + by) / 2;
      return [
        { x: ax, y: ay },
        { x: ax, y: midY },
        { x: bx, y: midY },
        { x: bx, y: by },
      ];
    }
    case 'columnGap': {
      // Phone layout: out of the right side of `from` near its top, up the
      // gap between the two columns, then into the left side of `to`.
      const gapX = (from.x + from.w + to.x) / 2;
      const y0 = from.y + Math.min(30, from.h * 0.2);
      const y1 = to.y + to.h / 2;
      return [
        { x: from.x + from.w + ARROW_GAP, y: y0 },
        { x: gapX, y: y0 },
        { x: gapX, y: y1 },
        { x: to.x - ARROW_GAP, y: y1 },
      ];
    }
    case 'rightEdge': {
      // Out of the right side of `from`, up (or down) the outside right edge
      // of the room, and into the right side of `to`.
      const right = Math.max(...scene.map((st) => st.occupied.x + st.occupied.w)) + AROUND_CLEAR;
      const ay = from.y + from.h / 2;
      const by = to.y + to.h / 2;
      return [
        { x: from.x + from.w + ARROW_GAP, y: ay },
        { x: right, y: ay },
        { x: right, y: by },
        { x: to.x + to.w + ARROW_GAP, y: by },
      ];
    }
    default:
      return routeArrow(from, to);
  }
}

/** How far outside the machines an around-the-edge arrow runs (world px). */
export const AROUND_CLEAR = 48;

/**
 * Route from the bottom of `a`, under everything to its right, up the
 * outside right edge of the room, and into the right side of `b`.
 */
export function routeAroundRight(
  a: TileRect,
  b: TileRect,
  scene: readonly StationLayout[] = SCENE,
): Point[] {
  const ax = a.x + a.w / 2;
  const right = Math.max(...scene.map((st) => st.occupied.x + st.occupied.w)) + AROUND_CLEAR;
  const below =
    Math.max(
      a.y + a.h,
      ...scene.filter((st) => st.occupied.x + st.occupied.w > ax).map((st) => st.occupied.y + st.occupied.h),
    ) + AROUND_CLEAR / 2;
  const by = b.y + b.h / 2;
  return [
    { x: ax, y: a.y + a.h + ARROW_GAP },
    { x: ax, y: below },
    { x: right, y: below },
    { x: right, y: by },
    { x: b.x + b.w + ARROW_GAP, y: by },
  ];
}

export function arrowGeometry(
  scene: readonly StationLayout[] = SCENE,
  arrows: readonly FlowArrow[] = FLOW_ARROWS,
): ArrowGeometry[] {
  return arrows.map((a) => ({
    key: `${a.from}->${a.to}`,
    from: a.from,
    to: a.to,
    points: routeFor(a, sceneFor(a.from, scene).occupied, sceneFor(a.to, scene).occupied, scene),
    bidirectional: a.bidirectional,
    dotted: a.dotted,
  }));
}

/** SVG path data for a polyline with softly rounded corners. */
export function roundedPath(points: Point[], radius = 22): string {
  const f = (n: number) => Math.round(n * 100) / 100;
  if (points.length === 0) return '';
  const first = points[0]!;
  let d = `M ${f(first.x)} ${f(first.y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]!;
    const cur = points[i]!;
    const next = points[i + 1]!;
    const inLen = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    const outLen = Math.hypot(next.x - cur.x, next.y - cur.y);
    const r = Math.min(radius, inLen / 2, outLen / 2);
    const p1 = {
      x: cur.x - ((cur.x - prev.x) / (inLen || 1)) * r,
      y: cur.y - ((cur.y - prev.y) / (inLen || 1)) * r,
    };
    const p2 = {
      x: cur.x + ((next.x - cur.x) / (outLen || 1)) * r,
      y: cur.y + ((next.y - cur.y) / (outLen || 1)) * r,
    };
    d += ` L ${f(p1.x)} ${f(p1.y)} Q ${f(cur.x)} ${f(cur.y)} ${f(p2.x)} ${f(p2.y)}`;
  }
  const last = points[points.length - 1]!;
  d += ` L ${f(last.x)} ${f(last.y)}`;
  return d;
}

// ── Camera ──────────────────────────────────────────────────────────────────

export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Home_View region: the whole room, every machine and its name fully on
 * screen, with a margin around the edge.
 */
export const HOME_MARGIN = 30;

/**
 * Compute the Home_View region for a given scene and arrow graph: the whole
 * room, every machine and its name fully on screen, with a margin around the
 * edge, horizontally centred on the CPU. Defaults to the desktop scene and
 * arrows, so `homeRegion()` reproduces the desktop `HOME_REGION` exactly.
 */
export function homeRegion(
  scene: readonly StationLayout[] = SCENE,
  arrows: readonly FlowArrow[] = FLOW_ARROWS,
  /** Extra room above and below (world px), e.g. for the phone's corner buttons. */
  extra: { top?: number; bottom?: number } = {},
): ViewBox {
  const xs = scene.map((st) => st.occupied);
  const pts = arrowGeometry(scene, arrows).flatMap((a) => a.points);
  const x0 = Math.min(...xs.map((r) => r.x), ...pts.map((p) => p.x)) - HOME_MARGIN;
  const y0 = Math.min(...xs.map((r) => r.y), ...pts.map((p) => p.y)) - HOME_MARGIN * 2.5 - (extra.top ?? 0);
  const x1 = Math.max(...xs.map((r) => r.x + r.w), ...pts.map((p) => p.x)) + HOME_MARGIN;
  const y1 = Math.max(...xs.map((r) => r.y + r.h), ...pts.map((p) => p.y)) + HOME_MARGIN + (extra.bottom ?? 0);
  // Keep the "punchline" title (the CPU) in the horizontal centre of the page.
  const cpu = scene.find((st) => st.id === 'cpu')!.occupied;
  const cx = cpu.x + cpu.w / 2;
  const half = Math.max(cx - x0, x1 - cx);
  return { x: cx - half, y: y0, w: half * 2, h: y1 - y0 };
}

export const HOME_REGION: ViewBox = homeRegion(SCENE);

/** Home_View region for the phone arrangement. */
/** Phone: leave room for the corner buttons (top) and the watermark (bottom). */
export const MOBILE_HOME_EXTRA = { top: 110, bottom: 90 };
export const HOME_REGION_MOBILE: ViewBox = homeRegion(SCENE_MOBILE, FLOW_ARROWS_MOBILE, MOBILE_HOME_EXTRA);

/**
 * Compute a viewBox with the SAME aspect ratio as the screen (so nothing is
 * letterboxed) that fits `region` inside the visible area `avail` (in screen
 * px, relative to the full screen `vw × vh`) and centers it there.
 */
export function frameRegion(
  region: ViewBox,
  vw: number,
  vh: number,
  avail: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: vw, h: vh },
): ViewBox {
  const s = Math.max(region.w / avail.w, region.h / avail.h); // world px per screen px
  const cx = region.x + region.w / 2;
  const cy = region.y + region.h / 2;
  const availCx = avail.x + avail.w / 2;
  const availCy = avail.y + avail.h / 2;
  return {
    x: cx - availCx * s,
    y: cy - availCy * s,
    w: vw * s,
    h: vh * s,
  };
}

/** Focus framing: the station's occupied rect plus breathing room. */
export function focusRegion(id: StationId, scene = SCENE): ViewBox {
  const o = sceneFor(id, scene).occupied;
  const padX = Math.max(o.w * 0.18, 40);
  const padY = Math.max(o.h * 0.18, 40);
  // Never zoom in further than this much world, so small machines (and their
  // labels) don't get blown up.
  const w = Math.max(o.w + padX * 2, FOCUS_MIN_W);
  const h = Math.max(o.h + padY * 2, FOCUS_MIN_H);
  return { x: o.x + o.w / 2 - w / 2, y: o.y + o.h / 2 - h / 2, w, h };
}

/** Smallest world area a focused machine is framed in. */
export const FOCUS_MIN_W = 560;
export const FOCUS_MIN_H = 440;

export function viewBoxString(v: ViewBox): string {
  const f = (n: number) => Math.round(n * 100) / 100;
  return `${f(v.x)} ${f(v.y)} ${f(v.w)} ${f(v.h)}`;
}

// ── Callouts ──────────────────────────────────────────────────────────────

/** Where a callout's label box sits relative to its anchor point. */
export type CalloutSide = 'top' | 'bottom' | 'left' | 'right';

/** A callout as authored: an anchor in the illustration's own viewBox units. */
export interface CalloutSpec {
  label: string;
  point: { x: number; y: number };
  side: CalloutSide;
}

/** A resolved callout, in world px, ready to draw. */
export interface CalloutGeometry {
  label: string;
  side: CalloutSide;
  /** Leader-line end: the exact anchor point on the machine (world px). */
  anchor: Point;
  /** Where the leader line meets the label box (world px). */
  elbow: Point;
  /** The label box rect (world px). */
  box: TileRect;
}

/** Label box sizing (world px). Width grows with the label's length. */
const CALLOUT_CHAR_W = 5.5;
const CALLOUT_PAD_X = 8;
const CALLOUT_BOX_H = 18;

/**
 * Text scale for callout labels and their subtext (1 on desktop). Phones use
 * a larger scale so labels stay readable once the camera has zoomed in.
 * Set only for the duration of a layout call via `withTextScale`.
 */
let TEXT_K = 1;
export function withTextScale<T>(k: number, fn: () => T): T {
  const prev = TEXT_K;
  TEXT_K = k;
  try {
    return fn();
  } finally {
    TEXT_K = prev;
  }
}
/** Length of the leader line between the machine and the label box. */
const CALLOUT_LEADER = 26;
/** Keep boxes this far apart and this far from the machine (world px). */
const CALLOUT_CLEAR = 8;

/** Extra room in each label box for an expand marker (none: labels are plain). */
export const CALLOUT_MARKER_W = 0;

function calloutBoxWidth(label: string): number {
  return Math.round((label.length * CALLOUT_CHAR_W + CALLOUT_PAD_X * 2) * TEXT_K + CALLOUT_MARKER_W);
}

/**
 * Convert an anchor point in a station's illustration viewBox units to world
 * px, using the station's `drawn` rect (the aspect-fitted SVG viewport).
 */
export function anchorToWorld(layout: StationLayout, px: number, py: number): Point {
  const a = ART_ASPECT[layout.id];
  const kx = layout.drawn.w / a.w;
  const ky = layout.drawn.h / a.h;
  return { x: layout.drawn.x + px * kx, y: layout.drawn.y + py * ky };
}

/** Does rect `a` overlap rect `b` (with a clearance margin)? */
function rectsOverlap(a: TileRect, b: TileRect, clear = CALLOUT_CLEAR): boolean {
  return (
    a.x < b.x + b.w + clear &&
    a.x + a.w + clear > b.x &&
    a.y < b.y + b.h + clear &&
    a.y + a.h + clear > b.y
  );
}

/**
 * Place a label box on `side` of its anchor, then nudge it along the away-axis
 * until it clears the machine's drawn rect, every already-placed box, and the
 * "avoid" rect (e.g. the info panel in world space). Returns the box and the
 * elbow point where the leader meets the box.
 *
 * Pure geometry: the Room renders the result; no DOM here.
 */
function placeCallout(
  spec: CalloutSpec,
  anchor: Point,
  machine: TileRect,
  placed: readonly TileRect[],
  avoid: readonly TileRect[] = [],
): { box: TileRect; elbow: Point } {
  const w = calloutBoxWidth(spec.label);
  const h = CALLOUT_BOX_H * TEXT_K;

  // Base position: the box sits one leader-length off the anchor on `side`,
  // centered across the leader; `nudge` slides it sideways (the leader then
  // runs at a slight angle to the box's nearest edge point).
  const build = (dist: number, nudge = 0): { box: TileRect; elbow: Point } => {
    switch (spec.side) {
      case 'top': {
        const box = { x: anchor.x - w / 2 + nudge, y: anchor.y - dist - h, w, h };
        return { box, elbow: { x: clamp(anchor.x, box.x + 6, box.x + w - 6), y: box.y + h } };
      }
      case 'bottom': {
        const box = { x: anchor.x - w / 2 + nudge, y: anchor.y + dist, w, h };
        return { box, elbow: { x: clamp(anchor.x, box.x + 6, box.x + w - 6), y: box.y } };
      }
      case 'left': {
        const box = { x: anchor.x - dist - w, y: anchor.y - h / 2 + nudge, w, h };
        return { box, elbow: { x: box.x + w, y: clamp(anchor.y, box.y + 4, box.y + h - 4) } };
      }
      case 'right':
      default: {
        const box = { x: anchor.x + dist, y: anchor.y - h / 2 + nudge, w, h };
        return { box, elbow: { x: box.x, y: clamp(anchor.y, box.y + 4, box.y + h - 4) } };
      }
    }
  };

  let lineBlockers: readonly TileRect[] = [];
  const tryAll = (blockers: readonly TileRect[], lines: readonly TileRect[] = []) => {
    lineBlockers = lines;
    // Try nearby spots first: each step further out costs about as much as
    // sliding ~17 px sideways, so labels stay close and leaders stay straight.
    const step = h + CALLOUT_CLEAR;
    const candidates: { dist: number; nudge: number; cost: number }[] = [];
    for (let i = 0; i < 8; i++) {
      for (const nudge of [0, 20, -20, 40, -40, 60, -60, 80, -80]) {
        candidates.push({ dist: CALLOUT_LEADER * TEXT_K + i * step, nudge, cost: i * step + Math.abs(nudge) * 1.5 });
      }
    }
    candidates.sort((a, b) => a.cost - b.cost);
    for (const { dist, nudge } of candidates) {
      const candidate = build(dist, nudge);
      if (blockers.some((b) => rectsOverlap(candidate.box, b))) continue;
      // The leader line must not cut through names, arrows or other labels.
      if (lineBlockers.some((b) => segmentHitsRect(anchor, candidate.elbow, b))) continue;
      return candidate;
    }
    return null;
  };

  // First keep clear of the machine, other labels AND the flow arrows; if that
  // is impossible, at least keep clear of the machine and other labels.
  return (
    tryAll([machine, ...placed, ...avoid], [...placed, ...avoid]) ??
    tryAll([machine, ...placed, ...avoid]) ??
    tryAll([machine, ...placed]) ??
    build(CALLOUT_LEADER * TEXT_K)
  );
}

/**
 * Resolve every callout for a station to world geometry, placing each label box
 * so it does not overlap the machine, any other label box, or the optional
 * `avoid` rect (the info panel, in world coordinates). Callouts are placed in
 * order, so authored order is the tie-break.
 */
/**
 * The default set of rects a station's callout label boxes must steer clear
 * of: every flow arrow, every OTHER station's occupied rect, and every
 * station's name. Parameterized by scene and arrow graph (defaulting to the
 * desktop scene and arrows), so the mobile scene can supply its own.
 */
export function calloutAvoid(
  layout: StationLayout,
  scene: readonly StationLayout[] = SCENE,
  arrows: readonly FlowArrow[] = FLOW_ARROWS,
): TileRect[] {
  return [
    ...arrowRects(scene, undefined, arrows),
    ...scene.filter((st) => st.id !== layout.id).map((st) => st.occupied),
    ...scene.map(nameRect),
  ];
}

export function layoutCallouts(
  layout: StationLayout,
  specs: readonly CalloutSpec[],
  /** Extra things label boxes must not sit on (defaults to the flow arrows
   * and every other machine). */
  avoid: readonly TileRect[] = calloutAvoid(layout),
): CalloutGeometry[] {
  // Avoid everything the station visibly occupies (art + label + wordmark),
  // so label boxes never sit on top of the station's name.
  const machine = layout.occupied;
  const placed: TileRect[] = [];
  const out: CalloutGeometry[] = [];
  for (const spec of specs) {
    const anchor = anchorToWorld(layout, spec.point.x, spec.point.y);
    const { box, elbow } = placeCallout(spec, anchor, machine, placed, avoid);
    placed.push(box);
    out.push({ label: spec.label, side: spec.side, anchor, elbow, box });
  }
  return out;
}

/**
 * Focus framing that also fits every callout box, so labels are never cut off
 * by the edge of the screen when a machine is zoomed in.
 */
export function focusRegionWithCallouts(
  id: StationId,
  callouts: readonly CalloutGeometry[],
  scene = SCENE,
): ViewBox {
  const base = focusRegion(id, scene);
  if (callouts.length === 0) return base;
  const PAD = 28;
  let x0 = base.x;
  let y0 = base.y;
  let x1 = base.x + base.w;
  let y1 = base.y + base.h;
  for (const c of callouts) {
    x0 = Math.min(x0, c.box.x - PAD);
    y0 = Math.min(y0, c.box.y - PAD);
    x1 = Math.max(x1, c.box.x + c.box.w + PAD);
    y1 = Math.max(y1, c.box.y + c.box.h + PAD);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// ── Callout details (the "more info" layer) ─────────────────────────────────

/** Detail box sizing (world px). */
export const DETAIL_W = 150;
const DETAIL_PAD = 7;
export const DETAIL_LINE_H = 12;
const DETAIL_CHAR_W = 4.6;
/** Gap between a label box and its subtext box (the thin line's length). */
const DETAIL_GAP = 16;

export interface CalloutDetailGeometry {
  label: string;
  /** The detail box rect (world px). */
  box: TileRect;
  /** Wrapped text lines for the box. */
  lines: string[];
  /** Thin arrow from the label box edge to the detail box edge. */
  from: Point;
  to: Point;
}

/** Word-wrap `text` to at most `maxChars` per line. */
export function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if (!line) line = w;
    else if (line.length + 1 + w.length <= maxChars) line += ` ${w}`;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Place the "more info" box for an opened callout.
 *
 * The box goes further out from the label box on the callout's side, joined
 * to it by a thin arrow. It must not cover any machine (every station's
 * visible area is a blocker) or any other label box. Candidates are tried in
 * order: straight out, then nudged along the perpendicular axis, then the
 * other sides; the first clear spot wins.
 */
/** True if the segment p→q passes through the inside of rect r. */
export function segmentHitsRect(p: Point, q: Point, r: TileRect): boolean {
  // Liang–Barsky clip against r shrunk by 1 px (touching an edge is fine).
  const x0 = r.x + 1, x1 = r.x + r.w - 1, y0 = r.y + 1, y1 = r.y + r.h - 1;
  if (x1 <= x0 || y1 <= y0) return false;
  const dx = q.x - p.x, dy = q.y - p.y;
  let t0 = 0, t1 = 1;
  const checks: [number, number][] = [
    [-dx, p.x - x0],
    [dx, x1 - p.x],
    [-dy, p.y - y0],
    [dy, y1 - p.y],
  ];
  for (const [pp, qq] of checks) {
    if (pp === 0) {
      if (qq < 0) return false;
    } else {
      const t = qq / pp;
      if (pp < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
  }
  return true;
}

/** Approximate box of a station's name (22 px, heavy, capitals), world px. */
export const NAME_CHAR_W = 15.5;
export function nameRect(layout: StationLayout): TileRect {
  const w = layout.label.length * NAME_CHAR_W + 12;
  return { x: layout.labelPos.x - w / 2, y: layout.labelPos.y - 22, w, h: 30 };
}

export function placeCalloutDetail(
  callout: CalloutGeometry,
  text: string,
  /** Must never be covered (the machines). */
  blockers: readonly TileRect[],
  /** If given, the box must also fit inside this (the visible area). */
  within?: TileRect,
  /** Best avoided (other labels, arrows); relaxed if there is no room. */
  soft: readonly TileRect[] = [],
  /** The focused machine (and its name): never covered, even as a last resort. */
  own: readonly TileRect[] = [],
): CalloutDetailGeometry {
  const lb = callout.box;
  const lcx = lb.x + lb.w / 2;
  const lcy = lb.y + lb.h / 2;

  type Side = 'left' | 'right' | 'top' | 'bottom';
  const order: readonly Side[] = (
    {
      // Subtext sits under the label first (like a footnote), then above,
      // then further out on the label's own side.
      left: ['bottom', 'top', 'left', 'right'],
      right: ['bottom', 'top', 'right', 'left'],
      top: ['top', 'bottom', 'left', 'right'],
      bottom: ['bottom', 'top', 'left', 'right'],
    } as const
  )[callout.side];

  const sizeFor = (w: number) => {
    const lines = wrapText(text, Math.floor((w - DETAIL_PAD * 2 * TEXT_K) / (DETAIL_CHAR_W * TEXT_K)));
    return { lines, h: (DETAIL_PAD * 2 + Math.max(1, lines.length) * DETAIL_LINE_H) * TEXT_K };
  };

  const place = (
    side: Side,
    nudge: number,
    w: number,
    h: number,
  ): { box: TileRect; from: Point; to: Point } => {
    switch (side) {
      case 'left': {
        const box = { x: lb.x - DETAIL_GAP * TEXT_K - w, y: lcy - h / 2 + nudge, w, h };
        const ty = clamp(lcy, box.y + 8, box.y + h - 8);
        return { box, from: { x: lb.x, y: lcy }, to: { x: box.x + w, y: ty } };
      }
      case 'right': {
        const box = { x: lb.x + lb.w + DETAIL_GAP * TEXT_K, y: lcy - h / 2 + nudge, w, h };
        const ty = clamp(lcy, box.y + 8, box.y + h - 8);
        return { box, from: { x: lb.x + lb.w, y: lcy }, to: { x: box.x, y: ty } };
      }
      case 'top': {
        const box = { x: lcx - w / 2 + nudge, y: lb.y - DETAIL_GAP * TEXT_K - h, w, h };
        const tx = clamp(lcx, box.x + 8, box.x + w - 8);
        return { box, from: { x: lcx, y: lb.y }, to: { x: tx, y: box.y + h } };
      }
      case 'bottom': {
        const box = { x: lcx - w / 2 + nudge, y: lb.y + lb.h + DETAIL_GAP * TEXT_K, w, h };
        const tx = clamp(lcx, box.x + 8, box.x + w - 8);
        return { box, from: { x: lcx, y: lb.y + lb.h }, to: { x: tx, y: box.y } };
      }
    }
  };

  const inside = (r: TileRect) =>
    !within ||
    (r.x >= within.x && r.y >= within.y && r.x + r.w <= within.x + within.w && r.y + r.h <= within.y + within.h);
  const nudges = [0, 24, -24, 48, -48, 72, -72, 96, -96, 130, -130, 170, -170, 220, -220, 280, -280, 340, -340, 400, -400];
  // Passes from strictest to loosest: avoid machines + labels/arrows inside
  // the visible area; then machines only inside the visible area; then
  // machines + labels anywhere. Machines are never covered.
  // The thin connector line never crosses a machine or a machine's name.
  const lineClear = (c: { from: Point; to: Point }) => !blockers.some((b) => segmentHitsRect(c.from, c.to, b));
  const passes: ((c: { box: TileRect; from: Point; to: Point }) => boolean)[] = [
    (c) => inside(c.box) && lineClear(c) && ![...blockers, ...soft].some((b) => rectsOverlap(c.box, b, 8)),
    (c) => inside(c.box) && lineClear(c) && !blockers.some((b) => rectsOverlap(c.box, b, 8)),
    (c) => inside(c.box) && !blockers.some((b) => rectsOverlap(c.box, b, 8)),
    // Small screens: stay on screen and off the focused machine, even if that
    // means overlapping a neighbouring machine.
    (c) => inside(c.box) && !own.some((b) => rectsOverlap(c.box, b, 4)),
    // Only when there's no visible-area limit: anywhere clear.
    ...(within ? [] : [(c: { box: TileRect; from: Point; to: Point }) => lineClear(c) && ![...blockers, ...soft].some((b) => rectsOverlap(c.box, b, 8))]),
  ];
  for (const clear of passes) {
    // Prefer the full width; narrow the box (more lines) if there is no room.
    for (const w of [DETAIL_W, 125, 105, 90].map((x) => x * TEXT_K)) {
      const { lines, h } = sizeFor(w);
      for (const side of order) {
        for (const n of nudges) {
          const c = place(side, n, w, h);
          if (clear(c)) return { label: callout.label, lines, ...c };
        }
      }
    }
  }
  const { lines, h } = sizeFor(DETAIL_W * TEXT_K);
  const last = place(order[0]!, 0, DETAIL_W * TEXT_K, h);
  if (within) {
    // Never leave the screen: slide the box inside the visible area.
    last.box.x = clamp(last.box.x, within.x, within.x + within.w - last.box.w);
    last.box.y = clamp(last.box.y, within.y, within.y + within.h - last.box.h);
    last.to = {
      x: clamp(last.from.x, last.box.x + 8, last.box.x + last.box.w - 8),
      y: clamp(last.from.y, last.box.y + 8, last.box.y + last.box.h - 8),
    };
  }
  return { label: callout.label, lines, ...last };
}

/** Grow a framing region so it also contains `extra` rects (with padding). */
export function growRegion(region: ViewBox, extra: readonly TileRect[], pad = 28): ViewBox {
  let x0 = region.x;
  let y0 = region.y;
  let x1 = region.x + region.w;
  let y1 = region.y + region.h;
  for (const r of extra) {
    x0 = Math.min(x0, r.x - pad);
    y0 = Math.min(y0, r.y - pad);
    x1 = Math.max(x1, r.x + r.w + pad);
    y1 = Math.max(y1, r.y + r.h + pad);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Thin rects covering every flow-arrow segment (padded), so label and subtext
 * boxes can steer clear of the arrows instead of sitting on top of them.
 */
export function arrowRects(
  scene: readonly StationLayout[] = SCENE,
  pad = 8,
  arrows: readonly FlowArrow[] = FLOW_ARROWS,
): TileRect[] {
  const rects: TileRect[] = [];
  for (const a of arrowGeometry(scene, arrows)) {
    for (let i = 1; i < a.points.length; i++) {
      const p = a.points[i - 1]!;
      const q = a.points[i]!;
      const x = Math.min(p.x, q.x) - pad;
      const y = Math.min(p.y, q.y) - pad;
      rects.push({ x, y, w: Math.abs(p.x - q.x) + pad * 2, h: Math.abs(p.y - q.y) + pad * 2 });
    }
  }
  return rects;
}
