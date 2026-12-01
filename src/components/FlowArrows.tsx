/**
 * FlowArrows.tsx — the data-flow connector layer (Requirement 15).
 *
 * A static, ALWAYS-VISIBLE SVG fragment that draws the `FLOW_ARROWS` graph.
 * It is meant to live INSIDE the Home_Scene `<svg>` (Room mounts it as the
 * first child so arrows paint BEHIND the machines), so it renders in the same
 * `viewBox` user space as the tiles — one SVG user unit is one world px and a
 * path drawn at world coordinates lands over the matching tiles. It therefore
 * does NOT create its own `<svg>` wrapper; it returns a `<g>` containing the
 * `<defs>` markers and one `<path>` per connector.
 *
 * The graph itself (the station pairs, direction, line style) is the pure
 * `FLOW_ARROWS` data in `src/lib/stations.ts`; everything here — facing-edge
 * selection and the elbow path geometry — is a component concern. No layout
 * math lives in `src/lib`.
 *
 * There is no reveal, fade, flow animation, focus state, or keyframes: every
 * connector is drawn once, statically, as a thin light-grey line from one
 * tile's facing edge to the other's, with a small attached arrowhead.
 * `stack -> reader` is the one dotted (secondary) connector; bidirectional
 * arrows get a head at both ends. The group is `aria-hidden` and
 * `pointer-events: none`, so it never intercepts taps meant for the tiles.
 */

import { useMemo } from 'react';
import {
  FLOW_ARROWS,
  STATIONS,
  type FlowArrow,
  type StationDef,
  type StationId,
  type TileRect,
} from '../lib/stations.js';

/** Grey connector colour — light grey so it reads as a quiet schematic layer. */
const ARROW_GREY = '#B4B4B4';

/** Stroke width of a connector, in world px (thin, per Requirement 15.12). */
const STROKE_WIDTH = 3;

/**
 * Outward gap (world px) by which each endpoint is pushed OUTSIDE its tile's
 * facing edge, along that edge's outward normal (Requirement 15.13). ~12 world
 * px so the line starts/ends just outside each machine — never overlapping a
 * tile, never floating far away.
 */
const ARROW_GAP = 12;

/**
 * Arrowhead length in world px. Drawn with `markerUnits="userSpaceOnUse"` so
 * the head is a fixed small world size (proportional to the slim stroke) rather
 * than scaling with stroke width.
 */
const ARROW_HEAD = 14;

/** Arrowhead half-width in world px (the head's base spans `2 * ARROW_HALF`). */
const ARROW_HALF = 6;

/** Corner radius of the rounded single elbow, in world px. */
const ELBOW_RADIUS = 28;

/** Dash pattern (world px) for the one dotted connector (stack → reader). */
const DOTTED_DASH = '4 18';

/** One svg `marker` id per arrowhead variant, namespaced to avoid collisions. */
const MARKER_END = 'flow-arrowhead-end';
const MARKER_START = 'flow-arrowhead-start';

export interface FlowArrowsProps {
  /** The station layout, so the layer can look up each endpoint's tile rect. */
  stations?: readonly StationDef[];
}

/** The center point of a tile rect, in world px. */
function center(t: TileRect): { x: number; y: number } {
  return { x: t.x + t.w / 2, y: t.y + t.h / 2 };
}

/**
 * Pick the midpoint of the edge of `t` that faces `other`, plus a unit outward
 * normal, then push the point OUTWARD from the edge by `ARROW_GAP` world px
 * (Requirement 15.13). The facing edge is chosen on whichever axis the two
 * tiles are more separated along, so a mostly-horizontal pair connects
 * left↔right edges and a mostly-vertical pair connects top↔bottom edges. The
 * returned point therefore sits just outside the tile along its outward normal,
 * never overlapping the tile rect.
 */
function facingEdge(
  t: TileRect,
  other: TileRect,
): { x: number; y: number; nx: number; ny: number } {
  const c = center(t);
  const o = center(other);
  const dx = o.x - c.x;
  const dy = o.y - c.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    // Connect on the horizontal axis: right edge if other is to the right.
    const nx = dx >= 0 ? 1 : -1;
    return { x: c.x + nx * (t.w / 2 + ARROW_GAP), y: c.y, nx, ny: 0 };
  }
  // Connect on the vertical axis: bottom edge if other is below.
  const ny = dy >= 0 ? 1 : -1;
  return { x: c.x, y: c.y + ny * (t.h / 2 + ARROW_GAP), nx: 0, ny };
}

/**
 * Build a straight-or-single-elbow path between the two facing edge points. The
 * path leaves each endpoint along its outward normal, then turns at most once
 * (a rounded corner) toward the other endpoint. When the two endpoints share an
 * axis the path degenerates to a single straight line.
 */
function elbowPath(
  a: { x: number; y: number; nx: number; ny: number },
  b: { x: number; y: number; nx: number; ny: number },
): string {
  // Straight run (endpoints already aligned on an axis): a single line.
  const aligned = Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5;
  if (aligned) {
    return `M ${round(a.x)} ${round(a.y)} L ${round(b.x)} ${round(b.y)}`;
  }

  // Single elbow: take the x from the endpoint that leaves horizontally and the
  // y from the one that leaves vertically so the bend sits between the tiles.
  const corner =
    a.nx !== 0
      ? { x: b.x, y: a.y } // a leaves horizontally, b vertically
      : { x: a.x, y: b.y }; // a leaves vertically, b horizontally

  // Pull the two straight segments back from the corner by the radius, then
  // join them with a quadratic curve through the corner for a soft elbow.
  const toCornerA = unit(corner.x - a.x, corner.y - a.y);
  const toCornerB = unit(b.x - corner.x, b.y - corner.y);
  const r = Math.min(ELBOW_RADIUS, dist(a, corner) / 2, dist(corner, b) / 2);
  const p1 = { x: corner.x - toCornerA.x * r, y: corner.y - toCornerA.y * r };
  const p2 = { x: corner.x + toCornerB.x * r, y: corner.y + toCornerB.y * r };

  return (
    `M ${round(a.x)} ${round(a.y)} ` +
    `L ${round(p1.x)} ${round(p1.y)} ` +
    `Q ${round(corner.x)} ${round(corner.y)} ${round(p2.x)} ${round(p2.y)} ` +
    `L ${round(b.x)} ${round(b.y)}`
  );
}

function unit(x: number, y: number): { x: number; y: number } {
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len };
}

function dist(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

/** A single resolved connector ready to render. */
interface ResolvedArrow {
  key: string;
  d: string;
  bidirectional: boolean;
  dotted: boolean;
}

/**
 * Static arrow layer, returned as a `<g>` for nesting directly inside the
 * Home_Scene `<svg>` so it shares the scene's world-space `viewBox`.
 */
export function FlowArrows({ stations = STATIONS }: FlowArrowsProps) {
  // Fast lookup from id → tile rect so we can resolve every arrow's endpoints.
  const tiles = useMemo(() => {
    const map = new Map<StationId, TileRect>();
    for (const s of stations) map.set(s.id, s.tile);
    return map;
  }, [stations]);

  const arrows = useMemo<ResolvedArrow[]>(() => {
    const list: ResolvedArrow[] = [];
    for (const a of FLOW_ARROWS) {
      const from = tiles.get(a.from);
      const to = tiles.get(a.to);
      if (!from || !to) continue; // endpoints are asserted real by a lib test
      const ea = facingEdge(from, to);
      const eb = facingEdge(to, from);
      list.push({
        key: arrowKey(a),
        d: elbowPath(ea, eb),
        bidirectional: a.bidirectional,
        dotted: a.dotted,
      });
    }
    return list;
  }, [tiles]);

  return (
    <g className="room__flow" aria-hidden="true" pointerEvents="none">
      {/* Arrowheads in fixed world-px size (markerUnits="userSpaceOnUse") so
          the head stays proportional to the slim stroke instead of scaling
          with strokeWidth. The triangle tip is at x = ARROW_HEAD and refX/refY
          pin that tip to the path endpoint, so the head sits exactly on the end
          with no gap. The end head uses orient="auto" (points along the line
          into the `to` tile); the start head uses orient="auto-start-reverse"
          so it points outward into the `from` tile, keeping both heads of a
          bidirectional arrow attached. */}
      <defs>
        <marker
          id={MARKER_END}
          viewBox={`0 0 ${ARROW_HEAD} ${ARROW_HALF * 2}`}
          refX={ARROW_HEAD}
          refY={ARROW_HALF}
          markerWidth={ARROW_HEAD}
          markerHeight={ARROW_HALF * 2}
          markerUnits="userSpaceOnUse"
          orient="auto"
        >
          <path
            d={`M 0 0 L ${ARROW_HEAD} ${ARROW_HALF} L 0 ${ARROW_HALF * 2} z`}
            fill={ARROW_GREY}
          />
        </marker>
        <marker
          id={MARKER_START}
          viewBox={`0 0 ${ARROW_HEAD} ${ARROW_HALF * 2}`}
          refX={ARROW_HEAD}
          refY={ARROW_HALF}
          markerWidth={ARROW_HEAD}
          markerHeight={ARROW_HALF * 2}
          markerUnits="userSpaceOnUse"
          orient="auto-start-reverse"
        >
          <path
            d={`M 0 0 L ${ARROW_HEAD} ${ARROW_HALF} L 0 ${ARROW_HALF * 2} z`}
            fill={ARROW_GREY}
          />
        </marker>
      </defs>

      {arrows.map((a) => (
        <path
          key={a.key}
          className="room__flow-line"
          data-arrow={a.key}
          d={a.d}
          fill="none"
          stroke={ARROW_GREY}
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={a.dotted ? DOTTED_DASH : undefined}
          markerEnd={`url(#${MARKER_END})`}
          markerStart={a.bidirectional ? `url(#${MARKER_START})` : undefined}
        />
      ))}
    </g>
  );
}

/** Stable key for an arrow (its ordered endpoint pair). */
function arrowKey(a: FlowArrow): string {
  return `${a.from}->${a.to}`;
}
